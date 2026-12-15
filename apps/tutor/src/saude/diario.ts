import type { Lembrete } from '../lembretes/types'
import { supabase } from '../lib/supabase'
import type { Pet } from '../pets/types'

/**
 * Diário de saúde: um registro rápido por pet e por dia. O app só organiza
 * os registros e orienta a procurar o veterinário quando algo se repete;
 * não faz diagnóstico nem indica tratamento.
 */
export const AVISO_DIARIO = 'O PetLive organiza os registros e não faz diagnóstico. Só o veterinário pode avaliar o pet.'

export type Indicador = 'humor' | 'apetite' | 'energia' | 'agua' | 'sono' | 'fezes' | 'urina' | 'coceira' | 'mobilidade'

/** 0 = dentro do esperado, 1 = vale observar, 2 = merece atenção. */
export type Nivel = 0 | 1 | 2

export type Opcao = { valor: string; rotulo: string; nivel: Nivel }

/** Mesmos valores aceitos pelo banco (tabela diario_saude). */
export const INDICADORES: { chave: Indicador; rotulo: string; opcoes: Opcao[] }[] = [
  {
    chave: 'humor',
    rotulo: 'Humor',
    opcoes: [
      { valor: 'alegre', rotulo: 'Alegre', nivel: 0 },
      { valor: 'normal', rotulo: 'Normal', nivel: 0 },
      { valor: 'quieto', rotulo: 'Quieto', nivel: 1 },
      { valor: 'abatido', rotulo: 'Abatido', nivel: 2 },
    ],
  },
  {
    chave: 'apetite',
    rotulo: 'Apetite',
    opcoes: [
      { valor: 'normal', rotulo: 'Comeu normal', nivel: 0 },
      { valor: 'muito', rotulo: 'Comeu mais', nivel: 1 },
      { valor: 'pouco', rotulo: 'Comeu pouco', nivel: 1 },
      { valor: 'nao_comeu', rotulo: 'Não comeu', nivel: 2 },
    ],
  },
  {
    chave: 'energia',
    rotulo: 'Energia',
    opcoes: [
      { valor: 'alta', rotulo: 'Alta', nivel: 0 },
      { valor: 'normal', rotulo: 'Normal', nivel: 0 },
      { valor: 'baixa', rotulo: 'Baixa', nivel: 1 },
      { valor: 'muito_baixa', rotulo: 'Muito baixa', nivel: 2 },
    ],
  },
  {
    chave: 'agua',
    rotulo: 'Água',
    opcoes: [
      { valor: 'normal', rotulo: 'Bebeu normal', nivel: 0 },
      { valor: 'muito', rotulo: 'Bebeu mais', nivel: 1 },
      { valor: 'pouco', rotulo: 'Bebeu pouco', nivel: 1 },
      { valor: 'nao_bebeu', rotulo: 'Não bebeu', nivel: 2 },
    ],
  },
  {
    chave: 'sono',
    rotulo: 'Sono',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 0 },
      { valor: 'muito', rotulo: 'Dormiu mais', nivel: 1 },
      { valor: 'pouco', rotulo: 'Dormiu pouco', nivel: 1 },
      { valor: 'agitado', rotulo: 'Agitado', nivel: 1 },
    ],
  },
  {
    chave: 'fezes',
    rotulo: 'Fezes',
    opcoes: [
      { valor: 'normal', rotulo: 'Normais', nivel: 0 },
      { valor: 'mole', rotulo: 'Moles', nivel: 1 },
      { valor: 'ressecada', rotulo: 'Ressecadas', nivel: 1 },
      { valor: 'nao_fez', rotulo: 'Não fez', nivel: 1 },
      { valor: 'diarreia', rotulo: 'Diarreia', nivel: 2 },
      { valor: 'com_sangue', rotulo: 'Com sangue', nivel: 2 },
    ],
  },
  {
    chave: 'urina',
    rotulo: 'Urina',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 0 },
      { valor: 'mais', rotulo: 'Mais vezes', nivel: 1 },
      { valor: 'menos', rotulo: 'Menos vezes', nivel: 1 },
      { valor: 'nao_fez', rotulo: 'Não fez', nivel: 2 },
      { valor: 'com_sangue', rotulo: 'Com sangue', nivel: 2 },
    ],
  },
  {
    chave: 'coceira',
    rotulo: 'Coceira',
    opcoes: [
      { valor: 'nenhuma', rotulo: 'Nenhuma', nivel: 0 },
      { valor: 'leve', rotulo: 'Leve', nivel: 0 },
      { valor: 'moderada', rotulo: 'Moderada', nivel: 1 },
      { valor: 'intensa', rotulo: 'Intensa', nivel: 2 },
    ],
  },
  {
    chave: 'mobilidade',
    rotulo: 'Mobilidade',
    opcoes: [
      { valor: 'normal', rotulo: 'Normal', nivel: 0 },
      { valor: 'rigida', rotulo: 'Rígida', nivel: 1 },
      { valor: 'mancando', rotulo: 'Mancando', nivel: 1 },
      { valor: 'nao_levanta', rotulo: 'Não levanta', nivel: 2 },
    ],
  },
]

