/**
 * Artigo antes do nome do pet, pelo sexo cadastrado: "da Nina", "o Thor".
 * Sem o sexo, fica no masculino, como nos avisos do servidor.
 */
type ComSexo = { sexo?: string | null } | null | undefined

export const artigo = (pet: ComSexo): 'a' | 'o' => (pet?.sexo === 'femea' ? 'a' : 'o')

/** "a Nina", "o Thor". */
export const oPet = (pet: { nome: string; sexo?: string | null }): string => `${artigo(pet)} ${pet.nome}`

/** "da Nina", "do Thor". */
export const doPet = (pet: { nome: string; sexo?: string | null }): string => `d${oPet(pet)}`
