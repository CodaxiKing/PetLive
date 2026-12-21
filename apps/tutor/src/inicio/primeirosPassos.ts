import type { Href } from 'expo-router';

/**
 * Primeiros passos do Início: as três coisas que fazem o app começar a
 * trabalhar pelo pet (vacina registrada, rotina ligada e veterinário salvo).
 * Some quando tudo está feito ou quando o tutor dispensa.
 */
export type Passo = { chave: 'vacina' | 'rotina' | 'veterinario'; titulo: string; sub: string; feito: boolean; destino: Href };

type Dados = {
  pet: { id: string; veterinario?: string | null };
  /** Vacinas registradas do pet. */
  vacinas: number;
  /** Lembretes do app; conta a rotina do pet (ou sem pet). */
  lembretes: { pet_id: string | null; origem?: 'manual' | 'rotina' }[];
};

export function primeirosPassos({ pet, vacinas, lembretes }: Dados): Passo[] {
  return [
    {
      chave: 'vacina',
      titulo: 'Registrar a primeira vacina',
      sub: 'O app avisa quando a próxima dose chegar',
      feito: vacinas > 0,
      destino: { pathname: '/pet/[id]/vacina/nova', params: { id: pet.id } },
    },
    {
      chave: 'rotina',
      titulo: 'Ligar a rotina de cuidados',
      sub: 'Antipulgas, vermífugo, banho e dentes',
      feito: lembretes.some((l) => l.origem === 'rotina' && (l.pet_id === null || l.pet_id === pet.id)),
      destino: '/lembretes/rotina',
    },
    {
      chave: 'veterinario',
      titulo: 'Salvar o veterinário',
      sub: 'Fica na carteirinha e no SOS',
      feito: Boolean(pet.veterinario?.trim()),
      destino: { pathname: '/pet/[id]/carteirinha', params: { id: pet.id } },
    },
  ];
}

export const passosFeitos = (passos: Passo[]) => passos.filter((p) => p.feito).length;
