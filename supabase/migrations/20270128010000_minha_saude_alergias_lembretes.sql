-- Minha Saúde: perfil de alergias estruturado, sintomas de otite e de olhos e
-- lembretes ligados a uma condição.
--
-- O app guarda o que o tutor e o veterinário já sabem. Nada aqui diagnostica,
-- avalia risco ou sugere tratamento: a gravidade é a que foi informada.

-- ============================================================
-- 1. Perfil de alergias
-- ============================================================
create table public.alergias_pet (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  tipo text not null check (tipo in ('alimento', 'medicamento', 'picada', 'ambiente', 'contato', 'outro')),
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  -- Null = a pessoa não sabe dizer.
  gravidade text check (gravidade in ('leve', 'moderada', 'grave')),
  reacao text check (char_length(btrim(reacao)) between 1 and 160),
  -- Falso = suspeita de quem cuida; aparece assim em todo lugar.
  confirmada boolean not null default false,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now()
);
create unique index alergias_pet_unica on public.alergias_pet (pet_id, lower(btrim(nome)));

create or replace function public.alergias_pet_conferir()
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
  return new;
end;
$$;
create trigger alergias_pet_conferir before insert or update on public.alergias_pet
  for each row execute function public.alergias_pet_conferir();
-- Pet em somente leitura pelo plano: mesmas regras dos outros registros de saúde.
create trigger zz_plano_limite_registro before insert or update or delete on public.alergias_pet
  for each row execute function public.plano_limitar_registro_pet();

alter table public.alergias_pet enable row level security;
revoke all on public.alergias_pet from public, anon, authenticated;
grant select, insert, update, delete on public.alergias_pet to authenticated;
create policy "alergias_pet: quem cuida do pet lê" on public.alergias_pet
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "alergias_pet: quem cuida do pet cria" on public.alergias_pet
  for insert to authenticated with check (public.is_pet_owner(pet_id));
create policy "alergias_pet: quem cuida do pet altera" on public.alergias_pet
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "alergias_pet: quem cuida do pet apaga" on public.alergias_pet
  for delete to authenticated using (public.is_pet_owner(pet_id));
comment on table public.alergias_pet is 'Alergias do pet informadas por quem cuida, com gravidade, reação e se o veterinário confirmou.';

