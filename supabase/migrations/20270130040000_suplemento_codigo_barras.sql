-- Suplemento pelo código de barras (board "Leitura de código de barras").
-- O app lê o código da embalagem com a câmera e guarda no remédio. Ao ler um
-- código que a conta já usou (em qualquer pet visível pela RLS), o cadastro
-- já vem com nome, categoria e embalagem. Não há catálogo público: cada conta
-- só vê os próprios produtos.

alter table public.medications add column if not exists codigo_barras text
  check (codigo_barras is null or codigo_barras ~ '^[0-9A-Za-z.\-]{4,40}$');

create index if not exists medications_codigo_barras_idx on public.medications (codigo_barras) where codigo_barras is not null;