/** Sugestões de um toque; o tutor também escreve o nome que quiser. */
export const SINTOMAS_SUGERIDOS = ['Vômito', 'Tosse', 'Espirros', 'Tremores', 'Secreção nos olhos', 'Lambedura excessiva', 'Mau hálito', 'Ferida']

export const LIMITE_SINTOMAS = 10

export type Valores = Partial<Record<Indicador, string | null>>

export type Sintoma = { id: string; nome: string; anotacao: string | null; foto_path: string | null }

/** Sintoma na tela: `id` só existe depois de gravado; `fotoNova` ainda não foi enviada. */
export type SintomaForm = { chave: string; id?: string; nome: string; anotacao: string; foto_path: string | null; fotoNova?: { uri: string; mimeType?: string } | null }

export type RegistroDiario = Record<Indicador, string | null> & {
  id: string
  pet_id: string
  data: string
  anotacao: string | null
  criado_por: string | null
  atualizado_por: string | null
  sintomas: Sintoma[]
}

export type AlertaDiario = { indicador: Indicador; titulo: string; texto: string; dias: number; urgente: boolean }

const COLUNAS = 'id, pet_id, data, humor, apetite, energia, agua, sono, fezes, urina, coceira, mobilidade, anotacao, criado_por, atualizado_por, sintomas:diario_sintomas(id, nome, anotacao, foto_path)'

const p2 = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' no fuso do aparelho. */
export function diaIso(data: Date = new Date()): string {
  return `${data.getFullYear()}-${p2(data.getMonth() + 1)}-${p2(data.getDate())}`
}

/** 'YYYY-MM-DD' + n dias (n pode ser negativo). */
export function somarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  return diaIso(new Date(a, m - 1, d + n))
}

/** Os últimos `quantos` dias terminando em `hoje`, do mais antigo ao mais novo. */
export function diasDoPeriodo(hoje: string, quantos: number): string[] {
  return Array.from({ length: quantos }, (_, i) => somarDias(hoje, i - (quantos - 1)))
}

/** "Hoje", "Ontem" ou "seg., 14/12". */
export function rotuloDia(iso: string, hoje: string = diaIso()): string {
  if (iso === hoje) return 'Hoje'
  if (iso === somarDias(hoje, -1)) return 'Ontem'
  const [a, m, d] = iso.split('-').map(Number)
  const semana = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'][new Date(a, m - 1, d).getDay()]
  return `${semana}, ${p2(d)}/${p2(m)}`
}

export function opcaoDe(indicador: Indicador, valor: string | null | undefined): Opcao | null {
  if (!valor) return null
  return INDICADORES.find((i) => i.chave === indicador)?.opcoes.find((o) => o.valor === valor) ?? null
}

/** O que saiu do esperado no dia, para a linha do histórico ("Comeu pouco · Mancando"). */
export function destaquesDoDia(registro: RegistroDiario): { rotulo: string; nivel: Nivel }[] {
  const itens: { rotulo: string; nivel: Nivel }[] = []
  for (const indicador of INDICADORES) {
    const opcao = opcaoDe(indicador.chave, registro[indicador.chave])
    if (opcao && opcao.nivel > 0) itens.push({ rotulo: `${indicador.rotulo}: ${opcao.rotulo.toLowerCase()}`, nivel: opcao.nivel })
  }
  return itens.sort((a, b) => b.nivel - a.nivel)
}

export type DiaIndicador = { data: string; opcao: Opcao | null }

export type ResumoIndicador = {
  chave: Indicador
  rotulo: string
  /** Um item por dia do período, do mais antigo ao mais novo. */
  dias: DiaIndicador[]
  registrados: number
  /** Opções que apareceram, da mais frequente para a menos. */
  contagem: { opcao: Opcao; vezes: number }[]
  /** Leitura em texto do gráfico ("5 de 7 dias: 4 comeu normal, 1 comeu pouco"). */
  descricao: string
}