-- O texto único que vai para a ficha, a carteirinha, o QR e o cuidador: as
-- alergias cadastradas (graves primeiro), os alimentos marcados como alergia
-- em Restrições alimentares e, por fim, o texto livre do cadastro do pet.
-- O mesmo formato de apps/tutor/src/saude/alergias.ts.
create or replace function public.alergias_texto(p_pet uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(concat_ws('; ',
    (select string_agg(
        btrim(a.nome) || ' ('
        || concat_ws(', ',
          case a.tipo when 'alimento' then 'alimento' when 'medicamento' then 'remédio' when 'picada' then 'picada ou pulga'
            when 'ambiente' then 'ambiente' when 'contato' then 'contato' end,
          a.gravidade,
          case when a.confirmada then 'confirmada pelo veterinário' else 'suspeita' end)
        || ')' || coalesce(': ' || btrim(a.reacao), ''),
        '; ' order by case a.gravidade when 'grave' then 0 when 'moderada' then 1 when 'leve' then 2 else 3 end, lower(btrim(a.nome)))
      from public.alergias_pet a where a.pet_id = p_pet),
    (select string_agg(btrim(r.alimento) || ' (alimento)' || coalesce(': ' || btrim(r.observacao), ''), '; ' order by lower(btrim(r.alimento)))
      from public.restricoes_alimentares r
      where r.pet_id = p_pet and r.motivo = 'alergia'
        and not exists (select 1 from public.alergias_pet a where a.pet_id = p_pet and lower(btrim(a.nome)) = lower(btrim(r.alimento)))),
    (select nullif(btrim(p.alergias), '') from public.pets p where p.id = p_pet)
  ), '')
$$;
revoke all on function public.alergias_texto(uuid) from public, anon, authenticated;

-- Ficha de emergência e carteirinha por link. A ficha ativa é reaproveitada
-- quando o tutor envia de novo, com o conteúdo do primeiro envio: aqui a parte
-- das alergias é sempre regravada, para a clínica não ler uma lista antiga.
alter function public.criar_link_carteirinha(uuid, text[], int, text, text, text) rename to criar_link_carteirinha_sem_alergias;
revoke all on function public.criar_link_carteirinha_sem_alergias(uuid, text[], int, text, text, text) from public, anon, authenticated;

create function public.criar_link_carteirinha(
  p_pet uuid, p_secoes text[], p_horas int default 24,
  p_tipo text default 'carteirinha', p_lugar text default null, p_canal text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resposta jsonb;
begin
  v_resposta := public.criar_link_carteirinha_sem_alergias(p_pet, p_secoes, p_horas, p_tipo, p_lugar, p_canal);
  update public.carteirinha_links
  set conteudo = conteudo || jsonb_build_object('alergias', public.alergias_texto(p_pet))
  where codigo = v_resposta->>'codigo' and pet_id = p_pet and tutor_id = auth.uid()
    and cancelado_em is null and 'alergias' = any (secoes);
  return v_resposta;
end;
$$;
revoke all on function public.criar_link_carteirinha(uuid, text[], int, text, text, text) from public, anon;
grant execute on function public.criar_link_carteirinha(uuid, text[], int, text, text, text) to authenticated;

-- QR da coleira: só quando o tutor ligou "Alergias e condições".
alter function public.qr_pet_publico(text) rename to qr_pet_publico_sem_alergias;
revoke all on function public.qr_pet_publico_sem_alergias(text) from public, anon, authenticated;

create function public.qr_pet_publico(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_resposta jsonb;
  v_pet uuid;
begin
  v_resposta := public.qr_pet_publico_sem_alergias(p_codigo);
  if coalesce((v_resposta->>'valido')::boolean, false) then
    select q.pet_id into v_pet from public.pet_qr_settings q where q.code = p_codigo and q.active and q.show_allergies;
    if v_pet is not null then
      v_resposta := jsonb_set(v_resposta, '{pet,alergias}', coalesce(to_jsonb(public.alergias_texto(v_pet)), 'null'::jsonb));
    end if;
  end if;
  return v_resposta;
end;
$$;
revoke all on function public.qr_pet_publico(text) from public;
grant execute on function public.qr_pet_publico(text) to anon, authenticated;

-- Cuidador temporário: só quando o tutor liberou "Alergias e contatos".
alter function public.cuidador_visao(text) rename to cuidador_visao_sem_alergias;
revoke all on function public.cuidador_visao_sem_alergias(text) from public, anon, authenticated;

create function public.cuidador_visao(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_resposta jsonb;
  v_pets jsonb;
begin
  v_resposta := public.cuidador_visao_sem_alergias(p_codigo);
  if coalesce((v_resposta->>'valido')::boolean, false) and coalesce((v_resposta->'ver'->>'contatos')::boolean, false) then
    select jsonb_agg(item || jsonb_build_object('alergias', public.alergias_texto((item->>'id')::uuid)) order by ordem) into v_pets
    from jsonb_array_elements(v_resposta->'pets') with ordinality as t(item, ordem);
    v_resposta := v_resposta || jsonb_build_object('pets', coalesce(v_pets, '[]'::jsonb));
  end if;
  return v_resposta;
end;
$$;
revoke all on function public.cuidador_visao(text) from public;
grant execute on function public.cuidador_visao(text) to anon, authenticated;

-- Selo Cartão completo: a alergia cadastrada no perfil conta como a do texto livre.
create or replace function public.selos_do_pet(p pets)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select array_remove(array[
    -- Vacinas em dia: tem vacina registrada e nenhuma vencida (a dose mais recente de cada uma).
    case when exists (select 1 from vaccinations where pet_id = p.id)
      and not exists (
        select 1 from (select distinct on (nome) proxima_dose from vaccinations where pet_id = p.id order by nome, aplicada_em desc) v
        where v.proxima_dose < current_date
      ) then 'vacinas' end,
    -- Rotina em dia: tem cuidados da rotina ligados e nenhum atrasado há mais de 7 dias,
    -- ou um vermífugo registrado nos últimos 3 meses.
    case when (
        exists (select 1 from reminders where pet_id = p.id and origem = 'rotina' and ativo)
        and not exists (select 1 from reminders where pet_id = p.id and origem = 'rotina' and ativo and proxima_em < now() - interval '7 days')
      ) or exists (select 1 from dewormings where pet_id = p.id and aplicado_em > current_date - 90)
      then 'rotina' end,
    -- Peso em dia: pesagem nos últimos 3 meses.
    case when exists (select 1 from weights where pet_id = p.id and medido_em > current_date - 90) then 'peso' end,
    case when p.criado_em <= now() - interval '1 year' then 'um_ano' end,
    case when exists (select 1 from visits where pet_id = p.id) then 'primeira_consulta' end,
    -- Cartão completo: os dados básicos e as seções da carteirinha preenchidos.
    case when p.foto_url is not null and p.nascimento is not null and p.raca is not null and p.peso_atual is not null
      and p.sexo is not null and p.castrado is not null
      and exists (select 1 from vaccinations where pet_id = p.id)
      and public.alergias_texto(p.id) is not null
      and nullif(trim(coalesce(p.veterinario, '')), '') is not null
      then 'cartao_completo' end
  ], null)
$$;
revoke all on function public.selos_do_pet(pets) from public, anon, authenticated;

-- ============================================================
-- 2. Otite e olhos: outros sintomas
-- ============================================================
-- O mesmo conteúdo de apps/tutor/src/saude/condicoesCatalogo.ts (um teste compara).
update public.catalogo_condicoes c
set campos = n->'campos', atualizado_em = now()
from jsonb_array_elements($sintomas$[
 {
  "tipo": "otite",
  "campos": [
   {
    "chave": "orelha",
    "rotulo": "Orelha",
    "tipo": "opcao",
    "opcoes": [
     {
      "valor": "direita",
      "rotulo": "Direita"
     },
     {
      "valor": "esquerda",
      "rotulo": "Esquerda"
     },
     {
      "valor": "duas",
      "rotulo": "As duas"
     }
    ]
   },
   {
    "chave": "coceira",
    "rotulo": "Coceira ou balançar a cabeça",
    "tipo": "escala",
    "maiorPior": true,
    "grafico": true
   },
   {
    "chave": "secrecao",
    "rotulo": "Secreção",
    "tipo": "opcao",
    "opcoes": [
     {
      "valor": "nenhuma",
      "rotulo": "Nenhuma"
     },
     {
      "valor": "leve",
      "rotulo": "Leve"
     },
     {
      "valor": "moderada",
      "rotulo": "Moderada",
      "atencao": true
     },
     {
      "valor": "intensa",
      "rotulo": "Intensa",
      "atencao": true
     }
    ]
   },
   {
    "chave": "odor",
    "rotulo": "Odor forte",
    "tipo": "sim_nao",
    "simAtencao": true
   },
   {
    "chave": "sintomas",
    "rotulo": "Outros sintomas",
    "tipo": "multi",
    "opcoes": [
     {
      "valor": "cabeca_inclinada",
      "rotulo": "Cabeça inclinada"
     },
     {
      "valor": "dor_toque",
      "rotulo": "Dor ao tocar"
     },
     {
      "valor": "vermelhidao",
      "rotulo": "Orelha vermelha"
     },
     {
      "valor": "inchaco",
      "rotulo": "Inchaço"
     },
     {
      "valor": "desequilibrio",
      "rotulo": "Desequilíbrio"
     }
    ]
   },
   {
    "chave": "limpeza",
    "rotulo": "Limpeza prescrita feita",
    "tipo": "sim_nao"
   }
  ]
 },
 {
  "tipo": "ocular",
  "campos": [
   {
    "chave": "olho",
    "rotulo": "Olho",
    "tipo": "opcao",
    "opcoes": [
     {
      "valor": "direito",
      "rotulo": "Direito"
     },
     {
      "valor": "esquerdo",
      "rotulo": "Esquerdo"
     },
     {
      "valor": "dois",
      "rotulo": "Os dois"
     }
    ]
   },
   {
    "chave": "vermelhidao",
    "rotulo": "Vermelhidão",
    "tipo": "opcao",
    "opcoes": [
     {
      "valor": "nenhuma",
      "rotulo": "Nenhuma"
     },
     {
      "valor": "leve",
      "rotulo": "Leve"
     },
     {
      "valor": "moderada",
      "rotulo": "Moderada",
      "atencao": true
     },
     {
      "valor": "intensa",
      "rotulo": "Intensa",
      "atencao": true
     }
    ]
   },
   {
    "chave": "secrecao",
    "rotulo": "Secreção",
    "tipo": "opcao",
    "opcoes": [
     {
      "valor": "nenhuma",
      "rotulo": "Nenhuma"
     },
     {
      "valor": "leve",
      "rotulo": "Leve"
     },
     {
      "valor": "moderada",
      "rotulo": "Moderada",
      "atencao": true
     },
     {
      "valor": "intensa",
      "rotulo": "Intensa",
      "atencao": true
     }
    ]
   },
   {
    "chave": "olho_fechado",
    "rotulo": "Mantém o olho fechado",
    "tipo": "sim_nao",
    "simAtencao": true
   },
   {
    "chave": "sintomas",
    "rotulo": "Outros sintomas",
    "tipo": "multi",
    "opcoes": [
     {
      "valor": "lacrimejamento",
      "rotulo": "Lacrimejamento"
     },
     {
      "valor": "esfrega",
      "rotulo": "Esfrega o olho"
     },
     {
      "valor": "opaco",
      "rotulo": "Olho opaco"
     },
     {
      "valor": "incomodo_luz",
      "rotulo": "Incômodo com luz"
     },
     {
      "valor": "esbarra",
      "rotulo": "Esbarra nas coisas"
     }
    ]
   },
   {
    "chave": "colirio",
    "rotulo": "Colírio prescrito aplicado",
    "tipo": "sim_nao"
   }
  ]
 }
]$sintomas$::jsonb) n
where c.tipo = n->>'tipo';

-- ============================================================
-- 3. Lembretes ligados a uma condição
-- ============================================================
alter table public.reminders add column if not exists condicao_id uuid references public.condicoes_saude (id) on delete set null;
create index if not exists reminders_condicao on public.reminders (condicao_id) where condicao_id is not null;

create or replace function public.reminders_conferir_condicao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.condicao_id is not null
     and not exists (select 1 from public.condicoes_saude c where c.id = new.condicao_id and c.pet_id = new.pet_id) then
    raise exception 'A condição precisa ser do mesmo pet.';
  end if;
  return new;
end;
$$;
create trigger reminders_conferir_condicao before insert or update of condicao_id, pet_id on public.reminders
  for each row execute function public.reminders_conferir_condicao();

-- ============================================================
-- 4. Exportação LGPD: o exportador atual continua valendo e ganha as alergias
-- ============================================================
alter function public.exportar_meus_dados() rename to exportar_meus_dados_sem_alergias;
revoke all on function public.exportar_meus_dados_sem_alergias() from public, anon, authenticated;

create function public.exportar_meus_dados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tutor uuid := auth.uid();
begin
  if v_tutor is null then raise exception 'Entre na sua conta.'; end if;
  return public.exportar_meus_dados_sem_alergias() || jsonb_build_object(
    'alergias_pet', (
      select coalesce(jsonb_agg(to_jsonb(a) order by a.criado_em, a.id), '[]'::jsonb)
      from public.alergias_pet a join public.pets p on p.id = a.pet_id
      where p.tutor_id = v_tutor
    )
  );
end;
$$;
revoke all on function public.exportar_meus_dados() from public, anon;
grant execute on function public.exportar_meus_dados() to authenticated;
