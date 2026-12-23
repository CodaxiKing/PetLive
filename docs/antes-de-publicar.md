# Antes de publicar esta versão

Faça na ordem. O banco vem primeiro: o app novo usa funções que só existem depois das migrações.

1. **Banco:** aplicar as migrações que faltam, em ordem, até `20270205010000_avisos_da_loja.sql`. A `20270205000000_consentimentos_acesso.sql` é indispensável: sem ela, a conta nova pode não chegar ao cadastro do pet, e as telas de termos e privacidade falham.
2. **Funções do Supabase:** publicar `clima` e `subscription-cancel` e definir o segredo `CLIMA_CONTATO`.
3. **Alerta de calor:** um veterinário confere os limites de temperatura.
4. **Avisos de erro (Sentry):** criar o projeto em sentry.io, copiar a DSN (Settings > Projects > Client Keys) e cadastrá-la no EAS como `EXPO_PUBLIC_SENTRY_DSN`, nos ambientes `preview` e `production`. Sem ela o app funciona e mostra a tela "Algo deu errado", mas ninguém fica sabendo do erro.
5. **Testes de uso:** em Actions, abrir "Testes de uso" e conferir se terminou verde. Eles rodam sozinhos quando o app ou o banco muda em `main`.
6. **Celular de verdade:** instalar e registrar um peso, um remédio e um dia do diário no modo avião. Ao voltar a internet, o aviso amarelo deve sumir.

Onde as pessoas desistem do cadastro: painel admin, em Relatórios. Os números começam a aparecer quando esta versão chega às pessoas.
