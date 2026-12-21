-- Mapa no modo Google: lugar do PetLive ligado ao lugar dele no Google.
-- places.google_place_id guarda o place_id (os termos do Google permitem
-- guardar o place_id sem prazo). Quem grava é o servidor: places-nearby
-- liga automaticamente o lugar do Google ao lugar próprio do PetLive com o
-- mesmo nome a até 80 m. Com o vínculo:
-- - o app esconde o pin repetido do Google mesmo em outra categoria;
-- - destaques_lugares acende a coroa no pin do Google quando o destaque
--   foi pago no lugar do PetLive (e o contrário).
begin;

alter table public.places add column if not exists google_place_id text
  check (google_place_id is null or char_length(google_place_id) between 1 and 200);
create unique index if not exists places_google_place_id on public.places (google_place_id) where google_place_id is not null;
comment on column public.places.google_place_id is 'place_id do mesmo lugar no Google Places; gravado só pelo servidor (vincular_lugares_google).';

-- Mesma busca, agora devolvendo o vínculo com o Google.
drop function if exists public.lugares_proprios_por_perto(double precision,double precision,text,text,double precision,boolean,text);
create function public.lugares_proprios_por_perto(
  p_lat double precision, p_lng double precision, p_categoria text default null,
  p_busca text default null, p_raio_km double precision default 10,
  p_aberto_24h boolean default null, p_grupo text default 'servicos'
) returns table(
  id uuid,nome text,categoria text,endereco text,telefone text,horario text,website text,
  lat double precision,lng double precision,aberto_24h boolean,aceita_caes boolean,
  aceita_gatos boolean,area_caes boolean,fonte text,google_place_id text,distancia_km double precision
) language sql stable security definer set search_path=public as $$
  select * from (select p.id,p.nome,p.categoria,p.endereco,p.telefone,p.horario,p.website,
    p.lat,p.lng,p.aberto_24h,p.aceita_caes,p.aceita_gatos,p.area_caes,p.fonte,p.google_place_id,
    2*6371*asin(least(1.0,sqrt(
      power(sin(radians(p.lat-p_lat)/2),2)+cos(radians(p_lat))*cos(radians(p.lat))*power(sin(radians(p.lng-p_lng)/2),2)
    ))) as distancia_km
  from public.places p
  where auth.uid() is not null
    and p_raio_km>0 and p_lat between -90 and 90 and p_lng between -180 and 180
    and p.lat between p_lat-least(p_raio_km,100)/111.0 and p_lat+least(p_raio_km,100)/111.0
    and p.lng between p_lng-least(p_raio_km,100)/(111.0*greatest(cos(radians(p_lat)),0.05))
      and p_lng+least(p_raio_km,100)/(111.0*greatest(cos(radians(p_lat)),0.05))
    and ((p_categoria is not null and p.categoria=p_categoria)
      or (p_categoria is null and p_grupo='pet_friendly' and p.categoria in ('parque','praia','restaurante','hotel'))
      or (p_categoria is null and coalesce(p_grupo,'servicos')<>'pet_friendly' and p.categoria in ('clinica','petshop','banho_tosa','creche','hotelzinho')))
    and (p_aberto_24h is null or p.aberto_24h=p_aberto_24h)
    and (nullif(trim(p_busca),'') is null or p.nome ilike '%'||trim(p_busca)||'%')
    and (p.fonte='tutor'
      or exists(select 1 from public.stores s where s.place_id=p.id and s.status='aprovada')
      or exists(select 1 from public.lugares_destaques_pagos d where d.lugar_id=p.id::text and d.status='ativo'
        and d.pagamento_confirmado_em<=now() and d.inicio_em<=now() and d.fim_em>now()))
  ) candidatos where candidatos.distancia_km<=least(p_raio_km,100)
  order by distancia_km
  limit 100;
$$;
revoke all on function public.lugares_proprios_por_perto(double precision,double precision,text,text,double precision,boolean,text) from public,anon;
grant execute on function public.lugares_proprios_por_perto(double precision,double precision,text,text,double precision,boolean,text) to authenticated;

-- Vínculos achados pelo servidor: [{ "lugar_id": uuid, "google_place_id": text }].
-- Não troca um vínculo existente nem repete o mesmo place_id em dois lugares.
create or replace function public.vincular_lugares_google(p_pares jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_total integer := 0; v_linhas integer;
begin
  if p_pares is null or jsonb_typeof(p_pares)<>'array' or jsonb_array_length(p_pares)>100 then
    raise exception 'Lista de vínculos inválida.';
  end if;
  with pares as (
    select distinct on (google_place_id) lugar_id, google_place_id from (
      select (e->>'lugar_id')::uuid as lugar_id, nullif(btrim(e->>'google_place_id'),'') as google_place_id
      from jsonb_array_elements(p_pares) e
    ) x where google_place_id is not null and char_length(google_place_id)<=200
  )
  update public.places p set google_place_id = pares.google_place_id
  from pares
  where p.id = pares.lugar_id and p.google_place_id is null
    and not exists (select 1 from public.places o where o.google_place_id = pares.google_place_id);
  get diagnostics v_linhas = row_count;
  v_total := v_total + v_linhas;
  return v_total;
end;
$$;
revoke all on function public.vincular_lugares_google(jsonb) from public,anon,authenticated;
grant execute on function public.vincular_lugares_google(jsonb) to service_role;

-- Destaques: o id pedido pode ser o do PetLive ou o do Google ligado a ele.
create or replace function public.destaques_lugares(p_ids text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_ids is null or cardinality(p_ids)>200 or coalesce(array_ndims(p_ids),1)<>1
    or exists(select 1 from unnest(p_ids) i where i is null or char_length(i) not between 1 and 200) then
    raise exception 'Lista de lugares inválida.';
  end if;
  return jsonb_build_object('servidor_em',now(),'destaques',(
    select coalesce(jsonb_agg(jsonb_build_object('lugar_id',pedido,'fim_em',fim_em)),'[]'::jsonb) from (
      select pedidos.pedido, max(d.fim_em) as fim_em
      from (select distinct unnest(p_ids) as pedido) pedidos
      join public.lugares_destaques_pagos d on d.status='ativo' and d.pagamento_confirmado_em<=now()
        and d.inicio_em<=now() and d.fim_em>now()
        and (d.lugar_id = pedidos.pedido
          or d.lugar_id in (select p.id::text from public.places p where p.google_place_id = pedidos.pedido)
          or d.lugar_id in (select p.google_place_id from public.places p
            where p.google_place_id is not null and p.id::text = pedidos.pedido))
      group by pedidos.pedido
    ) ativos));
end;
$$;
revoke all on function public.destaques_lugares(text[]) from public,anon;
grant execute on function public.destaques_lugares(text[]) to authenticated;

notify pgrst,'reload schema';
commit;
