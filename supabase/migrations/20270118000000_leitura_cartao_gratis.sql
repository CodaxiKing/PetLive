-- PetLive: uma leitura grátis do cartão de vacina (BUSINESS.md 5.22 e 10).
-- O plano grátis ganha uma leitura por conta, para o tutor preencher as vacinas
-- do primeiro pet sem digitar. Leitura que falha não conta, como no Premium.
-- O Premium continua com o limite mensal.

create or replace function public.cartao_leituras_gratis() returns int language sql immutable as $$ select 1 $$;

/** Leituras que já contaram nesta conta, em qualquer mês (base da leitura grátis). */
create or replace function public.cartao_leituras_total(p_tutor uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.cartao_leituras where tutor_id = p_tutor and status <> 'falhou'
$$;

create or replace function public.cartao_leitura_reservar(p_pet_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_usadas int;
  v_limite int;
  v_premium boolean;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para ler o cartão.' using errcode = '42501'; end if;
  if not public.is_pet_owner(p_pet_id) then raise exception 'Este pet não está disponível nesta conta.' using errcode = '42501'; end if;
  -- A trava na conta impede duas reservas ao mesmo tempo passarem do limite.
  select plano = 'premium' into v_premium from public.profiles where id = auth.uid() for update;
  if coalesce(v_premium, false) then
    v_usadas := public.cartao_leituras_mes(auth.uid());
    v_limite := public.cartao_limite_mensal();
    if v_usadas >= v_limite then
      raise exception 'Você já fez as % leituras deste mês. No próximo mês o limite volta.', v_limite
        using errcode = '23514', hint = 'plano_limite';
    end if;
  else
    v_usadas := public.cartao_leituras_total(auth.uid());
    v_limite := public.cartao_leituras_gratis();
    if v_usadas >= v_limite then
      raise exception 'Você já usou a leitura grátis. Ler o cartão de vacina por foto faz parte do Premium.'
        using errcode = '42501', hint = 'plano_limite';
    end if;
  end if;
  insert into public.cartao_leituras (tutor_id, pet_id) values (auth.uid(), p_pet_id) returning id into v_id;
  return jsonb_build_object('id', v_id, 'restantes', v_limite - v_usadas - 1, 'gratis', not coalesce(v_premium, false));
end;
$$;

-- Para a tela: quantas leituras restam (no mês para o Premium; na conta para o grátis).
create or replace function public.cartao_leituras_restantes()
returns int language sql stable security definer set search_path = public as $$
  select case when (select plano from public.profiles where id = auth.uid()) = 'premium'
    then greatest(public.cartao_limite_mensal() - public.cartao_leituras_mes(auth.uid()), 0)
    else greatest(public.cartao_leituras_gratis() - public.cartao_leituras_total(auth.uid()), 0)
  end
$$;

revoke all on function public.cartao_leituras_total(uuid), public.cartao_leituras_gratis() from public, anon, authenticated;
revoke all on function public.cartao_leitura_reservar(uuid), public.cartao_leituras_restantes() from public, anon;
grant execute on function public.cartao_leitura_reservar(uuid), public.cartao_leituras_restantes() to authenticated;

notify pgrst, 'reload schema';
