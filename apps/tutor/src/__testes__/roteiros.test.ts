import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Os roteiros de uso (maestro/) procuram textos na tela. Quando um texto
 * muda e o roteiro não, ele quebra só no emulador, meia hora depois. Aqui o
 * erro aparece na hora.
 */
const raiz = join(__dirname, '../..');
const arquivos = (pasta: string): string[] =>
  readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    if (statSync(c).isDirectory()) return n === '__testes__' ? [] : arquivos(c);
    return /\.tsx?$/.test(n) ? [c] : [];
  });
const codigo = [...arquivos(join(raiz, 'app')), ...arquivos(join(raiz, 'src'))].map((c) => readFileSync(c, 'utf8')).join('\n');
const roteiros = readdirSync(join(raiz, 'maestro')).filter((n) => /^\d.*\.yaml$/.test(n));

function textos(yaml: string): string[] {
  return [...yaml.matchAll(/(?<![a-zA-Z])(?:tapOn|visible|notVisible|assertVisible|assertNotVisible|element|text): "((?:[^"\\]|\\.)*)"/gi)]
    .map((m) => m[1].replace(/\\\\/g, ''))
    // O que o próprio roteiro digitou não está no código.
    .filter((t) => !t.includes('E2E') && !/^\d/.test(t))
    .flatMap((t) => t.split('.*'))
    .map((t) => t.replace(/ · $/, '').trim())
    .filter((t) => t.length > 1);
}

describe('roteiros de uso', () => {
  it('estão todos na ordem de execução', () => {
    const ordem = readFileSync(join(raiz, 'maestro/config.yaml'), 'utf8');
    for (const r of roteiros) {
      const nome = /^name: (.+)$/m.exec(readFileSync(join(raiz, 'maestro', r), 'utf8'))?.[1].trim();
      expect(ordem).toContain(`- ${nome}`);
    }
  });

  it.each(roteiros)('%s só procura textos que existem no app', (r) => {
    const lista = textos(readFileSync(join(raiz, 'maestro', r), 'utf8'));
    expect(lista.length).toBeGreaterThan(3);
    expect(lista.filter((t) => !codigo.includes(t))).toEqual([]);
  });
});
