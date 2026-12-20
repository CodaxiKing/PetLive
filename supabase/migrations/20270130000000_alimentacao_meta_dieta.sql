-- Alimentação: meta calórica e dieta terapêutica definidas pelo veterinário,
-- alimentação natural com o plano do profissional, e as calorias de cada
-- alimento para acompanhar a meta.
--
-- Como no resto da alimentação, o app só guarda o que o profissional
-- definiu: não calcula a meta nem sugere dieta.

-- Calorias do alimento, conforme a embalagem ou o profissional: por 100 g
-- (ração, alimentação natural pesada) e por unidade servida (sachê, lata,
-- xícara, colher, petisco).
alter table public.alimentos_pet
  add column if not exists kcal_por_100g numeric(6, 1) check (kcal_por_100g > 0 and kcal_por_100g <= 900),
  add column if not exists kcal_por_unidade numeric(7, 1) check (kcal_por_unidade > 0 and kcal_por_unidade <= 5000);

create table public.dietas_pet (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  -- Ração, alimentação natural ou as duas juntas.
  abordagem text not null default 'racao' check (abordagem in ('racao', 'natural', 'mista')),
  -- Meta de calorias por dia, definida pelo profissional.
  kcal_dia integer check (kcal_dia between 20 and 10000),
  -- Dieta terapêutica, quando houver ("Renal", "Hipoalergênica", "Controle de peso").
  dieta_terapeutica text check (char_length(btrim(dieta_terapeutica)) between 1 and 80),
  profissional text not null check (char_length(btrim(profissional)) between 1 and 80),
  tipo_profissional text not null default 'veterinario' check (tipo_profissional in ('veterinario', 'nutricionista', 'outro')),
  -- O plano escrito pelo profissional (alimentação natural, porções, o que evitar).
  orientacoes text check (char_length(orientacoes) between 1 and 2000),
  inicio date not null default current_date,
  revisar_em date,
  ativo boolean not null default true,
  encerrada_em timestamptz,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint dietas_pet_revisao check (revisar_em is null or revisar_em >= inicio),
  constraint dietas_pet_tem_meta check (kcal_dia is not null or dieta_terapeutica is not null or orientacoes is not null or abordagem <> 'racao')
);
-- Uma dieta em vigor por pet; as encerradas ficam no histórico.
create unique index dietas_pet_uma_ativa on public.dietas_pet (pet_id) where ativo;
create index dietas_pet_pet on public.dietas_pet (pet_id, inicio desc);

create or replace function public.dietas_pet_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.pet_id := old.pet_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    -- Encerrada não volta a valer: o histórico fica como estava.
    if not old.ativo then
      raise exception 'Esta dieta já foi encerrada. Cadastre uma nova.';
    end if;
    if old.ativo and not new.ativo then new.encerrada_em := now(); end if;
  else
    new.criado_em := now();
    new.encerrada_em := case when new.ativo then null else now() end;
  end if;
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger dietas_pet_conferir before insert or update on public.dietas_pet
  for each row execute function public.dietas_pet_conferir();

alter table public.dietas_pet enable row level security;
revoke all on public.dietas_pet from public, anon, authenticated;
grant select, insert, update, delete on public.dietas_pet to authenticated;
create policy "dietas_pet: quem cuida do pet lê" on public.dietas_pet for select to authenticated using (public.is_pet_owner(pet_id));
create policy "dietas_pet: quem cuida do pet cria" on public.dietas_pet for insert to authenticated with check (public.is_pet_owner(pet_id));
create policy "dietas_pet: quem cuida do pet altera" on public.dietas_pet for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "dietas_pet: quem cuida do pet apaga" on public.dietas_pet for delete to authenticated using (public.is_pet_owner(pet_id));
create trigger zz_plano_limite_registro before insert or update or delete on public.dietas_pet
  for each row execute function public.plano_limitar_registro_pet();

-- Exportação LGPD: o exportador atual continua valendo e ganha as dietas.
alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_dietas;
revoke all on function public.exportar_meus_dados_sem_dietas() from public, anon, authenticated;

create function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_dietas() || jsonb_build_object(
    'dietas_pet', (
      select coalesce(jsonb_agg(to_jsonb(d) order by d.criado_em, d.id), '[]'::jsonb)
      from public.dietas_pet d join public.pets p on p.id = d.pet_id
      where p.tutor_id = v_tutor
    )
  );
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;

notify pgrst, 'reload schema';
