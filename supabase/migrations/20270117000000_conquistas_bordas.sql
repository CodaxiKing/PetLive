-- PetLive: conquistas e bordas da foto do pet (BUSINESS.md 5.46).
-- Conquista é um marco que fica para sempre (diferente do selo de cuidado,
-- que some quando a condição deixa de valer). Continua sem ranking, sem
-- pontos e sem aviso de cobrança.
-- Borda é a moldura da foto do pet: três são livres, cinco são liberadas por
-- uma conquista do próprio pet e o Premium do titular abre a coleção inteira.
-- A regra vale no servidor: o app só mostra.

create table public.pet_conquistas (
  pet_id uuid not null references public.pets (id) on delete cascade,
  conquista text not null check (conquista in (
    'primeira_vacina', 'primeira_pesagem', 'primeira_consulta', 'primeiro_marco',
    'primeiro_passeio', 'passeios_10', 'doses_30', 'carteirinha_completa', 'um_ano'
  )),
  conquistada_em timestamptz not null default now(),
  primary key (pet_id, conquista)
);
alter table public.pet_conquistas enable row level security;
revoke all on public.pet_conquistas from public, anon, authenticated;
grant select on public.pet_conquistas to authenticated;
create policy "pet_conquistas: dono e família veem as dos pets autorizados" on public.pet_conquistas
  for select to authenticated
  using (public.is_pet_owner(pet_id));

alter table public.pets add column borda text not null default 'nenhuma' check (borda in (
  'nenhuma', 'ceu', 'lilas',
  'saude', 'explorador', 'cuidadoso', 'ouro', 'veterano',
  'arco_iris', 'noite', 'coral', 'esmeralda', 'festa'
));

/** Conquistas que o pet já merece (as mesmas regras do catálogo do app). */
create or replace function public.conquistas_do_pet(p pets)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select array_remove(array[
    case when exists (select 1 from vaccinations where pet_id = p.id) then 'primeira_vacina' end,
    case when exists (select 1 from weights where pet_id = p.id) then 'primeira_pesagem' end,
    case when exists (select 1 from visits where pet_id = p.id) then 'primeira_consulta' end,
    case when exists (select 1 from marcos where pet_id = p.id) then 'primeiro_marco' end,
    case when exists (select 1 from passeios_tutor where pet_id = p.id and dados->>'status' = 'concluido') then 'primeiro_passeio' end,
    case when (select count(*) from passeios_tutor where pet_id = p.id and dados->>'status' = 'concluido') >= 10 then 'passeios_10' end,
    case when (
        select count(*) from medication_doses d join medications m on m.id = d.medication_id
        where m.pet_id = p.id and d.confirmada_em is not null
      ) >= 30 then 'doses_30' end,
    -- A mesma regra do selo "Cartão completo".
    case when 'cartao_completo' = any (public.selos_do_pet(p)) then 'carteirinha_completa' end,
    case when p.criado_em <= now() - interval '1 year' then 'um_ano' end
  ], null)
$$;
revoke all on function public.conquistas_do_pet(pets) from public, anon, authenticated;

/** A borda pode ser usada neste pet: livre, conquistada por ele ou Premium do titular. */
create or replace function public.borda_liberada(p_pet uuid, p_borda text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_borda in ('nenhuma', 'ceu', 'lilas')
    or exists (
      select 1 from pets p join profiles pr on pr.id = p.tutor_id
      where p.id = p_pet and pr.plano = 'premium'
    )
    or exists (
      select 1
      from pet_conquistas c
      join (values
        ('saude', 'primeira_vacina'),
        ('explorador', 'passeios_10'),
        ('cuidadoso', 'doses_30'),
        ('ouro', 'carteirinha_completa'),
        ('veterano', 'um_ano')
      ) as b (borda, conquista) on b.conquista = c.conquista
      where c.pet_id = p_pet and b.borda = p_borda
    )
$$;
revoke all on function public.borda_liberada(uuid, text) from public, anon, authenticated;

create or replace function public.pets_validar_borda()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    -- Pet novo ainda não tem conquista: começa sem borda.
    new.borda := 'nenhuma';
  elsif new.borda is distinct from old.borda and not public.borda_liberada(new.id, new.borda) then
    raise exception 'Esta borda ainda não foi liberada para este pet.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.pets_validar_borda() from public, anon, authenticated;
create trigger pets_validar_borda
  before insert or update of borda on public.pets
  for each row execute function public.pets_validar_borda();

/**
 * O app chama ao abrir o perfil do pet ou a tela de conquistas: registra as
 * conquistas novas (nunca tira uma) e devolve tudo que a tela precisa.
 */
create or replace function public.conferir_conquistas(p_pet uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p pets;
  v_novas text[] := '{}';
begin
  if not public.is_pet_owner(p_pet) then
    raise exception 'Pet não encontrado.' using errcode = '42501';
  end if;
  select * into p from pets where id = p_pet;
  -- Pet em memória mantém o que já conquistou (BUSINESS.md 5.39).
  if not coalesce(p.em_memoria, false) then
    with novas as (
      insert into pet_conquistas (pet_id, conquista)
      select p.id, c from unnest(public.conquistas_do_pet(p)) c
      on conflict do nothing
      returning conquista
    )
    select coalesce(array_agg(conquista), '{}') into v_novas from novas;
  end if;
  return jsonb_build_object(
    'conquistas', coalesce((
      select jsonb_agg(jsonb_build_object('codigo', conquista, 'em', conquistada_em) order by conquistada_em, conquista)
      from pet_conquistas where pet_id = p.id
    ), '[]'::jsonb),
    'novas', to_jsonb(v_novas),
    'borda', p.borda,
    'premium', exists (select 1 from profiles where id = p.tutor_id and plano = 'premium')
  );
end;
$$;
revoke all on function public.conferir_conquistas(uuid) from public, anon;
grant execute on function public.conferir_conquistas(uuid) to authenticated;

/**
 * Fim do Premium: as bordas que só o Premium liberava saem dos pets do titular.
 * As conquistadas pelo pet ficam. Pet somente em leitura recusa a edição
 * (limite do plano grátis): esse mantém a borda, para o fim do plano nunca falhar.
 */
create or replace function public.bordas_ao_sair_do_premium()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pet uuid;
begin
  for v_pet in
    select id from pets where tutor_id = new.id and not public.borda_liberada(id, borda)
  loop
    begin
      update pets set borda = 'nenhuma' where id = v_pet;
    exception when others then
      null;
    end;
  end loop;
  return null;
end;
$$;
revoke all on function public.bordas_ao_sair_do_premium() from public, anon, authenticated;
create trigger profiles_bordas_ao_sair_do_premium
  after update of plano on public.profiles
  for each row
  when (old.plano = 'premium' and new.plano is distinct from 'premium')
  execute function public.bordas_ao_sair_do_premium();
