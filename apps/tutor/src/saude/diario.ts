import { supabase } from '../lib/supabase'
import { DIARIO_VAZIO, aplicarMudancas, dadosDoRegistro, normalizarDiario, validarDiario, type DadosDiario, type RegistroDiario } from './diarioRegras'
import { lerBytesArquivo } from '../lib/bytesArquivo'
import { ehErroDeRede } from '../lib/cacheOffline'
import { descartar, guardarNaFila, itensDoTipo, semRedeNoErro, type DadosFila } from '../offline/fila'
import { apagarFotoGuardada, fotoGuardada, guardarFoto } from '../offline/fotoPendente'

const COLUNAS =
  'id, pet_id, data, humor, apetite, energia, agua, sono, sono_horas, fezes, fezes_vezes, urina, coceira, mobilidade, sintomas, observacao, foto_path, temperatura, umidade, desencadeadores, criado_por, atualizado_por'

type Linha = Omit<RegistroDiario, 'sono_horas' | 'sintomas' | 'temperatura' | 'desencadeadores'> & {
  sono_horas: number | string | null
  sintomas: string[] | null
  temperatura?: number | string | null
  desencadeadores?: string[] | null
}

function lerLinha(l: Linha): RegistroDiario {
  // numeric chega como texto pelo PostgREST.
  return {
    ...l,
    sono_horas: l.sono_horas == null ? null : Number(l.sono_horas),
    sintomas: l.sintomas ?? [],
    temperatura: l.temperatura == null ? null : Number(l.temperatura),
    umidade: l.umidade ?? null,
    desencadeadores: l.desencadeadores ?? [],
  }
}

/** Erro que não adianta repetir: a fila marca o item em vez de insistir. */
const recusa = (mensagem: string) => Object.assign(new Error(mensagem), { code: '22000' })

const chaveDia = (petId: string, data: string) => `${petId}:${data}`

async function pendentesDoDiario(): Promise<DadosFila['diario'][]> {
  return (await itensDoTipo('diario').catch(() => [])).map((i) => i.dados)
}

/** O dia do servidor (ou vazio) com o que foi anotado sem internet por cima. */
function comPendente(servidor: RegistroDiario | null, p: DadosFila['diario']): RegistroDiario {
  const atual = servidor ? dadosDoRegistro(servidor) : DIARIO_VAZIO
  const uri = p.foto ? fotoGuardada(p.foto.uri) : null
  return {
    ...(servidor ?? { id: `pendente-${p.data}`, pet_id: p.petId, data: p.data }),
    ...aplicarMudancas(atual, p.base, p.dados),
    pendente: true,
    fotoPendente: uri ? { uri, mimeType: p.foto?.mimeType } : null,
  }
}

/** Registros do pet a partir de `desde` ('YYYY-MM-DD'), do mais novo para o mais antigo. */
export async function carregarDiario(petId: string, desde: string): Promise<RegistroDiario[]> {
  const pendentes = (await pendentesDoDiario()).filter((p) => p.petId === petId && p.data >= desde)
  const lista = await diasDoServidor(petId, desde).catch((e: unknown) => {
    if (pendentes.length && semRedeNoErro(e)) return []
    throw e
  })
  if (!pendentes.length) return lista
  const dias = new Map(lista.map((r) => [r.data, r]))
  for (const p of pendentes) dias.set(p.data, comPendente(dias.get(p.data) ?? null, p))
  return [...dias.values()].sort((a, b) => b.data.localeCompare(a.data))
}

async function diasDoServidor(petId: string, desde: string): Promise<RegistroDiario[]> {
  const { data, error } = await supabase
    .from('diario_saude')
    .select(COLUNAS).retry(false)
    .eq('pet_id', petId)
    .gte('data', desde)
    .order('data', { ascending: false })
  if (error) throw new Error(error.message)
  return ((data ?? []) as Linha[]).map(lerLinha)
}

/** O registro de um dia, ou null quando ainda não existe. */
export async function carregarDia(petId: string, data: string): Promise<RegistroDiario | null> {
  const pendente = (await pendentesDoDiario()).find((p) => p.petId === petId && p.data === data)
  const servidor = await diaDoServidor(petId, data).catch((e: unknown) => {
    // Sem internet dá para registrar do zero: ao enviar, só o que foi marcado entra no dia.
    if (semRedeNoErro(e)) return null
    throw e
  })
  return pendente ? comPendente(servidor, pendente) : servidor
}

async function diaDoServidor(petId: string, data: string): Promise<RegistroDiario | null> {
  const { data: linha, error } = await supabase
    .from('diario_saude')
    .select(COLUNAS).retry(false)
    .eq('pet_id', petId)
    .eq('data', data)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return linha ? lerLinha(linha as Linha) : null
}

/** Quais destes pets já têm registro no dia (estado "registrado hoje" do Início). */
export async function petsComRegistro(petIds: string[], data: string): Promise<Set<string>> {
  if (petIds.length === 0) return new Set()
  const pendentes = (await pendentesDoDiario()).filter((p) => p.data === data && petIds.includes(p.petId)).map((p) => p.petId)
  const { data: linhas, error } = await supabase.from('diario_saude').select('pet_id').retry(false).in('pet_id', petIds).eq('data', data)
  if (error && !(pendentes.length && ehErroDeRede(error.message))) throw new Error(error.message)
  return new Set([...((linhas ?? []) as { pet_id: string }[]).map((l) => l.pet_id), ...pendentes])
}

