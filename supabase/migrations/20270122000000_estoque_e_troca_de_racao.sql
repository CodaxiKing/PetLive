-- Alimentação: estoque de ração que baixa sozinho e troca de ração
-- (transição alimentar) com histórico.
--
-- O app continua sem calcular porção: o estoque desce pelo que o tutor
-- marcou como servido, e a troca guarda o cronograma que ele escolheu.

/**
 * Baixa o estoque do alimento quando uma refeição em gramas é servida e
 * devolve quando o "servi" é desfeito. Outras unidades (xícara, sachê) não
 * são convertidas, então não mexem no estoque.
 */
create or replace function public.alimentacao_baixar_estoque()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.alimento_id is not null and new.unidade = 'g' and new.quantidade is not null then
      update public.alimentos_pet
         set estoque_g = greatest(estoque_g - round(new.quantidade)::integer, 0)
       where id = new.alimento_id and estoque_g is not null;
    end if;
    return new;
  end if;
  if old.alimento_id is not null and old.unidade = 'g' and old.quantidade is not null then
    update public.alimentos_pet
       set estoque_g = least(estoque_g + round(old.quantidade)::integer, 100000)
     where id = old.alimento_id and estoque_g is not null;
  end if;
  return old;
end;
$$;
create trigger alimentacao_baixar_estoque after insert or delete on public.refeicoes_servidas
  for each row execute function public.alimentacao_baixar_estoque();

create table public.transicoes_alimentares (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  -- O histórico sobrevive aos alimentos: ficam os nomes de quando a troca começou.
  de_alimento_id uuid references public.alimentos_pet (id) on delete set null,
  para_alimento_id uuid references public.alimentos_pet (id) on delete set null,
  de_nome text not null check (char_length(btrim(de_nome)) between 1 and 80),
  para_nome text not null check (char_length(btrim(para_nome)) between 1 and 80),
  inicio date not null,
  dias integer not null check (dias between 3 and 30),
  status text not null default 'em_andamento' check (status in ('em_andamento', 'concluida', 'interrompida')),
  encerrada_em timestamptz,
  adaptacao text check (adaptacao in ('bem', 'parcial', 'mal')),
  observacao text check (char_length(observacao) between 1 and 400),
  -- Lembretes criados para as fases, para apagar os que sobrarem ao encerrar.
  reminder_ids uuid[] not null default '{}' check (cardinality(reminder_ids) <= 8),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  constraint transicoes_encerramento_coerente check ((status = 'em_andamento') = (encerrada_em is null))
);
create index transicoes_alimentares_pet on public.transicoes_alimentares (pet_id, inicio desc);
-- Uma troca em andamento por pet.
create unique index transicoes_alimentares_uma_ativa on public.transicoes_alimentares (pet_id) where status = 'em_andamento';

create or replace function public.transicoes_alimentares_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.status := 'em_andamento';
    new.encerrada_em := null;
    if new.de_alimento_id is null or new.para_alimento_id is null or new.de_alimento_id = new.para_alimento_id then
      raise exception 'Escolha duas rações diferentes para a troca.';
    end if;
    if (select count(*) from public.alimentos_pet a where a.id in (new.de_alimento_id, new.para_alimento_id) and a.pet_id = new.pet_id) <> 2 then
      raise exception 'As rações precisam ser do mesmo pet.';
    end if;
    return new;
  end if;

  -- Depois de criada, a troca só é encerrada (ou reaberta) e anotada.
  new.pet_id := old.pet_id;
  new.de_nome := old.de_nome;
  new.para_nome := old.para_nome;
  new.inicio := old.inicio;
  new.dias := old.dias;
  new.criado_por := old.criado_por;
  new.criado_em := old.criado_em;
  -- As ligações podem virar null (alimento apagado), nunca trocar.
  if new.de_alimento_id is not null then new.de_alimento_id := old.de_alimento_id; end if;
  if new.para_alimento_id is not null then new.para_alimento_id := old.para_alimento_id; end if;
  if new.status = 'em_andamento' then
    new.encerrada_em := null;
  elsif old.status = 'em_andamento' then
    new.encerrada_em := now();
  else
    new.encerrada_em := old.encerrada_em;
  end if;
  return new;
end;
$$;
create trigger transicoes_alimentares_conferir before insert or update on public.transicoes_alimentares
  for each row execute function public.transicoes_alimentares_conferir();
create trigger zz_plano_limite_registro before insert or update or delete on public.transicoes_alimentares
  for each row execute function public.plano_limitar_registro_pet();

alter table public.transicoes_alimentares enable row level security;
revoke all on public.transicoes_alimentares from public, anon, authenticated;
grant select, insert, update, delete on public.transicoes_alimentares to authenticated;
create policy "transicoes_alimentares: quem cuida do pet lê" on public.transicoes_alimentares
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "transicoes_alimentares: quem cuida do pet cria" on public.transicoes_alimentares
  for insert to authenticated with check (public.is_pet_owner(pet_id));
create policy "transicoes_alimentares: quem cuida do pet altera" on public.transicoes_alimentares
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "transicoes_alimentares: quem cuida do pet apaga" on public.transicoes_alimentares
  for delete to authenticated using (public.is_pet_owner(pet_id));
