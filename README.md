<div align="center">
  <img src="apps/web/public/logo-petlive.png" width="128" alt="Logo do PetLive">
  <h1>PetLive</h1>
  <p><b>A carteira de saúde do seu pet, com lembretes, emergência e mapa.</b><br>
  Também conecta tutores a clínicas, petshops e prestadores de serviço pet.</p>
  <p>
  <a href="https://github.com/CodaxiKing/PetLive/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/CodaxiKing/PetLive/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-14506f?style=flat-square&logo=expo&logoColor=white">
  <img alt="React Native 0.88" src="https://img.shields.io/badge/React%20Native-0.88-14506f?style=flat-square&logo=react&logoColor=white">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-14506f?style=flat-square&logo=nextdotjs&logoColor=white">
  <img alt="Supabase Postgres + RLS" src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-14506f?style=flat-square&logo=supabase&logoColor=white">
  <img alt="TypeScript pnpm workspaces" src="https://img.shields.io/badge/TypeScript-pnpm%20workspaces-14506f?style=flat-square&logo=typescript&logoColor=white">
  </p>
  <p>
  <a href="#-recursos">Recursos</a> ·
  <a href="#-produtos">Produtos</a> ·
  <a href="#-como-começar">Como começar</a> ·
  <a href="#-documentação">Documentação</a> ·
  <a href="#-roadmap">Roadmap</a>
  </p>
</div>

---

## 📱 Conheça o app

<table>
  <tr>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/Inicio.png" width="190" alt="Tela Início"><br><b>Início</b><br><sub>O dia do pet em um lugar</sub></td>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/Pet.png" width="190" alt="Tela Pet"><br><b>Pet</b><br><sub>Vacinas e saúde</sub></td>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/Lembretes.png" width="190" alt="Tela Lembretes"><br><b>Lembretes</b><br><sub>Nada passa da hora</sub></td>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/Mapa.png" width="190" alt="Tela Mapa"><br><b>Mapa</b><br><sub>Lugares pet por perto</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/SOS.png" width="190" alt="Tela SOS"><br><b>SOS</b><br><sub>Ajuda na emergência</sub></td>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/Carteirinha.png" width="190" alt="Tela Carteirinha"><br><b>Carteirinha</b><br><sub>Para levar e compartilhar</sub></td>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/PasseioGps.png" width="190" alt="Tela Passeios"><br><b>Passeios</b><br><sub>Trajeto com GPS</sub></td>
    <td align="center" width="25%"><img src="prototipo/imagens/tutor-v2/Despesas.png" width="190" alt="Tela Despesas"><br><b>Despesas</b><br><sub>Quanto custa cuidar</sub></td>
  </tr>
</table>

<p align="center"><sub>Telas do <a href="https://claude.ai/artifact/UFhxFUGwCYokbjPKCXDqKK">protótipo navegável</a>. O app pode ter pequenas diferenças. <a href="prototipo/imagens/README.md">Ver todas as telas</a>.</sub></p>

## 🐾 Sobre

- **Para o tutor:** a saúde, a rotina e os gastos do pet em um só lugar, com lembretes, emergência e um mapa de clínicas, petshops, creches e hotelzinhos por perto.
- **Para o lojista:** cadastro da loja e acompanhamento da aprovação. A vitrine, a agenda e as solicitações fazem parte do marketplace.
- **Lançamento:** Rio de Janeiro, para cães e gatos.

> [!IMPORTANT]
> **Em desenvolvimento.** O app do tutor, o site, o painel admin e o backend têm código neste repositório; o painel do lojista funciona no site e ainda precisa ser validado com lojas. O escopo e os fluxos completos estão em [BUSINESS.md](BUSINESS.md).

## ✨ Recursos

O que já existe no app do tutor:

| Área | Recursos |
| --- | --- |
| 💉 **Saúde** | Vacinas, remédios, consultas, peso, documentos com validade, microchip, carteirinha e relatório veterinário em PDF |
| 📈 **Acompanhamento** | Minha Saúde (condições crônicas e alergias), diário de saúde com alertas, mapa corporal com comparação de fotos, suplementos com estoque |
| 🥣 **Alimentação** | Alimentos, refeições, restrições, previsão de estoque e troca gradual de ração |
| ⏰ **Rotina** | Cuidados de hoje, lembretes, histórico, passeios com GPS, widget e atalhos |
| 💰 **Despesas** | Categorias, despesas recorrentes, comparação de períodos e exportação |
| 🚨 **Emergência** | SOS, primeiros socorros, intoxicação, ficha de emergência por link e QR da coleira |
| 📍 **Mapa e comunidade** | Lugares por perto, pet friendly, eventos, adoção e ONGs, comunidade, pet perdido e "Achei um pet" |
| 👨‍👩‍👧 **Família** | Guarda compartilhada e cuidador temporário |
| 📸 **Momentos** | Linha do tempo, álbum, selos, cartão do pet, pet sênior e modo memorial |
| 🛍️ **Lojas** | Ficha da loja, agendamento, pedidos, conversa, avaliação e pagamento por Pix |
| 👤 **Conta** | Premium pelas lojas de apps, avisos, privacidade e exportação de dados (LGPD) |

