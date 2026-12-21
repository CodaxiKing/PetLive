-- PetLive: plano anual do Premium pela loja de apps (BUSINESS.md 5.13).
-- A assinatura passa a guardar o ciclo certo: o webhook informa "anual" pelo
-- produto da loja e, sem essa informação, o período pago decide. O preço e o
-- teste do anual são os da loja; o app mostra os planos que a loja oferecer.
-- A versão antiga do webhook (sem p_ciclo) continua funcionando.

drop function if exists public.assinatura_loja_evento(uuid, text, text, text, timestamptz, timestamptz, int, timestamptz);

create or replace function public.assinatura_loja_evento(
  p_tutor uuid, p_provedor text, p_referencia text, p_status text,
  p_inicio timestamptz, p_fim timestamptz, p_valor_centavos int, p_evento_em timestamptz, p_ciclo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s subscriptions; v_plano text; v_ciclo text;
begin
  if p_ciclo is not null and p_ciclo not in ('mensal', 'anual') then raise exception 'Ciclo inválido.' using errcode = '22023'; end if;
  -- O webhook informa o ciclo pelo produto da loja. Sem ele, um período pago de mais de 45 dias é anual;
  -- o teste grátis tem poucos dias e não diz nada sobre o ciclo.
  v_ciclo := coalesce(p_ciclo, case when p_status <> 'em_teste' then case when p_fim - p_inicio > interval '45 days' then 'anual' else 'mensal' end end);
  if p_provedor not in ('google_play', 'app_store') then raise exception 'Loja inválida.' using errcode = '22023'; end if;
  if p_status not in ('em_teste', 'ativa', 'pagamento_falhou', 'cancelando', 'cancelada', 'expirada') then
    raise exception 'Estado inválido.' using errcode = '22023';
  end if;
  if not exists (select 1 from profiles where id = p_tutor) then return jsonb_build_object('ok', false, 'motivo', 'tutor_desconhecido'); end if;

  select * into s from subscriptions where provedor = p_provedor and referencia_provedor = p_referencia for update;
  if s.id is not null and s.evento_em is not null and p_evento_em < s.evento_em then
    return jsonb_build_object('ok', true, 'ignorado', 'evento_antigo');
  end if;
  if s.id is null then
    insert into subscriptions (tutor_id, provedor, referencia_provedor, ciclo, status, periodo_inicio, periodo_fim, forma_pagamento, valor_centavos, evento_em)
    values (p_tutor, p_provedor, p_referencia, coalesce(v_ciclo, 'mensal'), p_status, p_inicio, greatest(p_fim, p_inicio + interval '1 minute'), 'loja_apps', p_valor_centavos, p_evento_em);
  else
    update subscriptions set tutor_id = p_tutor, status = p_status, ciclo = coalesce(v_ciclo, ciclo), periodo_inicio = least(periodo_inicio, p_inicio),
      periodo_fim = greatest(p_fim, least(periodo_inicio, p_inicio) + interval '1 minute'),
      valor_centavos = coalesce(p_valor_centavos, valor_centavos), evento_em = p_evento_em, atualizado_em = now()
    where id = s.id;
  end if;

  -- O plano segue a assinatura: vigente libera, encerrada volta ao grátis (outra vigente mantém).
  v_plano := case when (public.assinatura_vigente(p_tutor)).id is not null then 'premium' else 'gratis' end;
  update profiles set plano = v_plano where id = p_tutor and plano is distinct from v_plano;
  if v_plano = 'gratis' and p_status in ('expirada', 'cancelada') then
    insert into notification_log (user_id, type, title, body, deep_link)
    values (p_tutor, 'sistema', 'Seu Premium terminou', 'Você continua com o plano grátis e seus dados ficam guardados. Assine quando quiser.', '/premium');
  end if;
  return jsonb_build_object('ok', true, 'plano', v_plano);
end;
$$;
revoke all on function public.assinatura_loja_evento(uuid, text, text, text, timestamptz, timestamptz, int, timestamptz, text) from public, anon, authenticated;
grant execute on function public.assinatura_loja_evento(uuid, text, text, text, timestamptz, timestamptz, int, timestamptz, text) to service_role;

notify pgrst, 'reload schema';
