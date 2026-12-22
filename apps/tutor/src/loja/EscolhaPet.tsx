import { PILULA } from '../components/Design'
import { ScrollView, StyleSheet, Text } from 'react-native'
import { Tocavel } from '../components/Animacoes'
import { AvatarPet } from '../pets/AvatarPet'
import type { Pet } from '../pets/types'

/** Fileira de pets para escolher em quem vai a reserva. */
export function EscolhaPet({ pets, selecionado, onEscolher }: { pets: Pet[]; selecionado: string | null; onEscolher: (id: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.linha}>
      {pets.map((p) => (
        <Tocavel key={p.id} accessibilityRole="radio" accessibilityState={{ selected: p.id === selecionado }} onPress={() => onEscolher(p.id)} style={[estilos.pet, p.id === selecionado && estilos.ativo]}>
          <AvatarPet especie={p.especie} foto={p.foto_url} size={30} />
          <Text style={[estilos.texto, p.id === selecionado && estilos.claro]}>{p.nome}</Text>
        </Tocavel>
      ))}
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  linha: { gap: 8 },
  pet: { ...PILULA.base, paddingLeft: 5, gap: 8 },
  ativo: PILULA.ativa,
  texto: PILULA.texto,
  claro: PILULA.textoAtivo,
})
