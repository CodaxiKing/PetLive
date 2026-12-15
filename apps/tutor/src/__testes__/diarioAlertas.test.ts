import { describe, expect, it } from 'vitest'
import { alertasDoDiario, orientacaoAlertas, proximoLembreteDiario } from '../saude/diarioAlertas'
import { DIARIO_VAZIO, type RegistroDiario } from '../saude/diarioRegras'

const dia = (data: string, extra: Partial<RegistroDiario> = {}): RegistroDiario => ({ ...DIARIO_VAZIO, id: data, pet_id: 'p', data, ...extra })
const hoje = '2026-12-15'

describe('alterações relevantes no diário', () => {
  it('não avisa com poucos dias fora do habitual', () => {
    expect(alertasDoDiario([], hoje)).toEqual([])
    expect(alertasDoDiario([dia('2026-12-15', { apetite: 'reduzido' }), dia('2026-12-14', { apetite: 'reduzido' }), dia('2026-12-13', { apetite: 'normal' })], hoje)).toEqual([])
  })

  it('avisa quando um indicador fica fora do habitual em 3 dos últimos 5 dias', () => {
    const alertas = alertasDoDiario(
      [dia('2026-12-15', { apetite: 'reduzido', energia: 'baixa' }), dia('2026-12-13', { apetite: 'reduzido' }), dia('2026-12-11', { apetite: 'aumentado' }), dia('2026-12-10', { apetite: 'reduzido', energia: 'baixa' })],
      hoje,
    )
    expect(alertas).toEqual([{ chave: 'apetite', titulo: 'Apetite fora do habitual em 3 dos últimos 5 dias', detalhe: 'Reduzido (2), aumentado (1)', forte: false }])
    expect(orientacaoAlertas(alertas)).toContain('não um diagnóstico')
  })

  it('ignora registros fora da janela e dias normais', () => {
    expect(alertasDoDiario([dia('2026-12-15', { fezes: 'mole' }), dia('2026-12-14', { fezes: 'normal' }), dia('2026-12-10', { fezes: 'diarreia' }), dia('2026-12-09', { fezes: 'diarreia' })], hoje)).toEqual([])
  })

  it('dá o aviso forte para dias seguidos sem comer, mesmo sem registro hoje', () => {
    const alertas = alertasDoDiario([dia('2026-12-14', { apetite: 'nao_comeu' }), dia('2026-12-13', { apetite: 'nao_comeu' })], hoje)
    expect(alertas).toEqual([{ chave: 'sem_comer', titulo: 'Sem comer há 2 dias seguidos', detalhe: 'Registrado como "Não comeu" no diário.', forte: true }])
    expect(orientacaoAlertas(alertas)).toContain('ainda hoje')
    // Voltou a comer hoje: a sequência acabou.
    expect(alertasDoDiario([dia('2026-12-15', { apetite: 'normal' }), dia('2026-12-14', { apetite: 'nao_comeu' }), dia('2026-12-13', { apetite: 'nao_comeu' })], hoje)).toEqual([])
    // Um dia sem registro no meio quebra a sequência.
    expect(alertasDoDiario([dia('2026-12-15', { apetite: 'nao_comeu' }), dia('2026-12-13', { apetite: 'nao_comeu' })], hoje)).toEqual([])
  })

  it('não repete o apetite quando o aviso de sem comer já diz tudo, mas soma quando há mais', () => {
    const tres = [dia('2026-12-15', { apetite: 'nao_comeu' }), dia('2026-12-14', { apetite: 'nao_comeu' }), dia('2026-12-13', { apetite: 'nao_comeu' })]
    expect(alertasDoDiario(tres, hoje).map((a) => a.chave)).toEqual(['sem_comer'])
    expect(alertasDoDiario([...tres.slice(0, 2), dia('2026-12-12', { apetite: 'reduzido' })], hoje).map((a) => a.chave)).toEqual(['sem_comer', 'apetite'])
  })

  it('avisa de coceira forte repetida', () => {
    const alertas = alertasDoDiario([dia('2026-12-15', { coceira: 8 }), dia('2026-12-14', { coceira: 7 }), dia('2026-12-13', { coceira: 6 }), dia('2026-12-12', { coceira: 9 })], hoje)
    expect(alertas).toEqual([{ chave: 'coceira', titulo: 'Coceira forte em 3 dos últimos 5 dias', detalhe: 'Notas registradas: 8/10, 7/10, 9/10', forte: false }])
  })
})

describe('lembrete diário do diário', () => {
  it('avisa hoje se o horário ainda não passou e o dia está sem registro', () => {
    expect(proximoLembreteDiario(hoje, '10:00', '19:00', false)).toBe('2026-12-15T19:00:00')
    expect(proximoLembreteDiario(hoje, '20:00', '19:00', false)).toBe('2026-12-16T19:00:00')
    expect(proximoLembreteDiario(hoje, '10:00', '19:00', true)).toBe('2026-12-16T19:00:00')
    expect(proximoLembreteDiario('2026-12-31', '23:00', '08:00', false)).toBe('2027-01-01T08:00:00')
  })
})
