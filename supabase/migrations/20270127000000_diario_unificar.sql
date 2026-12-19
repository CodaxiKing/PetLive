-- Unifica o diário de saúde.
--
-- Duas versões do diário foram feitas em paralelo, com a mesma tabela
-- diario_saude e colunas diferentes. A da branch de Premium
-- (20270123000000_diario_saude) chegou primeiro ao banco; a da main
-- (20270128000000_diario_saude e seguintes) é a que fica, porque o relatório
-- do veterinário, a pré-consulta, as condições de saúde, os alertas e o
-- lembrete dependem dela.
--
-- Esta migração tira a versão da branch para a da main entrar. Ela se recusa
-- a rodar se já houver registros: os valores das duas versões não se
-- correspondem (ex.: humor 'alegre' x 'feliz') e precisam de revisão antes.
begin;

-- Antes das tabelas: a regra das fotos e as funções dependem delas.
do $$
begin
  if to_regclass('public.diario_sintomas') is not null then
    if exists (select 1 from public.diario_sintomas) then
      raise exception 'diario_sintomas tem registros: revise a migração dos dados antes de unificar o diário.';
    end if;
  end if;
end $$;

drop function if exists public.diario_salvar(uuid, date, jsonb, text, jsonb);
drop function if exists public.diario_alertas(uuid);
drop function if exists public.diario_sequencia(uuid, text, text[]);
drop policy if exists "storage: fotos do diário para quem cuida" on storage.objects;

do $$
begin
  -- A versão da branch tem a coluna anotacao; a da main, observacao.
  if to_regclass('public.diario_saude') is not null
     and exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'diario_saude' and column_name = 'anotacao') then
    if exists (select 1 from public.diario_saude) then
      raise exception 'diario_saude tem registros: revise a migração dos dados antes de unificar o diário.';
    end if;
    drop table public.diario_sintomas;
    drop table public.diario_saude;
  end if;
end $$;


-- A exportação LGPD da branch embrulhava a anterior; volta a original, que
-- a main redefine em seguida já com o diário dela.
do $$
begin
  if to_regprocedure('public.exportar_meus_dados_sem_diario()') is not null then
    drop function public.exportar_meus_dados();
    alter function public.exportar_meus_dados_sem_diario() rename to exportar_meus_dados;
    revoke all on function public.exportar_meus_dados() from public, anon;
    grant execute on function public.exportar_meus_dados() to authenticated;
  end if;
end $$;

commit;
