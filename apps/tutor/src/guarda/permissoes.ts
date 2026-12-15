/**
 * O que cada pessoa pode fazer na guarda compartilhada e quem é responsável
 * por cada cuidado. Arquivo sem Supabase nem React Native. Quem decide de
 * verdade é o banco (guarda_conferir_permissao); aqui ficam textos e telas.
 */

export type PermissaoGuarda = 'ver' | 'registrar' | 'administrar'

export const PERMISSOES: { valor: PermissaoGuarda; rotulo: string; descricao: string }[] = [
  { valor: 'ver', rotulo: 'Só ver', descricao: 'Vê tudo do pet, sem registrar nada.' },
  { valor: 'registrar', rotulo: 'Registrar', descricao: 'Também registra e marca cuidados como feitos. Só muda ou apaga o que registrou.' },
  { valor: 'administrar', rotulo: 'Administrar', descricao: 'Também muda a ficha do pet e o que os outros registraram.' },
]

export const PERMISSAO_INICIAL: PermissaoGuarda = 'registrar'

/** Servidor antigo não manda a permissão: vale o acesso que existia antes. */
export function dadosPermissao(p: PermissaoGuarda | undefined | null) {
  return PERMISSOES.find((x) => x.valor === p) ?? PERMISSOES[2]!
}

/** "Registrar" quando é igual em todos os pets; senão, pet por pet. */
export function resumoPermissoes(pets: { id: string; nome: string }[], permissoes: Record<string, PermissaoGuarda> | undefined): string {
  const de = (id: string) => dadosPermissao(permissoes?.[id]).rotulo
  if (pets.length === 0) return ''
  if (new Set(pets.map((p) => de(p.id))).size === 1) return de(pets[0]!.id)
  return pets.map((p) => `${p.nome}: ${de(p.id).toLowerCase()}`).join(' · ')
}

type Pessoa = { user_id: string; nome: string; voce: boolean; permissao?: PermissaoGuarda }
export type QuemCuida = { titular: Pessoa; pessoas: Pessoa[] }

/** Quem pode ficar com um cuidado: o titular e quem registra, com "Você" primeiro. */
export function pessoasQueCuidam(c: QuemCuida | null | undefined): { id: string; nome: string }[] {
  if (!c) return []
  return [c.titular, ...c.pessoas.filter((p) => p.permissao !== 'ver')]
    .sort((a, b) => Number(b.voce) - Number(a.voce))
    .map((p) => ({ id: p.user_id, nome: p.voce ? 'Você' : p.nome }))
}

/** Só faz sentido escolher quando há mais de uma pessoa e quem usa o app registra. */
export function podeDistribuir(c: QuemCuida | null | undefined): boolean {
  const pessoas = pessoasQueCuidam(c)
  return pessoas.length > 1 && pessoas[0]!.nome === 'Você'
}

/** "Com você", "Com Ana" ou null quando o cuidado não é de ninguém em especial. */
export function rotuloResponsavel(responsavelId: string | null | undefined, eu: string | undefined, c: QuemCuida | null | undefined): string | null {
  if (!responsavelId) return null
  if (responsavelId === eu) return 'Com você'
  const pessoa = c ? [c.titular, ...c.pessoas].find((p) => p.user_id === responsavelId) : undefined
  return `Com ${pessoa?.nome ?? 'outra pessoa'}`
}

/** A notificação local do lembrete só fica no aparelho de quem é responsável. */
export function avisaNesteAparelho(lembrete: { responsavel_id?: string | null }, eu: string | null | undefined): boolean {
  return !lembrete.responsavel_id || lembrete.responsavel_id === eu
}