/** Série de um indicador no período, para o gráfico semanal ou mensal. */
export function resumoDoIndicador(registros: RegistroDiario[], chave: Indicador, dias: string[]): ResumoIndicador {
  const indicador = INDICADORES.find((i) => i.chave === chave)!
  const porDia = new Map(registros.map((r) => [r.data, r]))
  const serie = dias.map((data) => ({ data, opcao: opcaoDe(chave, porDia.get(data)?.[chave]) }))
  const contagem = indicador.opcoes
    .map((opcao) => ({ opcao, vezes: serie.filter((d) => d.opcao?.valor === opcao.valor).length }))
    .filter((c) => c.vezes > 0)
    .sort((a, b) => b.vezes - a.vezes)
  const registrados = serie.filter((d) => d.opcao).length
  const descricao = registrados
    ? `${registrados} de ${dias.length} dias: ${contagem.map((c) => `${c.vezes} ${c.opcao.rotulo.toLowerCase()}`).join(', ')}`
    : 'Sem registros no período'
  return { chave, rotulo: indicador.rotulo, dias: serie, registrados, contagem, descricao }
}

/** Formulário -> valores do banco (só o que foi marcado). */
export function valoresMarcados(valores: Valores): Record<string, string> {
  const marcados: Record<string, string> = {}
  for (const { chave } of INDICADORES) {
    const valor = valores[chave]
    if (valor) marcados[chave] = valor
  }
  return marcados
}

/** Falta marcar algo? Devolve a mensagem para o tutor, ou null se pode salvar. */
export function validarDia(valores: Valores, anotacao: string, sintomas: SintomaForm[]): string | null {
  if (sintomas.some((s) => !s.nome.trim())) return 'Dê um nome para cada sintoma ou remova o que ficou em branco.'
  if (sintomas.length > LIMITE_SINTOMAS) return `Cada dia aceita até ${LIMITE_SINTOMAS} sintomas.`
  if (!Object.keys(valoresMarcados(valores)).length && !anotacao.trim() && !sintomas.length) return 'Marque pelo menos um item do dia.'
  return null
}

function comoRegistro(linha: unknown): RegistroDiario {
  const r = linha as RegistroDiario
  return { ...r, sintomas: r.sintomas ?? [] }
}

export async function carregarDia(petId: string, data: string): Promise<RegistroDiario | null> {
  const { data: linha, error } = await supabase.from('diario_saude').select(COLUNAS).eq('pet_id', petId).eq('data', data).maybeSingle()
  if (error) throw new Error(error.message)
  return linha ? comoRegistro(linha) : null
}

/** Registros do pet a partir de `desde`, do mais novo ao mais antigo. */
export async function carregarPeriodo(petId: string, desde: string): Promise<RegistroDiario[]> {
  const { data, error } = await supabase
    .from('diario_saude')
    .select(COLUNAS)
    .eq('pet_id', petId)
    .gte('data', desde)
    .order('data', { ascending: false })
    .limit(120)
  if (error) throw new Error(error.message)
  return (data ?? []).map(comoRegistro)
}

/** Pets (entre os pedidos) que já têm o diário de hoje. */
export async function petsComDiarioHoje(petIds: string[], hoje: string = diaIso()): Promise<Set<string>> {
  if (!petIds.length) return new Set()
  const { data, error } = await supabase.from('diario_saude').select('pet_id').eq('data', hoje).in('pet_id', petIds)
  if (error) throw new Error(error.message)
  return new Set(((data ?? []) as { pet_id: string }[]).map((l) => l.pet_id))
}

export async function carregarAlertas(petId: string): Promise<AlertaDiario[]> {
  const { data, error } = await supabase.rpc('diario_alertas', { p_pet: petId })
  if (error) throw new Error(error.message)
  return ((data as { alertas?: AlertaDiario[] } | null)?.alertas ?? []) as AlertaDiario[]
}

/** Foto do sintoma no bucket privado `anexos`, na pasta de quem envia. */
async function enviarFotoSintoma(userId: string, uri: string, mimeType?: string): Promise<string> {
  const extensao = mimeType?.includes('png') ? 'png' : 'jpg'
  const caminho = `${userId}/diario/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`
  const bytes = await (await fetch(uri)).arrayBuffer()
  const { error } = await supabase.storage
    .from('anexos')
    .upload(caminho, bytes, { contentType: mimeType ?? `image/${extensao === 'jpg' ? 'jpeg' : extensao}` })
  if (error) throw new Error('Não deu para enviar a foto do sintoma.')
  return caminho
}

/** Link temporário (10 min) para ver a foto: o bucket é privado. */
export async function urlFotoSintoma(caminho: string): Promise<string | null> {
  const { data } = await supabase.storage.from('anexos').createSignedUrl(caminho, 600)
  return data?.signedUrl ?? null
}

/** Só as fotos da própria pasta podem ser apagadas por quem está logado. */
async function apagarFotos(userId: string, caminhos: string[]): Promise<void> {
  const minhas = caminhos.filter((c) => c.startsWith(`${userId}/`))
  if (minhas.length) await supabase.storage.from('anexos').remove(minhas).catch(() => undefined)
}

