-- Minha Saúde: condições de saúde do pet e registros por condição.
--
-- A condição é a diagnosticada pelo veterinário; o tutor só a escolhe no
-- catálogo. Cada tipo tem os próprios campos (glicemia para diabetes,
-- duração da crise para epilepsia), descritos em `catalogo_condicoes`.
-- O registro guarda os valores em `dados` (jsonb) e um gatilho confere cada
-- valor contra o catálogo: nada fora do previsto entra.
--
-- O app organiza o acompanhamento. Não há diagnóstico, alerta clínico nem
-- sugestão de tratamento em nenhuma parte deste esquema.

create table if not exists public.catalogo_condicoes (
  tipo text primary key check (tipo ~ '^[a-z][a-z0-9_]{0,39}$'),
  ordem smallint not null,
  nome text not null check (char_length(nome) between 1 and 60),
  descricao text not null check (char_length(descricao) between 1 and 160),
  -- Cada registro é um episódio (crise), e não uma medida do dia.
  episodio boolean not null default false,
  registro jsonb not null,
  campos jsonb not null check (jsonb_typeof(campos) = 'array' and jsonb_array_length(campos) between 1 and 12),
  atualizado_em timestamptz not null default now()
);

alter table public.catalogo_condicoes enable row level security;
revoke all on public.catalogo_condicoes from public, anon, authenticated;
grant select on public.catalogo_condicoes to authenticated;
drop policy if exists "catalogo_condicoes: leitura para quem está logado" on public.catalogo_condicoes;
create policy "catalogo_condicoes: leitura para quem está logado" on public.catalogo_condicoes
  for select to authenticated using (true);

