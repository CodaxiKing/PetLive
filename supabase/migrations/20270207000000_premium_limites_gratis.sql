-- PetLive: limites do plano grátis (BUSINESS.md 10): 2 pets e 5 documentos de
-- saúde por conta. Continua tudo DESLIGADO (plano_limites_config.ativo): só
-- vale quando a compra do Premium estiver funcionando na loja de apps.
-- Quem já passou do limite não perde nada: só não adiciona mais.
begin;

alter table public.plano_limites_config
  add column if not exists documentos_gratis integer not null default 5 check (documentos_gratis between 1 and 100);
alter table public.plano_limites_config alter column pets_gratis set default 2;
-- Só troca o valor de fábrica; uma escolha já ligada pela equipe fica como está.
update public.plano_limites_config set pets_gratis = 2 where id and not ativo and pets_gratis = 1;

create or replace function public.plano_limitar_documento() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_limite int;
  v_plano text;
begin
  select documentos_gratis into v_limite from public.plano_limites_config where id and ativo;
  if not found then return new; end if;
  -- A trava na conta impede dois envios ao mesmo tempo passarem do limite.
  select plano into v_plano from public.profiles where id = new.tutor_id for update;
  if not found or v_plano = 'premium' then return new; end if;
  if (select count(*) from public.documentos_saude where tutor_id = new.tutor_id) >= v_limite then
    raise exception 'O plano grátis guarda até % documentos. Os que você já salvou continuam disponíveis.', v_limite
      using errcode = '23514', hint = 'plano_limite';
  end if;
  return new;
end;
$$;
revoke all on function public.plano_limitar_documento() from public, anon, authenticated;
drop trigger if exists zz_plano_limite_documento on public.documentos_saude;
create trigger zz_plano_limite_documento before insert on public.documentos_saude
  for each row execute function public.plano_limitar_documento();

-- Mesma resposta de antes, mais a quota de documentos (o app antigo ignora).
create or replace function public.limites_meu_plano(p_tutor uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ativo boolean;
  v_limite int;
  v_documentos int;
  v_plano text;
  v_pets bigint;
begin
  if auth.uid() is null or auth.uid() is distinct from p_tutor then raise exception 'A conta mudou. Entre novamente.'; end if;
  select coalesce(ativo, false), pets_gratis, documentos_gratis into v_ativo, v_limite, v_documentos from public.plano_limites_config where id;
  select plano into v_plano from public.profiles where id = p_tutor;
  select count(*) into v_pets from public.pets where tutor_id = p_tutor and not coalesce(em_memoria, false);
  return jsonb_build_object(
    'limites_ativos', coalesce(v_ativo, false),
    'plano', v_plano,
    'pets_limite', case when v_ativo and v_plano is distinct from 'premium' then v_limite end,
    'pets_ativos', v_pets,
    'pode_cadastrar_pet', not coalesce(v_ativo, false) or v_plano is not distinct from 'premium' or v_pets < v_limite,
    'documentos_limite', case when v_ativo and v_plano is distinct from 'premium' then v_documentos end,
    'documentos_usados', (select count(*) from public.documentos_saude where tutor_id = p_tutor),
    'pets_somente_leitura', coalesce((select jsonb_agg(p.id order by p.criado_em, p.id) from public.pets p where p.tutor_id = p_tutor and not public.plano_pet_editavel(p.id)), '[]'::jsonb));
end;
$$;
revoke all on function public.limites_meu_plano(uuid) from public, anon;
grant execute on function public.limites_meu_plano(uuid) to authenticated;

commit;
