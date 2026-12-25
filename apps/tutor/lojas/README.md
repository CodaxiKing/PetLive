# Publicar o PetLive nas lojas (Fase 1)

Roteiro do item do board **"Publicar nas lojas de apps (EAS Build e EAS Update)"**
e os textos que as lojas pedem. O que depende de conta ou de dinheiro está marcado
com **[você]**.

Regras para a assinatura Premium: consultar a
[validação de cobrança](validacao-premium-cobranca.md), revisada em 24/10/2026.
Há programas regionais de pagamento alternativo no Brasil; o fluxo inicial
planejado continua pelas lojas. Produtos, preços e homologação seguem pendentes.

## 1. Antes do primeiro build de produção

| Passo | Onde | Quem |
| --- | --- | --- |
| Projeto Supabase de **produção** (migrations + seeds de conteúdo, sem `tutor-demo.sql`) | supabase.com | **[você]** cria; `npx supabase db push` aplica |
| Segredos das funções: `GOOGLE_PLACES_KEY` | `npx supabase secrets set` | **[você]** (chave do Google Cloud) |
| Provedor Google no Auth (cliente OAuth "Web") e URLs `petlive://**` na lista de redirecionamento | painel do Supabase › Auth | **[você]** |
| Variáveis do build no EAS (ambiente `production`) | `eas env:create` | **[você]**, valores abaixo |
| Conta Google Play Console (US$ 25, uma vez) | play.google.com/console | **[você]** |
| Conta Apple Developer (US$ 99/ano) | developer.apple.com | **[você]** |

Variáveis do EAS (`production`):

