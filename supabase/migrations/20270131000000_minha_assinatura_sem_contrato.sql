-- Quem nunca assinou não tem linha em subscriptions: v_provedor fica null e
-- gestao_disponivel saía null, o que o app tratava como resposta inválida.
create or replace function public.minha_assinatura(p_tutor uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_plano text; v_assinatura jsonb; v_provedor text;
begin
  if auth.uid() is null or auth.uid() is distinct from p_tutor then
    raise exception 'Sua conta mudou. Abra esta tela novamente.';
  end if;
  select plano into v_plano from public.profiles where id=p_tutor;
  if not found then raise exception 'Perfil indisponível.'; end if;
  select jsonb_build_object('id',s.id,'ciclo',s.ciclo,'status',s.status,
    'periodo_inicio',s.periodo_inicio,'periodo_fim',s.periodo_fim,
    'forma_pagamento',s.forma_pagamento,'valor_centavos',s.valor_centavos,'moeda',s.moeda,
    'provedor',s.provedor), s.provedor
  into v_assinatura, v_provedor from public.subscriptions s where tutor_id=p_tutor
  order by (s.status in ('em_teste','ativa','pagamento_falhou','cancelando') and s.periodo_fim>now()) desc,
    s.criado_em desc,s.id desc limit 1;
  return jsonb_build_object('plano',v_plano,'assinatura',v_assinatura,
    'gestao_disponivel', coalesce(v_provedor = 'asaas', false));
end;
$$;
revoke all on function public.minha_assinatura(uuid) from public, anon;
grant execute on function public.minha_assinatura(uuid) to authenticated;
