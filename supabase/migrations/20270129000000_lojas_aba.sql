-- Aba "Lojas" do app do tutor: só estabelecimentos cadastrados no PetLive
-- (clínicas, petshops, banho e tosa, creches, hotéis, passeadores) que foram
-- aprovados, têm endereço no mapa e ao menos um serviço ativo com preço.
-- Lugares importados (OpenStreetMap, Overture, Google) nunca entram aqui.

-- Menor preço de um serviço, olhando o preço próprio e as regras de cada
-- modelo (diária do hotel, plano da creche, passeio de 30 min). Null = sem preço.
create or replace function public.servico_preco_minimo(p_service uuid)
returns int language sql stable security definer set search_path = public as $$
  select nullif(least(
    coalesce(sv.price_cents, 2147483647),
    coalesce((select min(l.night_cents) from lodging_rates l where l.service_id = sv.id), 2147483647),
    coalesce((select min(d.price_cents) from daycare_plans d where d.service_id = sv.id), 2147483647),
    coalesce((select w.price_30_cents from walk_rules w where w.service_id = sv.id), 2147483647)
  ), 2147483647)
  from services sv where sv.id = p_service;
$$;

-- Lojas por perto para a aba Lojas, da mais perto para a mais longe.
-- p_kind filtra pelo tipo da loja (null = todos).
create or replace function public.lojas_aba(p_lat double precision, p_lng double precision,
  p_raio_km double precision default 5, p_kind text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_raio double precision := least(greatest(coalesce(p_raio_km, 5), 1), 50);
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Localização inválida.' using errcode = '22023';
  end if;
  if p_kind is not null and p_kind not in ('petshop', 'clinica', 'banho_tosa', 'creche', 'hotel', 'passeador', 'outro') then
    raise exception 'Tipo de loja inválido.' using errcode = '22023';
  end if;

  return coalesce((
    select jsonb_agg(x.j order by x.d, x.nome) from (
      select s.name as nome, c.d,
        jsonb_build_object(
          'id', s.id, 'name', s.name, 'kind', s.kind, 'place_id', s.place_id,
          'address', s.address, 'neighborhood', s.neighborhood, 'city', s.city,
          'lat', s.lat, 'lng', s.lng, 'phone', s.phone, 'photo_url', s.photo_url,
          'aberta', public.loja_aberta_agora(s.id), 'emergencia_24h', s.emergencia_24h,
          'rating_avg', s.rating_avg, 'rating_count', s.rating_count,
          'distancia_km', round(c.d::numeric, 1),
          'a_partir_cents', p.minimo, 'qtd_servicos', p.qtd, 'servicos', p.nomes) as j
      from stores s
      cross join lateral (select public.perdido_distancia_km(p_lat, p_lng, s.lat, s.lng) as d) c
      cross join lateral (
        select min(t.preco) as minimo, count(*)::int as qtd,
               (array_agg(t.name order by t.preco, t.name))[1:3] as nomes
        from (select sv.name, public.servico_preco_minimo(sv.id) as preco
              from services sv where sv.store_id = s.id and sv.active) t
        where t.preco is not null) p
      where s.status = 'aprovada' and s.oferece <> 'produtos'
        and s.lat is not null and s.lng is not null
        and (p_kind is null or s.kind = p_kind)
        -- Caixa antes da distância exata: corta a tabela barato.
        and s.lat between p_lat - v_raio / 111.0 and p_lat + v_raio / 111.0
        and s.lng between p_lng - v_raio / (111.0 * greatest(cos(radians(p_lat)), 0.05))
                      and p_lng + v_raio / (111.0 * greatest(cos(radians(p_lat)), 0.05))
        and c.d <= v_raio
        and p.qtd > 0
      order by c.d
      limit 100) x), '[]'::jsonb);
end;
$$;

revoke all on function public.servico_preco_minimo(uuid) from public, anon, authenticated;
revoke all on function public.lojas_aba(double precision, double precision, double precision, text) from public, anon;
grant execute on function public.lojas_aba(double precision, double precision, double precision, text) to authenticated;

notify pgrst, 'reload schema';