/**
 * Grava o dia (cria ou substitui) e devolve os avisos de alteração
 * relevante já com este registro. Fotos novas sobem antes; se o banco
 * recusar, elas são apagadas para não ficarem soltas.
 */
export async function salvarDia(
  userId: string,
  petId: string,
  data: string,
  valores: Valores,
  anotacao: string,
  sintomas: SintomaForm[],
): Promise<{ id: string; alertas: AlertaDiario[] }> {
  const enviadas: string[] = []
  try {
    const lista = []
    for (const s of sintomas) {
      let foto = s.foto_path
      if (s.fotoNova) {
        foto = await enviarFotoSintoma(userId, s.fotoNova.uri, s.fotoNova.mimeType)
        enviadas.push(foto)
      }
      lista.push({ id: s.id ?? null, nome: s.nome.trim(), anotacao: s.anotacao.trim() || null, foto_path: foto })
    }
    const { data: resposta, error } = await supabase.rpc('diario_salvar', {
      p_pet: petId,
      p_data: data,
      p_valores: valoresMarcados(valores),
      p_anotacao: anotacao.trim() || null,
      p_sintomas: lista,
    })
    if (error) throw new Error(error.message)
    const r = resposta as { id: string; alertas?: AlertaDiario[]; fotos_removidas?: string[] }
    await apagarFotos(userId, r.fotos_removidas ?? [])
    return { id: r.id, alertas: r.alertas ?? [] }
  } catch (e) {
    await apagarFotos(userId, enviadas)
    throw e
  }
}

export async function apagarDia(userId: string, registro: RegistroDiario): Promise<void> {
  const { error } = await supabase.from('diario_saude').delete().eq('id', registro.id)
  if (error) throw new Error(error.message)
  await apagarFotos(userId, registro.sintomas.map((s) => s.foto_path).filter((c): c is string => Boolean(c)))
}

// ------------------------------------------------------------
// Lembrete diário opcional (um por pet, em `reminders`)
// ------------------------------------------------------------

/** O lembrete é do fim do dia; o aviso chega antes, como nos outros lembretes. */
export const HORARIO_LEMBRETE_DIARIO = '20:00'

/** Próximo horário do lembrete: hoje, se ainda não passou e o diário não foi feito; senão amanhã. */
export function proximoLembreteDiario(agora: Date = new Date(), feitoHoje = false): string {
  const [h, min] = HORARIO_LEMBRETE_DIARIO.split(':').map(Number)
  const alvo = new Date(agora)
  alvo.setHours(h, min, 0, 0)
  if (feitoHoje || alvo <= agora) alvo.setDate(alvo.getDate() + 1)
  return `${diaIso(alvo)}T${HORARIO_LEMBRETE_DIARIO}:00`
}

export async function carregarLembreteDiario(petId: string): Promise<Lembrete | null> {
  const { data, error } = await supabase.from('reminders').select('*').eq('pet_id', petId).eq('rotina_item', 'diario_saude').maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Lembrete | null) ?? null
}

/** Liga ou desliga o lembrete diário do pet (só o titular tem lembretes do pet). */
export async function definirLembreteDiario(pet: Pet, ligado: boolean, feitoHoje: boolean): Promise<Lembrete> {
  const { data, error } = await supabase
    .from('reminders')
    .upsert(
      {
        tutor_id: pet.tutor_id,
        pet_id: pet.id,
        origem: 'rotina',
        rotina_item: 'diario_saude',
        tipo: 'outro',
        titulo: `Diário de saúde ${pet.sexo === 'femea' ? 'da' : 'do'} ${pet.nome}`,
        proxima_em: proximoLembreteDiario(new Date(), feitoHoje),
        repetir: 'diario',
        intervalo_dias: null,
        aviso_antes: true,
        ativo: ligado,
      },
      { onConflict: 'pet_id,rotina_item' },
    )
    .select()
    .single()
  if (error) throw new Error(error.message)
  return data as Lembrete
}

/** Diário de hoje feito: o lembrete de hoje não precisa mais avisar e passa para amanhã. */
export async function adiarLembreteDiario(lembrete: Lembrete, agora: Date = new Date()): Promise<Lembrete | null> {
  if (!lembrete.ativo || lembrete.proxima_em.slice(0, 10) > diaIso(agora)) return null
  const proxima = proximoLembreteDiario(agora, true)
  const { data, error } = await supabase.from('reminders').update({ proxima_em: proxima }).eq('id', lembrete.id).select().single()
  if (error) throw new Error(error.message)
  return data as Lembrete
}
