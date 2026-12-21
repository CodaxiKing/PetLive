-- Mapa no modo Google: lugares próprios do PetLive por perto.
-- Com a fonte Google, a lista do mapa vem do Places; sem isto sumiriam as
-- lojas aprovadas, as indicações de tutores e quem pagou destaque. Aqui só
-- entram esses lugares (nada importado do OSM/Overture, que o Google já
-- cobre), com os mesmos filtros de lugares_por_perto. Dados próprios podem
-- aparecer sobre o mapa do Google; o contrário é que os termos proíbem.
begin;

create or replace function public.lugares_proprios_por_perto(
  p_lat double precision, p_lng double precision, p_categoria text default null,
  p_busca text default null, p_raio_km double precision default 10,
  p_aberto_24h boolean default null, p_grupo text default 'servicos'
) returns table(
  id uuid,nome text,categoria text,endereco text,telefone text,horario text,website text,
  lat double precision,lng double precision,aberto_24h boolean,aceita_caes boolean,
  aceita_gatos boolean,area_caes boolean,fonte text,distancia_km double precision
) language sql stable security definer set search_path=public as $$
  select * from (select p.id,p.nome,p.categoria,p.endereco,p.telefone,p.horario,p.website,
    p.lat,p.lng,p.aberto_24h,p.aceita_caes,p.aceita_gatos,p.area_caes,p.fonte,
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

notify pgrst,'reload schema';
commit;