/**
 * Grava o dia no servidor: atualiza o registro existente ou cria um. Não usa
 * upsert porque outra pessoa da guarda pode ter criado o registro (e a foto
 * dela fica na pasta dela, o que a regra de inserção recusaria). `montar`
 * recebe o que já está no dia e devolve como ele deve ficar.
 */
async function gravarDia(petId: string, data: string, montar: (atual: DadosDiario) => DadosDiario): Promise<void> {
  const pronto = (atual: RegistroDiario | null) => {
    const limpo = normalizarDiario(montar(atual ? dadosDoRegistro(atual) : DIARIO_VAZIO))
    const problema = validarDiario(limpo)
    if (problema) throw recusa(problema)
    return limpo
  }
  const atualizar = async (dia: RegistroDiario) => {
    const { error } = await supabase.from('diario_saude').update(pronto(dia)).eq('id', dia.id)
    if (error) throw error
  }

  const existente = await diaDoServidor(petId, data)
  if (existente) return atualizar(existente)

  const { error } = await supabase.from('diario_saude').insert({ pet_id: petId, data, ...pronto(null) })
  if (!error) return
  // 23505: alguém da guarda registrou o mesmo dia neste meio-tempo.
  if (error.code === '23505') {
    const criado = await diaDoServidor(petId, data)
    if (criado) return atualizar(criado)
  }
  throw error
}

const descartarDia = (petId: string, data: string) => descartar((i) => i.tipo === 'diario' && i.chave === chaveDia(petId, data))

/** Salva o dia no servidor. Falha sem internet; aí a tela usa guardarDia. */
export async function salvarDia(petId: string, data: string, dados: DadosDiario): Promise<void> {
  try {
    await gravarDia(petId, data, () => dados)
  } catch (e) {
    throw new Error((e as { message?: string }).message ?? '')
  }
  await descartarDia(petId, data).catch(() => undefined)
}

/** Guarda o dia no aparelho para enviar quando a conexão voltar. `base` é como o dia abriu na tela. */
export async function guardarDia(petId: string, data: string, base: DadosDiario, dados: DadosDiario, foto?: { uri: string; mimeType?: string } | null): Promise<void> {
  const limpo = normalizarDiario(dados)
  const problema = validarDiario(limpo)
  if (problema) throw new Error(problema)
  const copia = foto ? { uri: guardarFoto(foto.uri), mimeType: foto.mimeType } : null
  await guardarNaFila('diario', chaveDia(petId, data), { petId, data, base, dados: limpo, foto: copia }, (anterior, novo) => {
    if (anterior.foto && anterior.foto.uri !== novo.foto?.uri) apagarFotoGuardada(anterior.foto.uri)
    return { ...novo, base: anterior.base }
  })
}

/** Leva ao servidor um dia guardado. A foto sobe uma vez só, mesmo que o resto falhe e repita. */
export async function enviarDiario(dono: string, item: DadosFila['diario'], atualizar: (dados: DadosFila['diario']) => Promise<void>): Promise<void> {
  let atual = item
  const uri = item.foto ? fotoGuardada(item.foto.uri) : null
  if (item.foto && uri) {
    const caminho = await enviarFotoDiario(dono, item.petId, uri, item.foto.mimeType)
    atual = { ...item, dados: { ...item.dados, foto_path: caminho }, foto: null }
    await atualizar(atual)
    apagarFotoGuardada(item.foto.uri)
  }
  await gravarDia(atual.petId, atual.data, (dia) => aplicarMudancas(dia, atual.base, atual.dados))
}

export async function apagarDia(registro: Pick<RegistroDiario, 'id' | 'pet_id' | 'data' | 'foto_path'>): Promise<void> {
  if (!registro.id.startsWith('pendente-')) {
    const { error } = await supabase.from('diario_saude').delete().eq('id', registro.id)
    if (error) throw new Error(error.message)
    if (registro.foto_path) await removerFotoDiario(registro.foto_path)
  }
  await descartarDia(registro.pet_id, registro.data)
}

/** Foto do sintoma na pasta de quem envia, no bucket privado. */
export async function enviarFotoDiario(usuarioId: string, petId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : mimeType?.includes('webp') ? 'webp' : 'jpg'
  const caminho = `${usuarioId}/diario/${petId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await lerBytesArquivo(uri)
  if (bytes.byteLength > 10 * 1024 * 1024) throw recusa('A foto deve ter no máximo 10 MB.')
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) {
    const status = Number((error as { status?: unknown }).status ?? 0)
    if (ehErroDeRede(error.message)) throw new Error(error.message)
    const texto = 'Não deu para enviar a foto. Tente de novo.'
    throw status >= 400 && status < 500 && status !== 401 ? recusa(texto) : new Error(texto)
  }
  return caminho
}

/** Só apaga de verdade o que está na pasta de quem chama; o resto o storage recusa. */
export async function removerFotoDiario(caminho: string): Promise<void> {
  await supabase.storage.from('anexos').remove([caminho]).catch(() => undefined)
}

export async function urlFotoDiario(caminho: string): Promise<string | null> {
  const { data } = await supabase.storage.from('anexos').createSignedUrl(caminho, 3600)
  return data?.signedUrl ?? null
}
