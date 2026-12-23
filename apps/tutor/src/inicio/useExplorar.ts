import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLembretes } from '../lembretes/LembretesProvider';
import { usePets } from '../pets/PetsProvider';
import { useVacinas } from '../saude/VacinasProvider';
import { podeExplorar } from './explorar';
import { passosFeitos, primeirosPassos } from './primeirosPassos';

/** A pessoa já pode ver os convites além do essencial (lojas, eventos, adoção)? */
export function useExplorar(): boolean {
  const { user } = useAuth();
  const { petAtivo } = usePets();
  const { vacinas } = useVacinas();
  const { lembretes } = useLembretes();
  const [agora] = useState(() => Date.now());
  const passos = petAtivo ? primeirosPassos({ pet: petAtivo, vacinas: vacinas.length, lembretes }) : [];
  return podeExplorar(user?.created_at, passos.length > 0 && passosFeitos(passos) === passos.length, agora);
}