| Variável | Valor |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` | do projeto de produção |
| `EXPO_PUBLIC_LUGARES_FONTE` | `google` só junto com as chaves abaixo; senão deixe sem (OpenStreetMap) |
| `GOOGLE_MAPS_ANDROID_KEY` / `GOOGLE_MAPS_IOS_KEY` | Maps SDK, restritas a `app.petlive.tutor` (segredo) |
| `EXPO_PUBLIC_SENTRY_DSN` | DSN do projeto no Sentry |

## 2. Build, envio e atualizações

```bash
cd apps/tutor
eas build --platform ios --profile production     # .ipa para a App Store
eas build --platform android --profile production # .aab para o Google Play
eas submit --platform ios --latest                # envia o .ipa para o App Store Connect
eas submit --platform android --latest            # envia o .aab para o Google Play Console
```

- **Assinatura:** os builds de produção são assinados com o certificado de distribuição do Apple Developer (iOS) e com a chave de upload do Google Play Console (Android), configurados e gerenciados pelo EAS na primeira build (automaticamente ou com `eas credentials`). As credenciais ficam guardadas nos servidores do EAS; **nada de certificado, chave privada ou provisioning profile é commitado no repositório** (`.p12`, `.p8`, `.mobileprovision`, `.jks`, `.pem` já estão no `.gitignore`).
- **Variáveis de ambiente do build** (ambiente `production`): crie com `eas env:create` usando os valores da tabela da seção 1 (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, etc.). Chaves secretas (ex.: `GOOGLE_MAPS_ANDROID_KEY`, `GOOGLE_MAPS_IOS_KEY`) vão como segredos do EAS, lidas pelo `app.config.js` no build — nunca no repositório.
- O primeiro envio ao Play é manual (faixa **Teste interno**); depois o `eas submit` assume. Comece pela faixa de **teste fechado** do Play (exigência para contas novas: 12 testadores por 14 dias).

## 3. EAS Update: atualizações OTA e rollback

**Configuração:** `expo-updates` está instalado e `runtimeVersion` usa a política `fingerprint`. O Expo calcula a compatibilidade a partir das dependências e configurações nativas durante builds e updates. Isso evita tratar builds diferentes como compatíveis apenas porque ambos têm a versão `0.1.0`. O canal de produção está configurado no perfil EAS; confira seu vínculo com o branch antes de publicar. O app busca atualizações na inicialização (`src/lib/atualizacao.ts`). Mudanças nativas exigem um novo binário compatível.

**Transição de runtime:** os APKs antigos com runtime `0.1.0` não recebem updates destinados ao novo fingerprint. Gere e instale um novo build antes de testar OTA nessa política. Não force o runtime antigo para enviar código que depende dos módulos novos. Build e update precisam das mesmas variáveis de ambiente que afetam a configuração nativa, inclusive as chaves do Maps. Confira o fingerprint de cada plataforma; um hash Android não comprova compatibilidade com iOS.

Publicar uma correção OTA (entregue apenas a builds com `runtimeVersion` compatível):

```bash
cd apps/tutor
eas update --branch production -m "Correção: lembretes de vacina"
```

**Rollback da atualização OTA:**

O EAS permite republicar uma atualização anterior ou emitir uma diretiva para
voltar ao bundle incluído no binário. Confira grupo, plataforma, branch vinculado
ao canal e runtime antes de confirmar a operação no Dashboard ou na CLI.
O comando abaixo abre a seleção interativa na versão atual da CLI:

```bash
eas update:rollback
```

Para selecionar explicitamente uma versão anterior, o fluxo de republicação é
`eas update:republish`; consulte `--help` para selecionar grupo e destino.
Os clientes aplicam a recuperação ao receber e carregar a atualização compatível;
a operação no servidor não reinicia imediatamente todos os aparelhos.

**Tratamento no app (24/10/2026):** `src/lib/atualizacao.ts` reconhece também
`isRollBackToEmbedded`, que vem com `isAvailable=false`. Só recarrega depois que
o download confirma uma versão nova ou a diretiva de rollback. Chamadas
simultâneas compartilham a mesma operação. Erros de verificação, download ou
reload liberam uma tentativa futura e preservam o app atual.

**Validação:** testes cobrem atualização normal, rollback, download sem mudança,
concorrência e falhas com nova tentativa. A entrega não executa rollback de
nenhum canal. Validar a recuperação efetiva em aparelho de teste antes de
considerar a operação homologada. A task de publicação permanece em andamento.

Correção publicada no Android preview a partir de `a3e4656`: grupo OTA
`ab6f2262-a80c-4b38-8b06-61ddb49e3c25`, runtime
`1264fb8e8b1374172a594db4c6ebbf26fe172e0c`. Passaram 116 testes gerais;
os 9 testes de atualização, TypeScript e lint passaram também na cópia limpa.

Referências: [SDK 58 Updates](https://docs.expo.dev/versions/v58.0.0/sdk/updates/)
e [recuperação no EAS Update](https://docs.expo.dev/eas-update/rollbacks/).

## 3. Ficha da loja

**Nome:** PetLive: saúde do pet
**Subtítulo (App Store, 30):** Vacinas, remédios e SOS do pet
**Descrição curta (Play, 80):** Vacinas, remédios e lembretes do seu pet, clínicas 24 h e SOS sem internet.
**Categoria:** Estilo de vida (Play) · Estilo de vida (App Store)
**Palavras-chave (App Store, 100):** pet,cachorro,gato,vacina,veterinário,remédio,lembrete,clínica 24h,carteira de vacinação,saúde

**Descrição completa:**

> A carteira de saúde do seu pet, no celular.
>
> O PetLive guarda vacinas, vermífugos, remédios, peso e consultas do seu cão ou gato e
> avisa na hora certa. Na notificação da dose, toque em "Dei" e pronto.
>
> • Carteira de vacinação com a próxima dose sugerida e aviso de vacina vencendo
> • Remédios com horários, dias de tratamento e confirmação da dose
> • Lembretes de banho, antipulgas, vermífugo, consulta e aniversário
> • Peso com gráfico e histórico de consultas
> • Mapa de clínicas, petshops, banho e tosa e lugares pet friendly perto de você
> • SOS: a clínica 24 h mais perto, primeiros socorros e o que intoxica o pet, mesmo sem internet
> • Calculadoras de idade, ração e água
> • Carteirinha do pet para mostrar ou enviar ao veterinário
>
> Seus dados são seus: exporte ou apague a conta quando quiser, direto no app.
>
> O PetLive não substitui o atendimento veterinário. Em emergência, procure uma clínica.

**Capturas (1080 × 2400, nesta ordem):** Início · Tela do pet (vacinas) · Lembretes ·
Medicamentos · Mapa · SOS · Carteirinha · Pet friendly.

## 4. Segurança dos dados (Play) e Privacidade do app (Apple)

Respostas conforme o que o app faz em 25/12/2026. Precisam bater com
`https://petlive.app/privacidade`: se a coleta mudar, atualize os dois.

