import { describe, expect, it } from 'vitest'
import { ARTIGOS_EMBUTIDOS } from '../academy/artigos'
import { artigoValido, artigosParaOPet, buscarArtigos, idadeEmMeses, juntarArtigos, textoRevisaoArtigo } from '../academy/regras'
import { TIPOS_CONDICAO } from '../saude/condicoesCatalogo'

describe('Academy', () => {
  it('artigos embutidos válidos, ids únicos e condições do catálogo', () => {
    expect(ARTIGOS_EMBUTIDOS.every(artigoValido)).toBe(true)
    expect(new Set(ARTIGOS_EMBUTIDOS.map((a) => a.id)).size).toBe(ARTIGOS_EMBUTIDOS.length)
    const tipos = new Set(TIPOS_CONDICAO)
    for (const a of ARTIGOS_EMBUTIDOS) for (const c of a.condicoes) expect(tipos.has(c)).toBe(true)
    for (const a of ARTIGOS_EMBUTIDOS) expect(a.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })
  it('servidor substitui pelo mesmo id', () => {
    const [a] = ARTIGOS_EMBUTIDOS
    const juntos = juntarArtigos(ARTIGOS_EMBUTIDOS, [{ ...a, titulo: 'Novo título' }])
    expect(juntos).toHaveLength(ARTIGOS_EMBUTIDOS.length)
    expect(juntos.find((x) => x.id === a.id)?.titulo).toBe('Novo título')
  })
  it('busca no texto, sem acento, e por categoria', () => {
    expect(buscarArtigos(ARTIGOS_EMBUTIDOS, 'escovacao', null).map((a) => a.id)).toContain('escovacao-dentes')
    expect(buscarArtigos(ARTIGOS_EMBUTIDOS, '', 'condicoes').every((a) => a.categoria === 'condicoes')).toBe(true)
  })
  it('idade em meses', () => {
    expect(idadeEmMeses('2026-01-20', new Date(2026, 11, 20))).toBe(11)
    expect(idadeEmMeses('2026-01-21', new Date(2026, 11, 20))).toBe(10)
    expect(idadeEmMeses(null, new Date())).toBeNull()
  })
  it('para o pet: condição, raça e fase pesam; espécie e idade filtram', () => {
    const filhote = artigosParaOPet(ARTIGOS_EMBUTIDOS, { especie: 'cao', idadeMeses: 3, raca: null, condicoes: [] }).map((a) => a.id)
    expect(filhote).toContain('filhote-primeiros-dias')
    expect(filhote).not.toContain('senior-cuidados')
    expect(filhote).not.toContain('gato-caixa-areia')
    const renalPug = artigosParaOPet(ARTIGOS_EMBUTIDOS, { especie: 'cao', idadeMeses: 100, raca: 'Pug', condicoes: ['doenca_renal'] }).map((a) => a.id)
    expect(renalPug[0]).toBe('renal-dia-a-dia')
    expect(renalPug).toContain('braquicefalicos-calor')
    expect(renalPug).toContain('senior-cuidados')
    expect(renalPug).not.toContain('obesidade-plano')
  })
  it('rodapé de revisão', () => {
    expect(textoRevisaoArtigo({ revisado_por: null, crmv: null, atualizado_em: '2026-12-20' })).toBe('Atualizado em 20/12/2026. Revisão veterinária pendente.')
    expect(textoRevisaoArtigo({ revisado_por: 'Dra. Ana', crmv: 'SP 123', atualizado_em: '2026-12-20' })).toContain('CRMV SP 123')
  })
})
