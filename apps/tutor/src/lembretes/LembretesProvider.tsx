import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { registrarMomentoPositivo } from '../avaliacao/avaliacao'
import { mensagemDeErro } from '../lib/cacheOffline'
import { registrarEvento } from '../lib/eventos'
import { etapaCadastro } from '../lib/etapasCadastro'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { agendarUmLembrete, cancelarLembrete } from '../notificacoes/sincronizarLembretes'
import type { Lembrete, LembreteForm } from './types'
import { LEMBRETE_FORM_VAZIO, formParaRegistro, proximaAposConclusao } from './types'

interface LembretesContextValue {
  lembretes: Lembrete[]
  carregando: boolean
  salvando: boolean
  erro: string | null
  criarLembrete: (form: LembreteForm) => Promise<Lembrete | null>
  concluirLembrete: (lembrete: Lembrete) => Promise<boolean>
  removerLembrete: (id: string) => Promise<boolean>
  /** Deixa o cuidado com uma pessoa (null = ninguém em especial). Lança o erro do servidor. */
  definirResponsavel: (lembrete: Lembrete, responsavelId: string | null) => Promise<void>
  recarregar: () => Promise<void>
  FORM_VAZIO: LembreteForm
}

const LembretesContext = createContext<LembretesContextValue | undefined>(undefined)

function hojeLocal(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function LembretesProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const tutorId = session?.user.id ?? null

  const [lembretes, setLembretes] = useState<Lembrete[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(() => {
    // Sem tutor não há consulta; resolve vazio para o estado passar pela
    // fronteira assíncrona (mesmo motivo do .then() no AuthProvider).
    const consulta = tutorId
      ? supabase
          .from('reminders')
          .select('*')
          .eq('ativo', true)
          .order('proxima_em', { ascending: true })
      : Promise.resolve({ data: [] as Lembrete[], error: null })

    return Promise.resolve(consulta).then(({ data, error }) => {
      if (error) {
        setErro(mensagemDeErro(error.message))
      } else {
        setErro(null)
        setLembretes((data ?? []) as Lembrete[])
      }
      setCarregando(false)
    })
  }, [tutorId])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  const criarLembrete = useCallback(
    (form: LembreteForm) => {
      if (!tutorId) return Promise.resolve(null)
      setSalvando(true)
      setErro(null)

      return Promise.resolve(
        supabase
          .from('reminders')
          .insert(formParaRegistro(form, tutorId))
          .select()
          .single(),
      ).then(({ data, error }) => {
        setSalvando(false)
        if (error) {
          setErro(mensagemDeErro(error.message))
          return null
        }
        void etapaCadastro('primeiro_lembrete')
        const lembrete = data as Lembrete
        setLembretes((atual) =>
          [...atual, lembrete].sort((a, b) => a.proxima_em.localeCompare(b.proxima_em)),
        )
        // Notificação local é efeito colateral: não pode falhar o cadastro.
        agendarUmLembrete(lembrete).catch(() => {})
        return lembrete
      })
    },
    [tutorId],
  )

  /**
   * Marca como visto: se repete, agenda a próxima ocorrência; senão, inativa.
   * É o botão "feito" da tela de lembretes.
   */
  const concluirLembrete = useCallback((lembrete: Lembrete) => {
    setSalvando(true)

    const repete = lembrete.repetir && lembrete.repetir !== 'nao'
    const proxima = repete
      ? proximaAposConclusao(lembrete.proxima_em, lembrete.repetir!, lembrete.intervalo_dias ?? 0, hojeLocal())
      : null

    // A função avança o lembrete e guarda quem fez, numa só transação.
    const atualizacao = supabase.rpc('concluir_cuidado', {
      p_reminder: lembrete.id,
      p_prevista: lembrete.proxima_em,
      p_proxima: proxima,
    })

    return Promise.resolve(atualizacao).then(({ data, error }) => {
      setSalvando(false)
      if (error) {
        setErro(mensagemDeErro(error.message))
        return false
      }
      // Outra pessoa que cuida do pet já tinha concluído: só atualiza a lista.
      if (data === false) return recarregar().then(() => true)
      registrarEvento('lembrete_concluido', { tipo: lembrete.tipo })
      registrarMomentoPositivo()
      setLembretes((atual) => {
        const restantes = atual.filter((l) => l.id !== lembrete.id)
        if (repete) {
          const agendado = { ...lembrete, proxima_em: proxima! }
          return [...restantes, agendado].sort((a, b) =>
            a.proxima_em.localeCompare(b.proxima_em),
          )
        }
        return restantes
      })
      // Reagenda a próxima ocorrência (ou cancela, se não repete).
      agendarUmLembrete({
        ...lembrete,
        proxima_em: proxima ?? lembrete.proxima_em,
        ativo: Boolean(repete),
      }).catch(() => {})
      return true
    })
  }, [recarregar])

  const removerLembrete = useCallback((id: string) => {
    setSalvando(true)
    setErro(null)

    return Promise.resolve(supabase.from('reminders').delete().eq('id', id)).then(({ error }) => {
      setSalvando(false)
      if (error) {
        setErro(mensagemDeErro(error.message))
        return false
      }
      setLembretes((atual) => atual.filter((l) => l.id !== id))
      cancelarLembrete(id).catch(() => {})
      return true
    })
  }, [])

  const definirResponsavel = useCallback(async (lembrete: Lembrete, responsavelId: string | null) => {
    const { data, error } = await supabase
      .from('reminders')
      .update({ responsavel_id: responsavelId })
      .eq('id', lembrete.id)
      .select()
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) throw new Error('Este lembrete não existe mais.')
    const atualizado = data as Lembrete
    setLembretes((atual) => atual.map((l) => (l.id === atualizado.id ? atualizado : l)))
    // Passou para outra pessoa: o aviso sai deste aparelho (e volta se voltar).
    agendarUmLembrete(atualizado).catch(() => {})
  }, [])

  const value = useMemo<LembretesContextValue>(
    () => ({
      lembretes,
      carregando,
      salvando,
      erro,
      criarLembrete,
      concluirLembrete,
      removerLembrete,
      definirResponsavel,
      recarregar,
      FORM_VAZIO: LEMBRETE_FORM_VAZIO,
    }),
    [
      lembretes,
      carregando,
      salvando,
      erro,
      criarLembrete,
      concluirLembrete,
      removerLembrete,
      definirResponsavel,
      recarregar,
    ],
  )

  return <LembretesContext.Provider value={value}>{children}</LembretesContext.Provider>
}

export function useLembretes(): LembretesContextValue {
  const ctx = useContext(LembretesContext)
  if (!ctx) throw new Error('useLembretes precisa estar dentro de <LembretesProvider>')
  return ctx
}