**Perguntas gerais (Play)**

- Coleta ou compartilha dados: **sim**. Criptografados em trânsito: **sim**.
- Criação de conta: **nome de usuário e senha** e **OAuth** (Google).
- Link para excluir a conta: `https://petlive.app/excluir-conta`.
- Excluir parte dos dados sem excluir a conta: **sim**, mesmo link.

**Tipos de dados.** Todos são **coletados**, **não compartilhados** e **não efêmeros**.
Prestadores de serviço e envios que a pessoa pede (loja, link, comunidade) não contam
como compartilhamento no Play.

| Tipo no formulário | Obrigatório | Finalidade |
| --- | --- | --- |
| Nome; Endereço de e-mail; IDs de usuário | Sim | Funcionalidade, gerenciamento da conta |
| Endereço (entrega); Número de telefone | Não | Funcionalidade |
| Outras informações pessoais (contato de emergência, CPF no Pix) | Não | Funcionalidade |
| Histórico de compras (Premium e pedidos) | Não | Funcionalidade |
| Local aproximado; Local exato | Não | Funcionalidade |
| Outras mensagens no app (chat com a loja) | Não | Funcionalidade |
| Fotos | Não | Funcionalidade |
| Arquivos e documentos (exames e recibos) | Não | Funcionalidade |
| Interações com o app | Sim | Análise |
| Outro conteúdo gerado pelo usuário (dados do pet, posts, comentários) | Não | Funcionalidade |
| Registros de falhas; Diagnóstico (só com `EXPO_PUBLIC_SENTRY_DSN` no build) | Sim | Análise |
| IDs do dispositivo ou outros (token de notificação) | Não | Funcionalidade |

Não marcar: saúde e condicionamento (os dados são do pet, não de pessoas), dados do
cartão (ficam no Google Play), contatos, SMS, áudio, agenda, navegação e publicidade.

- **Apple:** nenhum dado é usado para rastreamento (sem ATT). Todos os tipos acima são
  "vinculados a você", menos falhas e diagnóstico.

## 5. Classificação e permissões

- **Classificação indicativa (IARC):** há interação entre usuários e conteúdo publicado
  (comunidade e chat com lojas, com denúncia), compra digital (Premium) e
  compartilhamento de localização. Sem violência, sexo, drogas ou apostas.
- **Público-alvo:** 18 anos ou mais.
- **Permissões e por quê:**
  - Localização em uso: clínicas e lugares por perto e a clínica 24 h do SOS.
  - Localização em segundo plano: gravar o trajeto do passeio com a tela apagada, só
    depois que a pessoa liga a opção e inicia o passeio. O Play pede declaração e vídeo.
  - Notificações: lembretes de vacina, remédio e rotina.
  - Câmera e fotos: fotos do pet e documentos de saúde escolhidos pela pessoa.
- **Consultas de pacotes (Android):** Google Maps e Waze, para a folha "Traçar rota com"
  (justificativa no formulário de permissões do Play, se pedirem).

## 6. Revisão — pontos que costumam reprovar

- Conta de teste para o revisor (Apple pede): crie uma conta com um pet e lembretes e
  informe e-mail e senha em "Informações para revisão".
- O conteúdo de emergência precisa da **revisão veterinária** antes do lançamento
  (itens do board de SOS e Qualidade).
- "Entrar com Apple" já está no app (diretriz 4.8, exigida por causa do login
  do Google): falta só ligar o provedor no Supabase e a capacidade no Apple
  Developer (supabase/README.md › Entrar com Apple).