<sub>Alguns recursos dependem de serviços externos configurados, como RevenueCat, notificações push e Google.</sub>

## 🧩 Produtos

| Produto | Onde | Tecnologia | Situação |
| --- | --- | --- | --- |
| App do tutor | [apps/tutor](apps/tutor/README.md) | React Native com Expo | 🟢 Em desenvolvimento |
| Site, páginas públicas (QR, ficha, cuidador, convite) e `/status` | [apps/web](apps/web/README.md) | Next.js | 🟢 Em desenvolvimento |
| Painel admin (`/admin`) | [apps/web](apps/web/README.md) | Next.js, com 2FA | 🟢 Em desenvolvimento |
| Painel do lojista (`/lojista`) | [apps/web](apps/web/README.md) | Next.js | 🟡 Cadastro, catálogo, solicitações, agenda e configurações; falta [validar com lojas](docs/validar-painel-lojista.md) |
| App do lojista (celular) | [apps/lojista](apps/lojista/README.md) | PWA ou nativo, a decidir | ⚪ Ainda sem código |
| Backend | [supabase](supabase/README.md) | Supabase | 🟢 Em desenvolvimento |

## 🛠️ Stack

| Camada | Tecnologia |
| --- | --- |
| **App** | React Native 0.88, Expo SDK 58, TypeScript, Expo Router |
| **Site e painéis** | Next.js 16, React 19, Tailwind CSS 4 |
| **Mapa e lugares** | MapLibre com dados abertos (OpenStreetMap e Overture Maps) por padrão; Google Maps e Places API opcionais |
| **Backend** | Supabase (Auth, Postgres com RLS, Storage, Edge Functions e cron) |
| **Pagamentos** | RevenueCat para o Premium; Pix para pedidos |
| **Notificações** | expo-notifications |
| **Build** | EAS Build e EAS Update no app; Docker no Coolify para o site |
| **Erros** | Sentry |
| **Monorepo** | pnpm workspaces |

## 🚀 Como começar

> [!NOTE]
> **Pré-requisitos:** Node.js 22, pnpm 11.5.2 e Docker (para o Supabase local). Para o app, também um emulador ou aparelho com um build de desenvolvimento do PetLive (`expo-dev-client`), porque ele usa módulos nativos.

1. Instale as dependências, sempre na raiz:

   ```bash
   pnpm install
   ```

2. Suba o Supabase local, que aplica as migrações e mostra a URL e a chave `anon`:

   ```bash
   npx supabase start
   ```

