# Lugares de dados abertos

O mapa do PetLive funciona **sem Google e sem custo**: o mapa é MapLibre com os
desenhos do OpenFreeMap, e os lugares ficam na tabela `places`, importados de
fontes abertas por `scripts/importar-lugares.py`.

| Fonte | Licença | O que traz |
| --- | --- | --- |
| OpenStreetMap (Overpass) | ODbL | clínicas, petshops, banho e tosa, hotelzinhos, parques e áreas para cães, e o que tiver `dog=yes` |
| Overture Maps (places) | CDLA-Permissive-2.0 (com Foursquare, Apache-2.0) | clínicas, petshops, banho e tosa, creches, hotelzinhos, parques para cães |

Os créditos que as licenças pedem estão no mapa ("© OpenStreetMap"), na ficha do
lugar (fonte) e na página `https://petlive.app/creditos` (com o aviso da
Foursquare na íntegra), aberta em Perfil › Privacidade e dados.

## Atualizar os dados (a cada release do Overture, mais ou menos por mês)

```bash
pip install duckdb
python scripts/importar-lugares.py          # Rio de Janeiro; --bbox=sul,oeste,norte,leste para outra região
npx supabase db query --local -f supabase/seeds/places-rio.sql   # ou no banco de produção
```

O script lê só a região pedida direto do S3 público do Overture (sem baixar o
arquivo inteiro), descarta lugares com confiança abaixo de 0,5 ou com endereço
de outra cidade, classifica pelo tipo e pelo nome e junta os repetidos (mesma
categoria, até 100 m e nome parecido; o OpenStreetMap ganha e recebe telefone,
site e endereço que faltarem). O upsert é por `(fonte, fonte_id)`, então os
favoritos continuam apontando para o mesmo lugar.

### Brasil inteiro

```bash
python scripts/importar-lugares.py --brasil
```

Usa só o Overture (o OpenStreetMap do resto do país chega pela busca ao vivo) e
pula a região do Rio, que já tem o `places-rio.sql`. São cerca de 56 mil
lugares em 29 arquivos em `supabase/seeds/brasil/`, fora do git porque somam
13 MB e podem ser gerados de novo. Endereço com ponto a mais de 80 km do centro
da própria cidade é descartado. Para aplicar em produção, rode no PowerShell, na raiz do
repositório (não no SQL Editor), depois de `supabase login` e `supabase link`.
Sem Node, troque `npx` por `bun x`:

```powershell
Get-ChildItem supabase/seeds/brasil/*.sql | Sort-Object Name | ForEach-Object { Write-Host $_.Name; npx supabase db query --remote --yes -f $_.FullName; if ($LASTEXITCODE) { throw "Falhou em $($_.Name)" } }
```

Dá para rodar de novo sem duplicar.

## Busca ao vivo

Ao abrir o mapa, o app mostra o que há em `places` e chama a função
`discover-places`, que procura na região e salva o que achar. Ela tenta, nesta
ordem, até um responder:

1. **Geoapify**, se houver o segredo `GEOAPIFY_KEY`. Plano grátis: 3.000 créditos
   por dia, sem cartão; cada 20 lugares custam 1 crédito. Os dados são do
   OpenStreetMap e entram com o mesmo id.
2. **Overpass** de `OVERPASS_URL`, se definido.
3. Overpass públicos (`overpass.private.coffee` e `overpass-api.de`).

```powershell
npx supabase functions deploy discover-places integracoes-verificar --use-api
```

**Não configure `GEOAPIFY_KEY` com o plano grátis.** Ele obriga a mostrar
"Powered by Geoapify" perto do mapa para quem usa o app, e o PetLive decidiu
não mostrar esse crédito (ele aparece só em Admin › Integrações, o que não
atende à regra). Sem a chave, a função vai direto ao Overpass. Para ligar o
Geoapify: plano pago, ou o crédito de volta em `MapaLugares.tsx`.

## Fotos dos lugares

Nenhuma fonte aberta traz foto. Quem usa o app envia pela ficha do lugar
("Enviar foto do local"), a equipe aprova em Admin › Moderação e a foto passa a
aparecer na bolinha do mapa e na ficha; sem foto, fica o desenho da categoria.
Vale a aprovada mais recente. O original fica no bucket privado
`lugares-envios` e é apagado depois da decisão; o público `lugares` recebe só
versões reduzidas (1080 e 160 px), sem os metadados da câmera. Limite: 5 envios
por dia por conta e um por lugar na fila.

## Limites conhecidos

- **Pet friendly:** nenhuma fonte aberta marca restaurantes, hotéis e praias que
  aceitam pets no Rio (no OpenStreetMap ninguém usou `dog=yes` neles). Hoje só
  aparecem parques; o app avisa nos outros filtros. Quem marcar `dog=yes` no
  OpenStreetMap faz o lugar aparecer na próxima importação.
- Sem notas nem horário na maior parte dos lugares (o Overture não tem;
  o OpenStreetMap tem horário em poucos).
- O Foursquare OS Places mais novo está no Hugging Face com acesso controlado
  (precisa aceitar os termos com uma conta); o Overture já inclui parte dele.
- O Google continua disponível como fonte opcional (`EXPO_PUBLIC_LUGARES_FONTE=google`,
  ver `docs/google-maps-platform.md`).
