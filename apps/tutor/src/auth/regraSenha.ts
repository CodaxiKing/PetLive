export const MINIMO_SENHA = 8;

/** A mesma regra do servidor (supabase/config.toml, password_requirements). */
export const REGRA_SENHA = `Use ${MINIMO_SENHA} caracteres ou mais, com letra maiúscula, letra minúscula, número e símbolo.`;

/** Diz o que falta numa senha nova, ou null quando ela serve. */
export function faltaNaSenhaNova(senha: string): string | null {
  if (!senha) return 'Crie uma senha.';
  const faltas: string[] = [];
  if (senha.length < MINIMO_SENHA) {
    const n = MINIMO_SENHA - senha.length;
    faltas.push(`mais ${n} ${n === 1 ? 'caractere' : 'caracteres'}`);
  }
  if (!/[A-Z]/.test(senha)) faltas.push('uma letra maiúscula');
  if (!/[a-z]/.test(senha)) faltas.push('uma letra minúscula');
  if (!/[0-9]/.test(senha)) faltas.push('um número');
  // Os símbolos que o servidor aceita.
  if (!/[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/.test(senha)) faltas.push('um símbolo, como ! ou @');
  if (!faltas.length) return null;
  const fim = faltas.pop();
  return `Falta na senha: ${faltas.length ? `${faltas.join(', ')} e ` : ''}${fim}.`;
}
