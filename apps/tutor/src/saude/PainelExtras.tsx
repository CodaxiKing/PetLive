import { useState } from 'react'
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { Tocavel } from '../components/Animacoes'
import { Icone } from '../components/Icone'
import { useLembretes } from '../lembretes/LembretesProvider'
import { dataParaExibicao } from '../pets/types'
import { colors } from '../theme/colors'
import { fontFamily } from '../theme/typography'
import type { Condicao } from './condicoesCatalogo'
import { diaDoInstante, type RegistroCondicao } from './condicoesRegras'

/** Títulos prontos por condição; a pessoa troca o que quiser no formulário. */
const SUGESTOES: Record<string, string[]> = {
  otite: ['Limpeza prescrita da orelha', 'Retorno da otite'],
  ocular: ['Foto do olho para comparar', 'Retorno dos olhos'],
  obesidade: ['Pesar de novo', 'Retorno do controle de peso'],
}
const REPETE: Record<string, string> = { diario: 'todo dia', semanal: 'toda semana', mensal: 'todo mês', anual: 'todo ano' }

/** Lembretes ligados à condição, com atalho para criar outro já preenchido. */
export function LembretesCondicao({ petId, condicaoId, definicao, podeEditar, podeCriar }: { petId: string; condicaoId: string; definicao: Condicao; podeEditar: boolean; podeCriar: boolean }) {
  const { lembretes, removerLembrete, salvando } = useLembretes()
  const lista = lembretes.filter((l) => l.condicao_id === condicaoId && l.ativo)
  const criar = (titulo: string) => router.push({ pathname: '/lembretes/novo', params: { pet: petId, condicao: condicaoId, titulo } })

  function tirar(id: string, titulo: string) {
    Alert.alert('Apagar este lembrete?', titulo, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          removerLembrete(id).then((ok) => {
            if (!ok) Alert.alert('Não deu para apagar', 'Confira a internet e tente de novo.')
          })
        },
      },
    ])
  }

  return (
    <View style={estilos.bloco}>
      <Text style={estilos.secao}>Lembretes</Text>
      {lista.length === 0 ? <Text style={estilos.sub}>Nenhum lembrete desta condição.</Text> : null}
      {lista.map((l) => {
        const [dia, hora] = l.proxima_em.split('T')
        const repete = l.repetir === 'customizado' && l.intervalo_dias ? `a cada ${l.intervalo_dias} dias` : REPETE[l.repetir ?? '']
        return (
          <View key={l.id} style={estilos.linha}>
            <Icone nome="sino" size={18} />
            <View style={estilos.flex}>
              <Text style={estilos.nome} numberOfLines={2}>{l.titulo}</Text>
              <Text style={estilos.sub}>{[`${dataParaExibicao(dia)} às ${(hora ?? '').slice(0, 5)}`, repete].filter(Boolean).join(' · ')}</Text>
            </View>
            {podeEditar ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Apagar o lembrete ${l.titulo}`} disabled={salvando} hitSlop={12} onPress={() => tirar(l.id, l.titulo)}>
                <Text style={estilos.apagar}>Apagar</Text>
              </Pressable>
            ) : null}
          </View>
        )
      })}
      {podeCriar ? (
        <>
          <View style={estilos.pills}>
            {(SUGESTOES[definicao.tipo] ?? [`Retorno: ${definicao.nome.toLocaleLowerCase('pt-BR')}`]).map((t) => (
              <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Criar lembrete: ${t}`} onPress={() => criar(t)} style={estilos.pill}>
                <Text style={estilos.pillTexto}>+ {t}</Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel="Criar outro lembrete" onPress={() => criar('')} style={estilos.pill}>
              <Text style={estilos.pillTexto}>+ Outro</Text>
            </Pressable>
          </View>
          <Text style={estilos.sub}>Remédio ou colírio com horário fica em Remédios, que avisa a cada dose.</Text>
        </>
      ) : null}
    </View>
  )
}

/** O lado a que a foto se refere (orelha ou olho), quando foi marcado. */
function ladoDaFoto(definicao: Condicao, r: RegistroCondicao): string | null {
  for (const campo of definicao.campos) {
    if (campo.tipo !== 'opcao' || (campo.chave !== 'orelha' && campo.chave !== 'olho')) continue
    const opcao = campo.opcoes.find((x) => x.valor === r.dados[campo.chave])
    if (opcao) return `${campo.rotulo}: ${opcao.rotulo.toLocaleLowerCase('pt-BR')}`
  }
  return null
}

/** Duas fotos lado a lado; tocar numa miniatura troca a da esquerda. `registros` vem do mais novo para o mais antigo. */
export function CompararFotos({ registros, urls, definicao }: { registros: RegistroCondicao[]; urls: Record<string, string>; definicao: Condicao }) {
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const comFoto = registros.flatMap((r) => {
    const url = r.foto_path ? urls[r.foto_path] : undefined
    return url ? [{ id: r.id, url, legenda: [dataParaExibicao(diaDoInstante(r.registrado_em)), ladoDaFoto(definicao, r)].filter(Boolean).join(' · ') }] : []
  })
  const [recente, ...anteriores] = comFoto
  const antes = anteriores.find((f) => f.id === escolhida) ?? anteriores.at(-1)
  if (!recente || !antes) return null

  return (
    <View style={estilos.bloco}>
      <Text style={estilos.secao}>Comparar fotos</Text>
      <View style={estilos.par}>
        {[
          { titulo: 'Antes', foto: antes },
          { titulo: 'Mais recente', foto: recente },
        ].map(({ titulo, foto }) => (
          <View key={titulo} style={estilos.flex}>
            <Image source={{ uri: foto.url }} style={estilos.foto} accessibilityLabel={`${titulo}: foto de ${foto.legenda}`} />
            <Text style={estilos.nome}>{titulo}</Text>
            <Text style={estilos.sub}>{foto.legenda}</Text>
          </View>
        ))}
      </View>
      {anteriores.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.tira}>
          {anteriores.map((f) => (
            <Pressable key={f.id} accessibilityRole="radio" accessibilityState={{ checked: f.id === antes.id }} accessibilityLabel={`Comparar com a foto de ${f.legenda}`} onPress={() => setEscolhida(f.id)}>
              <Image source={{ uri: f.url }} style={[estilos.miniatura, f.id === antes.id && estilos.miniaturaAtiva]} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  )
}

/** Obesidade: o que já está em Peso e em Passeios, com atalho para cada um. */
export function PesoEPasseios({ petId, peso, passeios }: { petId: string; peso: { atual: string; mudanca: string | null } | null; passeios: string | null }) {
  return (
    <View style={estilos.bloco}>
      <Text style={estilos.secao}>Peso e passeios</Text>
      <Tocavel accessibilityRole="button" accessibilityHint="Abre a tela Peso" onPress={() => router.push({ pathname: '/pet/[id]/peso', params: { id: petId } })} style={estilos.linha}>
        <Icone nome="balanca" size={18} />
        <View style={estilos.flex}>
          <Text style={estilos.nome}>{peso?.atual ?? 'Nenhum peso registrado'}</Text>
          {peso?.mudanca ? <Text style={estilos.sub}>{peso.mudanca}</Text> : null}
        </View>
        <Icone nome="seta" size={16} cor={colors.textMuted} />
      </Tocavel>
      <Tocavel accessibilityRole="button" accessibilityHint="Abre o histórico de passeios" onPress={() => router.push('/passeios/historico')} style={estilos.linha}>
        <Icone nome="pata" size={18} />
        <View style={estilos.flex}>
          <Text style={estilos.nome}>{passeios ?? 'Passeios não carregados'}</Text>
          <Text style={estilos.sub}>Conta os passeios guardados neste aparelho</Text>
        </View>
        <Icone nome="seta" size={16} cor={colors.textMuted} />
      </Tocavel>
      <Text style={estilos.sub}>Nos gráficos, os dias sem registro aqui usam o que está em Peso e em Passeios.</Text>
    </View>
  )
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bloco: { backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 18, gap: 8 },
  secao: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  nome: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.black },
  apagar: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.danger },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 14, backgroundColor: colors.white },
  pillTexto: { fontFamily: fontFamily.semiBold, fontSize: 13, color: colors.black },
  par: { flexDirection: 'row', gap: 10 },
  foto: { width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: colors.disabled, marginBottom: 6 },
  tira: { gap: 8 },
  miniatura: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.disabled, borderWidth: 2, borderColor: 'transparent' },
  miniaturaAtiva: { borderColor: colors.black },
})