-- catalogo:inicio (a mesma lista de apps/tutor/src/saude/condicoesCatalogo.ts; um teste compara as duas)
insert into public.catalogo_condicoes (tipo, ordem, nome, descricao, episodio, registro, campos)
select c->>'tipo', ord, c->>'nome', c->>'descricao', (c->>'episodio')::boolean, c->'registro', c->'campos'
from jsonb_array_elements($catalogo$[
  {"tipo":"alergias","nome":"Alergias","descricao":"Crises, possíveis desencadeadores, alimentos e sintomas.","episodio":true,"registro":{"singular":"crise","plural":"crises"},"campos":[{"chave":"intensidade","rotulo":"Intensidade da crise","tipo":"escala","maiorPior":true,"grafico":true},{"chave":"sintomas","rotulo":"Sintomas","tipo":"multi","opcoes":[{"valor":"coceira","rotulo":"Coceira"},{"valor":"vermelhidao","rotulo":"Vermelhidão"},{"valor":"inchaco","rotulo":"Inchaço"},{"valor":"espirros","rotulo":"Espirros"},{"valor":"vomito","rotulo":"Vômito"},{"valor":"diarreia","rotulo":"Diarreia"},{"valor":"lambedura","rotulo":"Lambedura"}]},{"chave":"regioes","rotulo":"Regiões afetadas","tipo":"multi","opcoes":[{"valor":"orelhas","rotulo":"Orelhas"},{"valor":"face","rotulo":"Face"},{"valor":"pescoco","rotulo":"Pescoço"},{"valor":"axilas","rotulo":"Axilas"},{"valor":"patas","rotulo":"Patas"},{"valor":"barriga","rotulo":"Barriga"},{"valor":"virilha","rotulo":"Virilha"},{"valor":"dorso","rotulo":"Dorso"},{"valor":"cauda","rotulo":"Cauda"}]},{"chave":"desencadeador","rotulo":"Possível desencadeador","ajuda":"O que mudou antes da crise: lugar, produto, planta, picada.","tipo":"texto","limite":120},{"chave":"alimento","rotulo":"Alimento consumido","tipo":"texto","limite":120}]},
  {"tipo":"dermatite_atopica","nome":"Dermatite atópica","descricao":"Coceira, lesões, fotos e tratamentos.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"coceira","rotulo":"Coceira","ajuda":"0 é sem coceira; 10 é coçar sem parar.","tipo":"escala","maiorPior":true,"grafico":true},{"chave":"regioes","rotulo":"Regiões afetadas","tipo":"multi","opcoes":[{"valor":"orelhas","rotulo":"Orelhas"},{"valor":"face","rotulo":"Face"},{"valor":"pescoco","rotulo":"Pescoço"},{"valor":"axilas","rotulo":"Axilas"},{"valor":"patas","rotulo":"Patas"},{"valor":"barriga","rotulo":"Barriga"},{"valor":"virilha","rotulo":"Virilha"},{"valor":"dorso","rotulo":"Dorso"},{"valor":"cauda","rotulo":"Cauda"}]},{"chave":"vermelhidao","rotulo":"Vermelhidão","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"queda_pelos","rotulo":"Queda de pelos","tipo":"opcao","opcoes":[{"valor":"nao","rotulo":"Não"},{"valor":"pouca","rotulo":"Pouca"},{"valor":"muita","rotulo":"Muita","atencao":true}]},{"chave":"alimentacao","rotulo":"Alimentação consumida","tipo":"texto","limite":120},{"chave":"banho","rotulo":"Produto usado no banho","tipo":"texto","limite":120},{"chave":"alergenos","rotulo":"Exposição a possíveis alérgenos","ajuda":"Grama, poeira, pulgas, produto de limpeza.","tipo":"texto","limite":120}]},
  {"tipo":"diabetes","nome":"Diabetes","descricao":"Glicemia, alimentação e insulina prescrita.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"glicemia","rotulo":"Glicemia","tipo":"numero","unidade":"mg/dL","min":10,"max":900,"decimais":0,"grafico":true},{"chave":"momento","rotulo":"Momento da medição","tipo":"opcao","opcoes":[{"valor":"jejum","rotulo":"Em jejum"},{"valor":"antes_refeicao","rotulo":"Antes de comer"},{"valor":"depois_refeicao","rotulo":"Depois de comer"},{"valor":"antes_insulina","rotulo":"Antes da insulina"},{"valor":"outro","rotulo":"Outro"}]},{"chave":"insulina","rotulo":"Insulina aplicada","ajuda":"A dose prescrita pelo veterinário.","tipo":"numero","unidade":"UI","min":0,"max":100,"decimais":1},{"chave":"alimentacao","rotulo":"Alimentação","tipo":"opcao","opcoes":[{"valor":"tudo","rotulo":"Comeu tudo"},{"valor":"parte","rotulo":"Comeu parte","atencao":true},{"valor":"nao_comeu","rotulo":"Não comeu","atencao":true}]},{"chave":"agua","rotulo":"Água","tipo":"opcao","opcoes":[{"valor":"menos","rotulo":"Menos","atencao":true},{"valor":"normal","rotulo":"Normal"},{"valor":"mais","rotulo":"Mais","atencao":true}]}]},
  {"tipo":"obesidade","nome":"Obesidade","descricao":"Evolução de peso, alimentação e atividades físicas.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"peso","rotulo":"Peso","tipo":"numero","unidade":"kg","min":0.1,"max":200,"decimais":1,"grafico":true},{"chave":"atividade","rotulo":"Atividade física","tipo":"numero","unidade":"min","min":0,"max":600,"decimais":0,"grafico":true},{"chave":"alimentacao","rotulo":"Alimentação do dia","tipo":"texto","limite":160},{"chave":"petiscos","rotulo":"Petiscos fora do plano","tipo":"sim_nao","simAtencao":true}]},
  {"tipo":"doenca_renal","nome":"Doença renal","descricao":"Consumo de água, exames e alimentação.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"agua","rotulo":"Água consumida","tipo":"numero","unidade":"ml","min":0,"max":10000,"decimais":0,"grafico":true},{"chave":"apetite","rotulo":"Apetite","tipo":"opcao","opcoes":[{"valor":"normal","rotulo":"Normal"},{"valor":"reduzido","rotulo":"Reduzido","atencao":true},{"valor":"nao_comeu","rotulo":"Não comeu","atencao":true}]},{"chave":"vomito","rotulo":"Vômito","tipo":"sim_nao","simAtencao":true},{"chave":"alimentacao","rotulo":"Alimentação","tipo":"texto","limite":120},{"chave":"exame","rotulo":"Exame feito","ajuda":"Nome do exame e resultado informado pelo veterinário.","tipo":"texto","limite":160}]},
  {"tipo":"epilepsia","nome":"Epilepsia","descricao":"Diário de crises, duração, frequência e medicamentos.","episodio":true,"registro":{"singular":"crise","plural":"crises"},"campos":[{"chave":"duracao","rotulo":"Duração da crise","tipo":"numero","unidade":"min","min":0,"max":180,"decimais":1,"grafico":true},{"chave":"tipo_crise","rotulo":"Como foi","tipo":"opcao","opcoes":[{"valor":"corpo_todo","rotulo":"Corpo todo"},{"valor":"parte","rotulo":"Parte do corpo"},{"valor":"ausencia","rotulo":"Ficou ausente"},{"valor":"nao_sei","rotulo":"Não sei dizer"}]},{"chave":"recuperacao","rotulo":"Tempo até voltar ao normal","tipo":"numero","unidade":"min","min":0,"max":1440,"decimais":0},{"chave":"medicacao_em_dia","rotulo":"Medicação estava em dia","tipo":"sim_nao"},{"chave":"gatilho","rotulo":"O que aconteceu antes","ajuda":"Barulho, estresse, calor, dose atrasada.","tipo":"texto","limite":120}]},
  {"tipo":"artrite_artrose","nome":"Artrite e artrose","descricao":"Mobilidade, dor e atividades.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"mobilidade","rotulo":"Mobilidade","ajuda":"0 é quase sem se mover; 10 é andar normalmente.","tipo":"escala","maiorPior":false,"grafico":true},{"chave":"dor","rotulo":"Sinais de dor","tipo":"escala","maiorPior":true,"grafico":true},{"chave":"rigidez","rotulo":"Rigidez ao levantar","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"atividade","rotulo":"Atividade do dia","tipo":"texto","limite":120}]},
  {"tipo":"cardiaca","nome":"Problemas cardíacos","descricao":"Frequência respiratória, sintomas e exames.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"frequencia_respiratoria","rotulo":"Respirações por minuto","ajuda":"Conte com o pet dormindo ou em repouso.","tipo":"numero","unidade":"rpm","min":4,"max":200,"decimais":0,"grafico":true},{"chave":"tosse","rotulo":"Tosse","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"cansaco","rotulo":"Cansaço","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"desmaio","rotulo":"Desmaio","tipo":"sim_nao","simAtencao":true},{"chave":"exame","rotulo":"Exame feito","tipo":"texto","limite":160}]},
  {"tipo":"gastrointestinal","nome":"Problemas gastrointestinais","descricao":"Vômitos, fezes e alimentação.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"vomitos","rotulo":"Vômitos no dia","tipo":"numero","unidade":"vezes","min":0,"max":30,"decimais":0,"grafico":true},{"chave":"fezes","rotulo":"Fezes","tipo":"opcao","opcoes":[{"valor":"normal","rotulo":"Normal"},{"valor":"mole","rotulo":"Mole","atencao":true},{"valor":"diarreia","rotulo":"Diarreia","atencao":true},{"valor":"ressecada","rotulo":"Ressecada","atencao":true},{"valor":"nao_fez","rotulo":"Não fez","atencao":true}]},{"chave":"sangue","rotulo":"Sangue nas fezes ou no vômito","tipo":"sim_nao","simAtencao":true},{"chave":"apetite","rotulo":"Apetite","tipo":"opcao","opcoes":[{"valor":"normal","rotulo":"Normal"},{"valor":"reduzido","rotulo":"Reduzido","atencao":true},{"valor":"nao_comeu","rotulo":"Não comeu","atencao":true}]},{"chave":"alimentacao","rotulo":"Alimentação","tipo":"texto","limite":120}]},
  {"tipo":"otite","nome":"Otite","descricao":"Sintomas, higienização prescrita e tratamentos.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"orelha","rotulo":"Orelha","tipo":"opcao","opcoes":[{"valor":"direita","rotulo":"Direita"},{"valor":"esquerda","rotulo":"Esquerda"},{"valor":"duas","rotulo":"As duas"}]},{"chave":"coceira","rotulo":"Coceira ou balançar a cabeça","tipo":"escala","maiorPior":true,"grafico":true},{"chave":"secrecao","rotulo":"Secreção","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"odor","rotulo":"Odor forte","tipo":"sim_nao","simAtencao":true},{"chave":"limpeza","rotulo":"Limpeza prescrita feita","tipo":"sim_nao"}]},
  {"tipo":"ansiedade_separacao","nome":"Ansiedade de separação","descricao":"Registro comportamental e acompanhamento profissional.","episodio":true,"registro":{"singular":"episódio","plural":"episódios"},"campos":[{"chave":"intensidade","rotulo":"Intensidade","tipo":"escala","maiorPior":true,"grafico":true},{"chave":"comportamentos","rotulo":"O que aconteceu","tipo":"multi","opcoes":[{"valor":"latidos","rotulo":"Latidos ou choro"},{"valor":"destruicao","rotulo":"Destruição"},{"valor":"xixi","rotulo":"Xixi ou cocô fora do lugar"},{"valor":"salivacao","rotulo":"Salivação"},{"valor":"fuga","rotulo":"Tentativa de fuga"},{"valor":"nao_comeu","rotulo":"Não comeu"}]},{"chave":"tempo_sozinho","rotulo":"Tempo sozinho","tipo":"numero","unidade":"h","min":0,"max":48,"decimais":1},{"chave":"orientacao","rotulo":"Orientação do profissional seguida","tipo":"texto","limite":160}]},
  {"tipo":"displasia","nome":"Displasia","descricao":"Evolução da mobilidade e acompanhamento fisioterapêutico.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"mobilidade","rotulo":"Mobilidade","ajuda":"0 é quase sem se mover; 10 é andar normalmente.","tipo":"escala","maiorPior":false,"grafico":true},{"chave":"dor","rotulo":"Sinais de dor","tipo":"escala","maiorPior":true,"grafico":true},{"chave":"fisioterapia","rotulo":"Fisioterapia feita","tipo":"sim_nao"},{"chave":"atividade","rotulo":"Atividade do dia","tipo":"texto","limite":120}]},
  {"tipo":"urinaria","nome":"Doenças urinárias","descricao":"Frequência urinária, hidratação e sintomas.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"frequencia","rotulo":"Vezes que urinou","tipo":"numero","unidade":"vezes","min":0,"max":60,"decimais":0,"grafico":true},{"chave":"esforco","rotulo":"Esforço ou dor para urinar","tipo":"sim_nao","simAtencao":true},{"chave":"sangue","rotulo":"Sangue na urina","tipo":"sim_nao","simAtencao":true},{"chave":"fora_do_lugar","rotulo":"Urinou fora do lugar","tipo":"sim_nao","simAtencao":true},{"chave":"agua","rotulo":"Água","tipo":"opcao","opcoes":[{"valor":"menos","rotulo":"Menos","atencao":true},{"valor":"normal","rotulo":"Normal"},{"valor":"mais","rotulo":"Mais","atencao":true}]}]},
  {"tipo":"ocular","nome":"Doenças oculares","descricao":"Acompanhamento fotográfico e tratamentos.","episodio":false,"registro":{"singular":"registro","plural":"registros"},"campos":[{"chave":"olho","rotulo":"Olho","tipo":"opcao","opcoes":[{"valor":"direito","rotulo":"Direito"},{"valor":"esquerdo","rotulo":"Esquerdo"},{"valor":"dois","rotulo":"Os dois"}]},{"chave":"vermelhidao","rotulo":"Vermelhidão","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"secrecao","rotulo":"Secreção","tipo":"opcao","opcoes":[{"valor":"nenhuma","rotulo":"Nenhuma"},{"valor":"leve","rotulo":"Leve"},{"valor":"moderada","rotulo":"Moderada","atencao":true},{"valor":"intensa","rotulo":"Intensa","atencao":true}]},{"chave":"olho_fechado","rotulo":"Mantém o olho fechado","tipo":"sim_nao","simAtencao":true},{"chave":"colirio","rotulo":"Colírio prescrito aplicado","tipo":"sim_nao"}]}
]$catalogo$::jsonb) with ordinality as t(c, ord)
on conflict (tipo) do update
  set ordem = excluded.ordem, nome = excluded.nome, descricao = excluded.descricao,
      episodio = excluded.episodio, registro = excluded.registro, campos = excluded.campos, atualizado_em = now();
-- catalogo:fim

create table public.condicoes_saude (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  tipo text not null references public.catalogo_condicoes (tipo),
  diagnosticada_em date,
  veterinario text check (char_length(veterinario) between 1 and 80),
  observacao text check (char_length(observacao) between 1 and 500),
  ativa boolean not null default true,
  encerrada_em date,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- Um dia de folga cobre o fuso de quem cadastra perto da meia-noite.
  constraint condicoes_saude_sem_futuro check (diagnosticada_em is null or diagnosticada_em <= (criado_em at time zone 'UTC')::date + 1)
);
-- A mesma condição não fica aberta duas vezes para o pet.
create unique index condicoes_saude_uma_ativa on public.condicoes_saude (pet_id, tipo) where ativa;
create index condicoes_saude_pet on public.condicoes_saude (pet_id, criado_em desc);

create or replace function public.condicoes_saude_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.atualizado_em := now();
    new.ativa := true;
    new.encerrada_em := null;
  else
    -- A condição não muda de pet nem de tipo: os registros seguem os campos do tipo.
    new.pet_id := old.pet_id;
    new.tipo := old.tipo;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    new.atualizado_em := now();
    if new.ativa and not old.ativa then
      new.encerrada_em := null;
    elsif not new.ativa and old.ativa then
      new.encerrada_em := current_date;
    else
      new.encerrada_em := old.encerrada_em;
    end if;
  end if;
  return new;
end;
$$;
create trigger condicoes_saude_conferir before insert or update on public.condicoes_saude
  for each row execute function public.condicoes_saude_conferir();

alter table public.condicoes_saude enable row level security;
revoke all on public.condicoes_saude from public, anon, authenticated;
grant select, insert, update, delete on public.condicoes_saude to authenticated;

create policy "condicoes_saude: quem cuida do pet lê" on public.condicoes_saude
  for select to authenticated using (public.is_pet_owner(pet_id));
create policy "condicoes_saude: quem cuida do pet cadastra" on public.condicoes_saude
  for insert to authenticated with check (public.is_pet_owner(pet_id));
create policy "condicoes_saude: quem cuida do pet altera" on public.condicoes_saude
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "condicoes_saude: quem cuida do pet apaga" on public.condicoes_saude
  for delete to authenticated using (public.is_pet_owner(pet_id));

create table public.condicao_registros (
  id uuid primary key default gen_random_uuid(),
  condicao_id uuid not null references public.condicoes_saude (id) on delete cascade,
  -- Copiado da condição pelo gatilho: é por ele que a RLS e o limite de plano decidem.
  pet_id uuid not null references public.pets (id) on delete cascade,
  registrado_em timestamptz not null default now(),
  dados jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object'),
  observacao text check (char_length(observacao) between 1 and 500),
  foto_path text,
  criado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint condicao_registros_sem_futuro check (registrado_em <= criado_em + interval '1 day'),
  constraint condicao_registros_nao_vazio check (dados <> '{}'::jsonb or observacao is not null or foto_path is not null)
);
create index condicao_registros_condicao on public.condicao_registros (condicao_id, registrado_em desc);
create index condicao_registros_pet on public.condicao_registros (pet_id, registrado_em desc);

/** Confere um valor de `dados` contra a definição do campo no catálogo. */
create or replace function public.condicao_valor_valido(p_campo jsonb, p_valor jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_num numeric;
begin
  case p_campo->>'tipo'
    when 'escala' then
      if jsonb_typeof(p_valor) <> 'number' then return false; end if;
      v_num := (p_valor #>> '{}')::numeric;
      return v_num = trunc(v_num) and v_num between 0 and 10;
    when 'numero' then
      if jsonb_typeof(p_valor) <> 'number' then return false; end if;
      v_num := (p_valor #>> '{}')::numeric;
      return v_num between (p_campo->>'min')::numeric and (p_campo->>'max')::numeric
        and v_num = round(v_num, (p_campo->>'decimais')::int);
    when 'opcao' then
      return jsonb_typeof(p_valor) = 'string'
        and exists (select 1 from jsonb_array_elements(p_campo->'opcoes') o where o->>'valor' = p_valor #>> '{}');
    when 'multi' then
      return jsonb_typeof(p_valor) = 'array'
        and jsonb_array_length(p_valor) between 1 and jsonb_array_length(p_campo->'opcoes')
        and not exists (
          select 1 from jsonb_array_elements(p_valor) v
          where jsonb_typeof(v) <> 'string'
             or not exists (select 1 from jsonb_array_elements(p_campo->'opcoes') o where o->>'valor' = v #>> '{}'))
        and (select count(distinct v #>> '{}') from jsonb_array_elements(p_valor) v) = jsonb_array_length(p_valor);
    when 'sim_nao' then
      return jsonb_typeof(p_valor) = 'boolean';
    when 'texto' then
      return jsonb_typeof(p_valor) = 'string'
        and char_length(btrim(p_valor #>> '{}')) > 0
        and char_length(p_valor #>> '{}') <= (p_campo->>'limite')::int;
    else
      return false;
  end case;
end;
$$;

create or replace function public.condicao_registros_conferir()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_condicao public.condicoes_saude;
  v_campos jsonb;
  v_chave text;
  v_valor jsonb;
  v_campo jsonb;
begin
  if tg_op = 'UPDATE' then
    new.condicao_id := old.condicao_id;
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
    new.atualizado_em := now();
    -- A leitura no storage segue esta coluna: ela não pode apontar para o arquivo de outra pessoa.
    if new.foto_path is distinct from old.foto_path and new.foto_path is not null
       and (auth.uid() is null or new.foto_path not like auth.uid()::text || '/%') then
      raise exception 'A foto precisa estar na sua pasta.';
    end if;
  else
    new.criado_em := now();
    new.atualizado_em := now();
  end if;

  select * into v_condicao from public.condicoes_saude where id = new.condicao_id;
  if not found then
    raise exception 'Condição não encontrada.';
  end if;
  new.pet_id := v_condicao.pet_id;

  select campos into v_campos from public.catalogo_condicoes where tipo = v_condicao.tipo;
  for v_chave, v_valor in select * from jsonb_each(new.dados) loop
    select c into v_campo from jsonb_array_elements(v_campos) c where c->>'chave' = v_chave;
    if v_campo is null then
      raise exception 'O item "%" não faz parte desta condição.', v_chave;
    end if;
    if not public.condicao_valor_valido(v_campo, v_valor) then
      raise exception 'Valor inválido em "%".', coalesce(v_campo->>'rotulo', v_chave);
    end if;
  end loop;
  return new;
end;
$$;
create trigger condicao_registros_conferir before insert or update on public.condicao_registros
  for each row execute function public.condicao_registros_conferir();

alter table public.condicao_registros enable row level security;
revoke all on public.condicao_registros from public, anon, authenticated;
grant select, insert, update, delete on public.condicao_registros to authenticated;

create policy "condicao_registros: quem cuida do pet lê" on public.condicao_registros
  for select to authenticated using (public.is_pet_owner(pet_id));
-- No insert o pet_id já foi copiado da condição pelo gatilho (before), então a checagem vale para o pet real.
create policy "condicao_registros: quem cuida do pet registra" on public.condicao_registros
  for insert to authenticated
  with check (
    public.is_pet_owner(pet_id)
    and (foto_path is null or foto_path like auth.uid()::text || '/%')
  );
create policy "condicao_registros: quem cuida do pet corrige" on public.condicao_registros
  for update to authenticated using (public.is_pet_owner(pet_id)) with check (public.is_pet_owner(pet_id));
create policy "condicao_registros: quem cuida do pet apaga" on public.condicao_registros
  for delete to authenticated using (public.is_pet_owner(pet_id));

drop policy if exists "storage: fotos de condições de saúde para quem cuida" on storage.objects;
create policy "storage: fotos de condições de saúde para quem cuida" on storage.objects
  for select to authenticated
  using (bucket_id = 'anexos' and exists (
    select 1 from public.condicao_registros r where r.foto_path = name and public.is_pet_owner(r.pet_id)));

-- Tratamentos ligados: um remédio ou suplemento pode apontar para a condição que ele trata.
alter table public.medications
  add column if not exists condicao_id uuid references public.condicoes_saude (id) on delete set null;
create index if not exists medications_condicao on public.medications (condicao_id) where condicao_id is not null;

create or replace function public.medications_conferir_condicao()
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
drop trigger if exists medications_conferir_condicao on public.medications;
create trigger medications_conferir_condicao before insert or update of condicao_id, pet_id on public.medications
  for each row execute function public.medications_conferir_condicao();

-- Pet em somente leitura pelo plano: mesmas regras dos outros registros de saúde.
drop trigger if exists zz_plano_limite_registro on public.condicoes_saude;
create trigger zz_plano_limite_registro before insert or update or delete on public.condicoes_saude
  for each row execute function public.plano_limitar_registro_pet();
drop trigger if exists zz_plano_limite_registro on public.condicao_registros;
create trigger zz_plano_limite_registro before insert or update or delete on public.condicao_registros
  for each row execute function public.plano_limitar_registro_pet();
