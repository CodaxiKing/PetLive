import { shadow } from '../../src/theme/tokens'
import { useCallback, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { router } from 'expo-router'
import { Plus } from 'phosphor-react-native/src/icons/Plus'
import { Flutuar, Surgir } from '../../src/components/Animacoes'
import { Aviso, Etiqueta, HeroiMarca, Linha, Lista, SecaoRotulo } from '../../src/components/Design'
import { useAuth } from '../../src/auth/AuthProvider'
import { AvatarPet } from '../../src/pets/AvatarPet'
import { Mascote } from '../../src/components/Mascote'
import { useLembretes } from '../../src/lembretes/LembretesProvider'
import { rotuloProximidade } from '../../src/lembretes/types'
import { usePets } from '../../src/pets/PetsProvider'
import { idadeEmAnos } from '../../src/pets/types'
import type { Pet } from '../../src/pets/types'
import { colors } from '../../src/theme/colors'
import { fontFamily, typography } from '../../src/theme/typography'
import { useLimitesPlano } from '../../src/premium/useLimitesPlano'
import { AvisoLimitesPlano } from '../../src/premium/AvisoLimitesPlano'
import { limiteCadastroAtingido } from '../../src/premium/limites'

/** "Vermífugo da Mia" -> "Vermífugo": no cartão da Mia o nome já está no topo. */
function tituloSemPet(titulo: string, nome: string): string {
  for (const ligacao of [' do ', ' da ', ' dos ', ' das ']) {
    const sufixo = `${ligacao}${nome}`
    if (titulo.toLowerCase().endsWith(sufixo.toLowerCase())) return titulo.slice(0, -sufixo.length)
  }
  return titulo
}

/**
 * Meus pets (redesenho, canvas "Meus pets"): topo azul da marca com a
 * contagem, uma lista branca com a foto, raça, idade e o que está pendente, e
 * à parte os pets de outras famílias de que você cuida.
 */
export default function Pets() {
  const { pets, petsMemoria, seniores, carregando, erro, definirPetAtivo, recarregar } = usePets()
  const { session } = useAuth()
  const { lembretes } = useLembretes()
  const [atualizando, setAtualizando] = useState(false)
  const limites = useLimitesPlano()
  const cadastroBloqueado = limiteCadastroAtingido(limites?.dados)

  const abrirPet = useCallback(
    (pet: Pet) => {
      definirPetAtivo(pet.id)
      router.push({ pathname: '/pet/[id]', params: { id: pet.id } })
    },
    [definirPetAtivo],
  )

  const recarregarLista = useCallback(async () => {
    setAtualizando(true)
    try { await recarregar() } finally { setAtualizando(false) }
  }, [recarregar])

  const contagem =
    erro && pets.length === 0 ? 'Atualize para ver seus pets' : pets.length === 0 ? 'Nenhum pet ainda' : pets.length === 1 ? '1 pet na conta' : `${pets.length} pets na conta`
  // Guarda compartilhada: o pet de outra família aparece numa seção própria.
  const meus = pets.filter((p) => !session || p.tutor_id === session.user.id)
  const cuidados = pets.filter((p) => session && p.tutor_id !== session.user.id)

  const linhaDoPet = (pet: Pet) => {
    const idade = idadeEmAnos(pet.nascimento)
    const raca = pet.raca || (pet.especie === 'gato' ? 'Gato' : 'Cão')
    const pendentes = lembretes.filter((l) => l.pet_id === pet.id && rotuloProximidade(l.proxima_em).urgencia === 'vencido')
    const proximo = lembretes.find((l) => l.pet_id === pet.id)
    const somenteLeitura = limites?.dados?.petsSomenteLeitura.includes(pet.id)
    const etiqueta = somenteLeitura
      ? <Etiqueta texto="Somente leitura" tom="neutro" />
      : pendentes.length
        ? <Etiqueta texto={pendentes.length === 1 ? '1 pendência' : `${pendentes.length} pendências`} tom="atencao" />
        : seniores.has(pet.id)
          ? <Etiqueta texto="Sênior" tom="roxo" />
          : <Etiqueta texto="Em dia" tom="ok" />
    return (
      <Linha
        key={pet.id}
        titulo={pet.nome}
        sub={[raca, idade].filter(Boolean).join(' · ') + (proximo && !pendentes.length ? ` · ${tituloSemPet(proximo.titulo, pet.nome)} ${rotuloProximidade(proximo.proxima_em).texto}` : '')}
        esquerda={<AvatarPet especie={pet.especie} foto={pet.foto_url} size={52} borda={pet.borda} />}
        direita={etiqueta}
        rotuloAcessivel={`Abrir ${pet.nome}`}
        onPress={() => abrirPet(pet)}
      />
    )
  }

  return (
    <View style={estilos.tela}>
      <ScrollView
        contentContainerStyle={estilos.rolagem}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={atualizando} onRefresh={recarregarLista} tintColor={colors.primaryDeep} />
        }
      >
        <HeroiMarca>
          <View style={estilos.topo}>
            <View style={estilos.flex}>
              <Text style={estilos.contagem}>{contagem}</Text>
              <Text style={estilos.titulo} accessibilityRole="header">Meus pets</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cadastrar novo pet"
              disabled={cadastroBloqueado}
              accessibilityState={{ disabled: cadastroBloqueado }}
              hitSlop={8}
              onPress={() => router.push('/pet/novo')}
              style={({ pressed }) => [estilos.mais, (pressed || cadastroBloqueado) && { opacity: 0.5 }]}
            >
              <Plus size={18} color={colors.white} weight="bold" />
              <Text style={estilos.maisTexto}>Adicionar</Text>
            </Pressable>
          </View>
        </HeroiMarca>

        <View style={estilos.lista}>
          {carregando ? <ActivityIndicator color={colors.primaryDeep} style={estilos.carregando} /> : null}
          <AvisoLimitesPlano limites={limites?.dados ?? null} />
          {erro ? (
            <Aviso
              titulo={erro}
              tom="atencao"
              acao={atualizando ? 'Atualizando…' : 'Tentar de novo'}
              onAcao={atualizando ? undefined : recarregarLista}
            />
          ) : null}
          {!carregando && pets.length === 0 && !erro ? (
            <View style={estilos.vazio}>
              <Flutuar>
                <Mascote especie="cao" size={140} />
              </Flutuar>
              <Text style={estilos.vazioTexto}>
                Cadastre seu primeiro pet para acompanhar saúde, rotina e lugares por perto.
              </Text>
            </View>
          ) : null}

          {meus.length ? <Surgir><Lista>{meus.map(linhaDoPet)}</Lista></Surgir> : null}

          {cuidados.length ? (
            <Surgir indice={1} style={estilos.secao}>
              <SecaoRotulo texto="Pets que você cuida" />
              <Lista>{cuidados.map(linhaDoPet)}</Lista>
            </Surgir>
          ) : null}

          {/* Em memória (BUSINESS.md 5.39): fora da lista ativa, discreto. */}
          {petsMemoria.length ? (
            <Surgir indice={2} style={estilos.secao}>
              <SecaoRotulo texto="Em memória" />
              <Lista>
                {petsMemoria.map((pet) => (
                  <Linha
                    key={pet.id}
                    titulo={pet.nome}
                    sub="Em memória"
                    esquerda={<AvatarPet especie={pet.especie} foto={pet.foto_url} size={52} />}
                    rotuloAcessivel={`${pet.nome}, em memória`}
                    onPress={() => router.push({ pathname: '/pet/[id]/memorial', params: { id: pet.id } })}
                  />
                ))}
              </Lista>
            </Surgir>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={cadastroBloqueado}
            accessibilityState={{ disabled: cadastroBloqueado }}
            onPress={() => router.push('/pet/novo')}
            style={({ pressed }) => [estilos.adicionar, (pressed || cadastroBloqueado) && { opacity: 0.5 }]}
          >
            <Plus size={20} weight="bold" color={colors.black} />
            <Text style={estilos.adicionarTexto}>Adicionar pet</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tela: { flex: 1, backgroundColor: colors.background },
  rolagem: { paddingBottom: 130 },
  topo: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  contagem: { fontFamily: fontFamily.semiBold, fontSize: 14, color: colors.primaryDark },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8, color: colors.black },
  mais: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.black,
  },
  maisTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.white },
  carregando: { marginTop: 24 },
  lista: { paddingHorizontal: 20, gap: 14 },
  secao: { gap: 12 },
  vazio: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  vazioTexto: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  adicionar: {
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surface,
    ...shadow.card,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adicionarTexto: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.black },
})
