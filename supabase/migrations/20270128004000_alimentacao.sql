-- Alimentação do pet: alimentos cadastrados, plano de refeições, o que foi
-- servido e restrições alimentares.
--
-- O app guarda o que o tutor e o veterinário definiram. Não há cálculo de
-- porção nem recomendação de dieta em nenhuma parte deste esquema.

create table public.alimentos_pet (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  marca text check (char_length(marca) between 1 and 60),
  tipo text not null check (tipo in ('racao_seca', 'racao_umida', 'natural', 'petisco', 'outro')),
  composicao text check (char_length(composicao) between 1 and 600),
  -- Tamanho da embalagem e quanto ainda tem, em gramas (o estoque entra na tela depois).
  embalagem_g integer check (embalagem_g between 1 and 100000),
  estoque_g integer check (estoque_g between 0 and 100000),
  ativo boolean not null default true,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index alimentos_pet_pet on public.alimentos_pet (pet_id, criado_em desc);

create table public.refeicoes_plano (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  alimento_id uuid not null references public.alimentos_pet (id) on delete cascade,
  horario time not null,
  quantidade numeric(7, 2) not null check (quantidade > 0 and quantidade <= 5000),
  unidade text not null check (unidade in ('g', 'xicara', 'colher', 'sache', 'lata', 'unidade', 'ml')),
  observacao text check (char_length(observacao) between 1 and 200),
  ativo boolean not null default true,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- Um horário por pet entre as refeições ativas.
create unique index refeicoes_plano_horario on public.refeicoes_plano (pet_id, horario) where ativo;

create table public.refeicoes_servidas (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  -- O registro sobrevive à refeição e ao alimento: fica o nome de quando foi servido.
  plano_id uuid references public.refeicoes_plano (id) on delete set null,
  alimento_id uuid references public.alimentos_pet (id) on delete set null,
  alimento_nome text not null check (char_length(btrim(alimento_nome)) between 1 and 80),
  tipo text not null default 'refeicao' check (tipo in ('refeicao', 'petisco')),
  -- Dia local de quem serviu: é por ele que "a refeição das 7h de hoje" é única.
  dia date not null,
  servida_em timestamptz not null default now(),
  quantidade numeric(7, 2) check (quantidade > 0 and quantidade <= 5000),
  unidade text check (unidade in ('g', 'xicara', 'colher', 'sache', 'lata', 'unidade', 'ml')),
  comeu text check (comeu in ('tudo', 'parte', 'nada')),
  observacao text check (char_length(observacao) between 1 and 200),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  constraint refeicoes_servidas_dia_coerente check (dia between (criado_em at time zone 'UTC')::date - 1 and (criado_em at time zone 'UTC')::date + 1)
);
-- A mesma refeição do plano não é servida duas vezes no dia (guarda compartilhada).
create unique index refeicoes_servidas_uma_por_dia on public.refeicoes_servidas (plano_id, dia) where plano_id is not null;
create index refeicoes_servidas_pet on public.refeicoes_servidas (pet_id, dia desc);

create table public.restricoes_alimentares (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  alimento text not null check (char_length(btrim(alimento)) between 1 and 80),
  motivo text not null check (motivo in ('alergia', 'intolerancia', 'orientacao_vet', 'outro')),
  observacao text check (char_length(observacao) between 1 and 200),
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create unique index restricoes_alimentares_unica on public.restricoes_alimentares (pet_id, lower(alimento));

/** O pet não muda; a refeição e o registro servido só apontam para coisas do mesmo pet. */
create or replace function public.alimentacao_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.pet_id := old.pet_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
  else
    new.criado_em := now();
  end if;
  if tg_table_name in ('alimentos_pet', 'refeicoes_plano') then
    new.atualizado_em := now();
  end if;
  -- Cada tabela tem as próprias colunas: o teste do nome fica em um "if" à
  -- parte, porque o plpgsql resolve os campos de toda a expressão de uma vez.
  if tg_table_name = 'refeicoes_plano' then
    if not exists (select 1 from public.alimentos_pet a where a.id = new.alimento_id and a.pet_id = new.pet_id) then
      raise exception 'O alimento precisa ser do mesmo pet.';
    end if;
  end if;
  if tg_table_name = 'refeicoes_servidas' then
    if tg_op = 'UPDATE' then
      -- Depois de servida, só muda o quanto comeu e a observação. As ligações
      -- podem virar null (a refeição ou o alimento foi apagado), nunca trocar.
      if new.plano_id is not null then new.plano_id := old.plano_id; end if;
      if new.alimento_id is not null then new.alimento_id := old.alimento_id; end if;
      new.alimento_nome := old.alimento_nome;
      new.tipo := old.tipo;
      new.dia := old.dia;
      new.servida_em := old.servida_em;
    else
      if new.plano_id is not null
         and not exists (select 1 from public.refeicoes_plano r where r.id = new.plano_id and r.pet_id = new.pet_id) then
        raise exception 'A refeição precisa ser do mesmo pet.';
      end if;
      if new.alimento_id is not null
         and not exists (select 1 from public.alimentos_pet a where a.id = new.alimento_id and a.pet_id = new.pet_id) then
        raise exception 'O alimento precisa ser do mesmo pet.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['alimentos_pet', 'refeicoes_plano', 'refeicoes_servidas', 'restricoes_alimentares'] loop
    execute format('create trigger alimentacao_conferir before insert or update on public.%I for each row execute function public.alimentacao_conferir()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%s: quem cuida do pet lê" on public.%I for select to authenticated using (public.is_pet_owner(pet_id))', t, t);
    execute format('create policy "%s: quem cuida do pet cria" on public.%I for insert to authenticated with check (public.is_pet_owner(pet_id))', t, t);
    execute format('create policy "%s: quem cuida do pet altera" on public.%I for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id))', t, t);
    execute format('create policy "%s: quem cuida do pet apaga" on public.%I for delete to authenticated using (public.is_pet_owner(pet_id))', t, t);
    -- Pet em somente leitura pelo plano: mesmas regras dos outros registros.
    execute format('create trigger zz_plano_limite_registro before insert or update or delete on public.%I for each row execute function public.plano_limitar_registro_pet()', t);
  end loop;
end;
$$;

/**
 * Alimentação de um pet para o cuidador temporário: restrições, plano do dia
 * e o que já foi servido em `p_dia`. Só é chamada de dentro de
 * cuidador_visao, que já conferiu o código e o prazo do acesso.
 */
create or replace function public.alimentacao_do_pet(p_pet uuid, p_dia date)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'restricoes', coalesce((
      select jsonb_agg(jsonb_build_object('alimento', r.alimento, 'motivo', r.motivo, 'observacao', r.observacao) order by lower(r.alimento))
      from public.restricoes_alimentares r where r.pet_id = p_pet), '[]'::jsonb),
    'refeicoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'horario', to_char(rp.horario, 'HH24:MI'), 'alimento', a.nome, 'marca', a.marca,
        'quantidade', rp.quantidade, 'unidade', rp.unidade, 'observacao', rp.observacao,
        'servida', exists (select 1 from public.refeicoes_servidas s where s.plano_id = rp.id and s.dia = p_dia)) order by rp.horario)
      from public.refeicoes_plano rp join public.alimentos_pet a on a.id = rp.alimento_id
      where rp.pet_id = p_pet and rp.ativo), '[]'::jsonb))
