import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Testes dos cálculos e regras puras (BUSINESS.md 24: "teste automatizado
// dos cálculos"). Telas e fluxos ficam nos testes E2E do Maestro (maestro/).
export default defineConfig({
  // O tsconfig do app herda de expo/tsconfig.base, que o compilador do Vite
  // não resolve; os testes não precisam de nenhuma opção dele.
  oxc: { tsconfig: false },
  // O expo-file-system é nativo; nos testes ele vira um substituto simples.
  resolve: { alias: { 'expo-file-system': fileURLToPath(new URL('./src/__testes__/stubs/expoFileSystem.ts', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Datas no fuso do Brasil, como no aparelho do tutor.
    env: { TZ: 'America/Sao_Paulo' },
  },
});