3. Configure as variáveis de ambiente. **Nunca commite esses arquivos.**

   | Arquivo | O que preencher |
   | --- | --- |
   | `apps/tutor/.env` | Copie de [apps/tutor/.env.example](apps/tutor/.env.example). Obrigatórias: `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` |
   | `apps/web/.env.local` | `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`. As opcionais estão no [README do site](apps/web/README.md#variáveis-de-ambiente) |
   | `supabase/.env` | Só para rodar as funções localmente. Copie de [supabase/.env.example](supabase/.env.example) |

4. Rode o que precisar:

   ```bash
   pnpm tutor              # app do tutor (Metro)
   pnpm --filter web dev   # site e painéis em http://localhost:3000
   ```

> [!TIP]
> No emulador Android, rode `adb reverse tcp:54321 tcp:54321` para o app alcançar o Supabase local.

<details>
<summary><b>Comandos úteis</b></summary>

| Comando | O que faz |
| --- | --- |
| `pnpm tutor:android` / `pnpm tutor:ios` | Abre o app do tutor no Android ou no iOS |
| `pnpm tutor:typecheck` | Confere os tipos do app |
| `pnpm --filter petlive-tutor lint` | ESLint do app |
| `pnpm --filter petlive-tutor test` | Testes unitários do app (Vitest) |
| `pnpm --filter web lint` | ESLint do site |
| `pnpm --filter web build` | Build de produção do site |
| `pnpm testes:banco` | Testes das regras do banco, em memória e em paralelo |
| `pnpm backup` | Backup do banco local |
| `pnpm monitor` | Confere a saúde do Supabase e regras de segurança |
| `pnpm guard:chaves-google` | Procura chaves do Google commitadas |

</details>

<details>
<summary><b>Estrutura do repositório</b></summary>

```text
PetLive/
  apps/
    tutor/        App do tutor (Expo)
    web/          Site, páginas públicas, painel admin e painel do lojista (Next.js)
    lojista/      App do lojista no celular (ainda sem código)
  supabase/       Migrações, seeds, Edge Functions e testes do banco
  scripts/        Backup, monitoramento, importação de lugares e checagem de chaves
  docs/           Backlog, registros de deploy e guias do mapa
  marketing/      Anúncio e projeto do vídeo
  prototipo/      Código-fonte das telas do protótipo
  BUSINESS.md     Escopo do negócio
  Table.md        Tabelas do banco
```

</details>

O [CI](.github/workflows/ci.yml) roda em todo pull request e em todo push na `main`: tipos, lint e testes do app; lint, testes, tipos e build do site; testes do backend e aplicação das migrações.

## 📚 Documentação

| Documento | Para quê |
| --- | --- |
| [BUSINESS.md](BUSINESS.md) | Escopo, regras, papéis, mapa de telas e rotas, fluxos, estados, dados, notificações, backend e ordem de construção |
| [Protótipo](https://claude.ai/artifact/UFhxFUGwCYokbjPKCXDqKK) | 181 telas e páginas navegáveis: app do tutor, app e painel do lojista, painel admin, site |
| [Plano de criação](https://claude.ai/code/artifact/871f3a23-4e21-4456-861f-b630c089235f) | Arquitetura, modelo de dados, roadmap e backlog |
| [Board de tarefas](https://github.com/users/CodaxiKing/projects/5) | Tasks com tag, módulo e prioridade |

<details>
<summary><b>Mais documentos</b></summary>

| Documento | Para quê |
| --- | --- |
| [Table.md](Table.md) | Tabelas do banco e quem usa cada uma (levantamento anterior às migrações mais recentes) |
| [docs/dados-abertos.md](docs/dados-abertos.md) | Fontes abertas dos lugares do mapa e como atualizar |
| [docs/google-maps-platform.md](docs/google-maps-platform.md) | Uso opcional do Google no mapa |
| [docs/antes-de-publicar.md](docs/antes-de-publicar.md) | O que fazer, em ordem, antes de publicar |
| [docs/validar-painel-lojista.md](docs/validar-painel-lojista.md) | Como testar o painel com 2 ou 3 lojas |
| [docs/deploy/](docs/deploy/README.md) | Registros das publicações, por assunto |
| [apps/tutor/lojas/](apps/tutor/lojas/README.md) | Roteiro de publicação na App Store e no Google Play |
| [prototipo/](prototipo/README.md) | Código-fonte das telas do protótipo, como referência de layout |
| [docs/backlog/](docs/backlog) | Tasks em arquivo, e o script que cria os itens no GitHub Project |

</details>

<details>
<summary><b>Tags e prioridades das tarefas</b></summary>

Cada tarefa do board tem uma tag no título e um valor no campo **Priority**.

| Tag | Cobre |
| --- | --- |
| `[APP-CLIENTE]` | App do tutor |
| `[APP-LOJISTA]` | App do lojista no celular |
| `[WEB]` | Site, página pública do QR e painel do lojista no computador |
| `[BACKEND]` | Supabase, regras de acesso, funções, pagamentos e integrações |

| Prioridade | Significado |
| --- | --- |
| P0 | Máxima: caminho crítico do MVP |
| P1 | Resto do MVP |
| P2 | Premium, marketplace etapa 1, app e painel do lojista |
| P3 | Marketplace etapas 2 e 3 |

</details>

## 🧭 Roadmap

As fases organizam o escopo e as prioridades. Partes das fases 2 a 5 já têm código, mas ter código não significa estar liberado ao público.

| Fase | Entrega |
| --- | --- |
| 🩺 **1** | MVP: conta, pets, saúde, lembretes, remédios, rotina, lugares pet por perto, SOS com primeiros socorros sem internet e calculadoras |
| ⭐ **2** | Premium, cartão de vacina por foto, adoção, cuidador temporário, guarda compartilhada, linha do tempo, passeios com GPS, despesas, widget, eventos, QR da coleira, site e painel admin |
| 🛒 **3** | Marketplace: lojas, pedidos, serviços, entrega, pagamentos e painéis do lojista |
| 💬 **4** | Rede social: comunidade e perfil público do pet |
| 🔎 **5** | Pet perdido com alerta por perto e plano e seguro pet com parceiros |

O detalhe de cada fase está em [BUSINESS.md](BUSINESS.md#9-roadmap).

## ⚠️ Aviso

O PetLive organiza informações de saúde e não substitui o atendimento veterinário.

## 📄 Licença

Todos os direitos reservados. Veja [LICENSE](LICENSE).

<p align="center"><sub>Feito com carinho para cães, gatos e quem cuida deles. 🐶🐱</sub></p>