$$;
revoke all on function public.alimentacao_do_pet(uuid, date) from public, anon, authenticated;

-- Cuidador temporário: a mesma visão de antes, agora com a alimentação de
-- cada pet. Restrições e plano de refeições vão sempre: quem cuida do pet
-- precisa saber o que ele come e o que não pode comer.
create or replace function public.cuidador_visao(p_codigo text) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.cuidador_acessos;u public.profiles;v_fuso text;v_dia date;
begin
 select * into a from public.cuidador_acessos where codigo=p_codigo and revogado_em is null and inicio<=now() and fim>now() for update;
 if not found then return jsonb_build_object('valido',false); end if;
 update public.cuidador_acessos set aberturas=aberturas+1,ultima_abertura_em=now() where id=a.id;
 if not exists(select 1 from public.cuidador_registros where acesso_id=a.id and acao='abriu' and criado_em>now()-interval '1 hour') then insert into public.cuidador_registros(acesso_id,acao) values(a.id,'abriu'); end if;
 select * into u from public.profiles where id=a.tutor_id;
 v_fuso:=public.cuidador_fuso(a.tutor_id);v_dia:=(now() at time zone v_fuso)::date;
 return jsonb_build_object('valido',true,'cuidador',a.cuidador,'fim',a.fim,
 'tutor',jsonb_build_object('nome',u.nome,'telefone',case when a.ver_contatos then u.telefone end,'whatsapp',case when a.ver_contatos then (to_jsonb(u)->>'whatsapp')::boolean end,
 'emergencia_nome',case when a.ver_contatos then to_jsonb(u)->>'contato_emergencia_nome' end,'emergencia_telefone',case when a.ver_contatos then to_jsonb(u)->>'contato_emergencia_telefone' end),
 'ver',jsonb_build_object('vacinas',a.ver_vacinas,'remedios',a.ver_remedios,'contatos',a.ver_contatos),
 'pets',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome,'especie',p.especie,'sexo',p.sexo,'foto_url',p.foto_url,
 'alergias',case when a.ver_contatos then p.alergias end,'veterinario',case when a.ver_contatos then to_jsonb(p)->>'veterinario' end,
 'alimentacao',public.alimentacao_do_pet(p.id,v_dia),
 'vacinas',case when a.ver_vacinas then coalesce((select jsonb_agg(jsonb_build_object('nome',v.nome,'proxima_dose',v.proxima_dose) order by v.nome) from (select distinct on (nome) nome,proxima_dose from public.vaccinations where pet_id=p.id order by nome,aplicada_em desc,id desc)v),'[]'::jsonb) end,
 'vermifugo',case when a.ver_vacinas then (select max(aplicado_em) from public.dewormings where pet_id=p.id) end,
 'doses',case when a.ver_remedios then coalesce((select jsonb_agg(jsonb_build_object('medication_id',m.id,'nome',m.nome,'dose',m.dose,'prevista_para',t.instante,'confirmada_em',d.confirmada_em,'confirmada_por',case when d.origem='cuidador' then d.confirmada_por else 'o tutor' end) order by t.instante,m.id)
 from public.medications m cross join lateral unnest(m.horarios) h(hora) cross join lateral(select ((v_dia+h.hora) at time zone v_fuso) instante)t
 left join public.medication_doses d on d.medication_id=m.id and d.prevista_para=t.instante
 where m.pet_id=p.id and m.ativo and m.inicio<=v_dia and (m.fim is null or m.fim>=v_dia)),'[]'::jsonb) end
 ) order by p.nome,p.id) from public.pets p where p.id=any(a.pet_ids) and p.tutor_id=a.tutor_id and p.ativo and not coalesce(p.em_memoria,false)),'[]'::jsonb));
end; $$;

revoke all on function public.cuidador_visao(text) from public;
grant execute on function public.cuidador_visao(text) to anon, authenticated;
