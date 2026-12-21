-- PetLive: conserta a leitura de arquivos privados no Storage.
-- As políticas das fotos da comunidade e das avaliações consultavam posts e
-- reviews direto, mas o usuário logado não pode ler essas tabelas. Como o
-- Postgres confere a permissão de todas as políticas de storage.objects juntas,
-- a leitura falhava em TODOS os buckets ("permission denied for table posts"),
-- inclusive recibos e exames. A regra é a mesma; só a consulta passa para uma
-- função que pode ler as tabelas e devolve apenas sim ou não.

create or replace function public.comunidade_foto_publicada(p_nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from posts where foto_path = p_nome and status = 'publicado');
$$;
create or replace function public.avaliacao_foto_visivel(p_nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from reviews where photo_path = p_nome and not hidden);
$$;
revoke all on function public.comunidade_foto_publicada(text), public.avaliacao_foto_visivel(text) from public, anon;
grant execute on function public.comunidade_foto_publicada(text), public.avaliacao_foto_visivel(text) to authenticated;

drop policy if exists "comunidade: ler foto publicada" on storage.objects;
create policy "comunidade: ler foto publicada" on storage.objects for select to authenticated
  using (bucket_id = 'comunidade' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.comunidade_foto_publicada(name)
    or public.admin_papel() is not null));

drop policy if exists "avaliacoes: ler foto visível" on storage.objects;
create policy "avaliacoes: ler foto visível" on storage.objects for select to authenticated
  using (bucket_id = 'avaliacoes' and public.avaliacao_foto_visivel(name));
