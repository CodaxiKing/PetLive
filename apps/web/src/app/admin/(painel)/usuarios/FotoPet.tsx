"use client";

import { useState } from "react";

export type PetResumo = { id: string; nome: string; especie: string; foto: string | null; em_memoria: boolean };

// O endereço da foto vem do cadastro do tutor: só abrimos imagens do nosso
// próprio armazenamento, para ninguém apontar o painel para outro site.
const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/`;

/** Foto do pet em bolinha; sem foto (ou se ela falhar), mostra a inicial. */
export function FotoPet({ pet, perdido }: { pet: PetResumo; perdido?: boolean }) {
  const [falhou, setFalhou] = useState(false);
  const foto = !falhou && pet.foto?.startsWith(BASE) ? pet.foto : null;
  const nome = `${pet.nome}${pet.em_memoria ? " (em memória)" : perdido ? " (perdido)" : ""}`;
  return (
    <span className="admin-pet-foto" data-especie={pet.especie} data-memoria={pet.em_memoria || undefined} data-perdido={perdido || undefined} title={nome}>
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt={nome} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />
      ) : (
        <><span aria-hidden="true">{pet.nome.trim().charAt(0).toUpperCase() || "?"}</span><span className="sr-only">{nome}</span></>
      )}
    </span>
  );
}

/** Até 5 fotos sobrepostas; se houver mais pets, uma bolinha "+N" aparece por trás. */
export function PilhaPets({ pets, total }: { pets: PetResumo[]; total: number }) {
  const resto = total - pets.length;
  return (
    <span className="admin-pets-pilha">
      {pets.map((p, i) => <span key={p.id} style={{ zIndex: pets.length - i }}><FotoPet pet={p} /></span>)}
      {resto > 0 ? <span style={{ zIndex: 0 }}><span className="admin-pet-foto admin-pet-mais"><span aria-hidden="true">+{resto}</span><span className="sr-only">e mais {resto}</span></span></span> : null}
    </span>
  );
}
