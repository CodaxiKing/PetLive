import type { PermissaoGuarda } from '../guarda/permissoes';

export type LimitesPlano = {
  ativos: boolean; petsLimite: number | null;
  /** Pets que esta conta não pode alterar: pelo plano ou porque a guarda é só para ver. */
  petsSomenteLeitura: string[];
  petsAtivos?: number; podeCadastrarPet?: boolean;
  /** Pets de outra pessoa que dividem com esta conta, e o que ela pode fazer. */
  permissoes?: Record<string, PermissaoGuarda>;
};
export function conferirLimites(valor: unknown): LimitesPlano {
  if (!valor || typeof valor !== 'object') throw new Error('Resposta de limites inválida.');
  const d = valor as Record<string, unknown>;
  if (typeof d.limites_ativos !== 'boolean' ||
    (d.pets_limite !== null && (!Number.isInteger(d.pets_limite) || Number(d.pets_limite) < 1)) ||
    !Array.isArray(d.pets_somente_leitura) || d.pets_somente_leitura.some(id => typeof id !== 'string' || !id)) throw new Error('Resposta de limites inválida.');
  if (!d.limites_ativos && (d.pets_limite !== null || d.pets_somente_leitura.length)) throw new Error('Limites inconsistentes.');
  // Os dois campos são opcionais somente para compatibilidade com o servidor anterior.
  const cadastro = 'pets_ativos' in d || 'pode_cadastrar_pet' in d;
  if (cadastro && (!Number.isSafeInteger(d.pets_ativos) || Number(d.pets_ativos) < 0 || typeof d.pode_cadastrar_pet !== 'boolean' ||
    d.pode_cadastrar_pet !== (!d.limites_ativos || d.pets_limite === null || Number(d.pets_ativos) < Number(d.pets_limite)))) throw new Error('Quota de cadastro inconsistente.');
  return { ativos: d.limites_ativos, petsLimite: d.pets_limite as number | null, petsSomenteLeitura: d.pets_somente_leitura,
    ...(cadastro ? { petsAtivos: d.pets_ativos as number, podeCadastrarPet: d.pode_cadastrar_pet as boolean } : {}) };
}

/** Junta o que a guarda compartilhada permite: pet "só ver" entra em somente leitura. */
export function comPermissoes(limites: LimitesPlano, vinculos: { pet_id: string; permissao: PermissaoGuarda }[]): LimitesPlano {
  if (vinculos.length === 0) return limites;
  const soVer = vinculos.filter((v) => v.permissao === 'ver').map((v) => v.pet_id);
  return {
    ...limites,
    petsSomenteLeitura: [...new Set([...limites.petsSomenteLeitura, ...soVer])],
    permissoes: Object.fromEntries(vinculos.map((v) => [v.pet_id, v.permissao])),
  };
}

/** Por que o pet está somente em leitura, para a tela explicar. */
export function motivoSomenteLeitura(limites: LimitesPlano | null | undefined, petId: string): string {
  return limites?.permissoes?.[petId] === 'ver'
    ? 'Sua permissão neste pet é só para ver. Peça ao titular para poder registrar.'
    : 'Este pet está somente em leitura no plano atual.';
}

export function limiteCadastroAtingido(limites: LimitesPlano | null | undefined): boolean {
  return limites?.ativos === true && limites.podeCadastrarPet === false;
}
