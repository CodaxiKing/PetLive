-- Rotina de cuidados: novos itens e histórico de conclusão.
--
-- 1. A rotina ganha tosa, corte de unhas, limpeza de ouvidos, escovação dos
--    pelos e higienização de acessórios. Continuam sendo lembretes comuns
--    (origem = 'rotina'), um por pet e item.
-- 2. Cada "feito" de um lembrete passa a deixar um registro com quem fez e
--    quando, para a guarda compartilhada.

alter table public.reminders drop constraint if exists reminders_rotina_item_check;
alter table public.reminders add constraint reminders_rotina_item_check check (
  rotina_item in (
    'antipulgas', 'vermifugo', 'banho', 'dentes', 'aniversario',
    'tosa', 'unhas', 'ouvidos', 'escovacao', 'acessorios',
    'senior_consulta', 'senior_pesagem', 'senior_exames'
  )
);
comment on column public.reminders.rotina_item is
  'Item da rotina: antipulgas, vermifugo, banho, dentes, aniversario, tosa, unhas, ouvidos, escovacao, acessorios ou os da rotina do pet sênior.';

create table public.cuidados_feitos (
  id uuid primary key default gen_random_uuid(),
  -- Lembrete geral (sem pet) também pode ser concluído: fica só para quem fez.
  pet_id uuid references public.pets (id) on delete cascade,
  -- O histórico sobrevive ao lembrete: ficam o título e o item de quando foi feito.
  reminder_id uuid references public.reminders (id) on delete set null,
  rotina_item text,
  tipo text,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  previsto_para timestamptz,
  feito_em timestamptz not null default now(),
  feito_por uuid default auth.uid() references public.profiles (id) on delete set null
);
create index cuidados_feitos_pet on public.cuidados_feitos (pet_id, feito_em desc);
create index cuidados_feitos_autor on public.cuidados_feitos (feito_por, feito_em desc) where pet_id is null;

alter table public.cuidados_feitos enable row level security;
revoke all on public.cuidados_feitos from public, anon, authenticated;
-- Sem update: o histórico não é reescrito. Dá para apagar um "feito" marcado por engano.
grant select, insert, delete on public.cuidados_feitos to authenticated;

create policy "cuidados_feitos: quem cuida do pet lê"
  on public.cuidados_feitos for select to authenticated
  using ((pet_id is not null and public.is_pet_owner(pet_id)) or (pet_id is null and feito_por = auth.uid()));
create policy "cuidados_feitos: quem cuida do pet registra em seu nome"
  on public.cuidados_feitos for insert to authenticated
  with check (feito_por = auth.uid() and (pet_id is null or public.is_pet_owner(pet_id)));
create policy "cuidados_feitos: quem cuida do pet apaga"
  on public.cuidados_feitos for delete to authenticated
  using ((pet_id is not null and public.is_pet_owner(pet_id)) or (pet_id is null and feito_por = auth.uid()));

/** A autoria e a hora são do servidor, não do aparelho. */
create or replace function public.cuidados_feitos_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.feito_por := auth.uid();
  new.feito_em := now();
  return new;
end;
$$;
create trigger cuidados_feitos_conferir before insert on public.cuidados_feitos
  for each row execute function public.cuidados_feitos_conferir();
create trigger zz_plano_limite_registro before insert or update or delete on public.cuidados_feitos
  for each row execute function public.plano_limitar_registro_pet();

/**
 * Conclui um lembrete e guarda quem fez, numa só transação.
 *
 * p_prevista é a data que o aparelho estava vendo: se outra pessoa já
 * concluiu (a data mudou ou o lembrete foi desligado), nada acontece e a
 * função devolve false, sem duplicar o histórico.
 * p_proxima é a próxima ocorrência, calculada no aparelho com o fuso do
 * tutor; null desliga um lembrete que não se repete.
 *
 * Roda com os direitos de quem chama: a RLS de reminders e de
 * cuidados_feitos decide quem pode.
 */
create or replace function public.concluir_cuidado(p_reminder uuid, p_prevista timestamptz, p_proxima timestamptz)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  r public.reminders;
begin
  if p_proxima is not null and p_proxima <= p_prevista then
    raise exception 'A próxima data precisa ser depois da atual.';
  end if;

  update public.reminders
     set proxima_em = coalesce(p_proxima, proxima_em),
         ativo = p_proxima is not null,
         ultimo_aviso_em = now()
   where id = p_reminder and ativo and proxima_em = p_prevista
   returning * into r;
  if not found then
    return false;
  end if;

  insert into public.cuidados_feitos (pet_id, reminder_id, rotina_item, tipo, titulo, previsto_para)
  values (r.pet_id, r.id, r.rotina_item, r.tipo, r.titulo, p_prevista);
  return true;
end;
$$;
revoke all on function public.concluir_cuidado(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.concluir_cuidado(uuid, timestamptz, timestamptz) to authenticated;
