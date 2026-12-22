import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Surgir, Tocavel } from '../src/components/Animacoes';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Icone } from '../src/components/Icone';
import { ATALHOS, GRUPOS, type Atalho } from '../src/atalhos/lista';
import { usePets } from '../src/pets/PetsProvider';
import { colors } from '../src/theme/colors';
import { fontFamily } from '../src/theme/typography';

function Cartao({ atalho, indice, petId }: { atalho: Atalho; indice: number; petId: string | null }) {
  return (
    <Surgir indice={Math.min(indice, 5)} style={atalho.claro ? estilos.celulaLarga : estilos.celula}>
      <Tocavel
        accessibilityRole="button"
        accessibilityLabel={`${atalho.nome}: ${atalho.descricao}`}
        onPress={() => router.push(atalho.destino(petId))}
        style={[estilos.cartao, atalho.claro && estilos.cartaoSos]}
      >
        <View style={[estilos.icone, { backgroundColor: atalho.claro ? 'rgba(255,255,255,0.18)' : atalho.fundo }]}>
          <Icone nome={atalho.icone} size={20} cor={atalho.claro ? colors.white : atalho.cor} espessura={atalho.cor ? 2.2 : 1.9} />
        </View>
        <View style={atalho.claro ? estilos.flex : undefined}>
          <Text style={[estilos.nome, atalho.claro && estilos.textoClaro]}>{atalho.nome}</Text>
          <Text style={[estilos.descricao, atalho.claro && estilos.textoClaro]}>{atalho.descricao}</Text>
        </View>
      </Tocavel>
    </Surgir>
  );
}

export default function TodosAtalhos() {
  const { petAtivo } = usePets();

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="grade" titulo="Atalhos" />
      <ScrollView contentContainerStyle={estilos.grade} showsVerticalScrollIndicator={false}>
        {ATALHOS.filter((a) => !a.grupo).map((atalho) => <Cartao key={atalho.nome} atalho={atalho} indice={0} petId={petAtivo?.id ?? null} />)}
        {GRUPOS.map((grupo) => (
          <View key={grupo} style={estilos.grupo}>
            <Text accessibilityRole="header" style={estilos.grupoTitulo}>{grupo}</Text>
            <View style={estilos.gradeGrupo}>
              {ATALHOS.filter((a) => a.grupo === grupo).map((atalho, i) => <Cartao key={atalho.nome} atalho={atalho} indice={i} petId={petAtivo?.id ?? null} />)}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  // Versão 2: cartões brancos com o ícone num quadrado colorido; o SOS ocupa a linha toda.
  grade: { gap: 18, paddingHorizontal: 20, paddingBottom: 120 },
  grupo: { gap: 10 },
  grupoTitulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  gradeGrupo: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  celula: { width: '48.4%' },
  celulaLarga: { width: '100%' },
  flex: { flex: 1 },
  cartao: { borderRadius: 22, padding: 16, gap: 12, minHeight: 124, backgroundColor: colors.surface },
  cartaoSos: { backgroundColor: colors.emergency, flexDirection: 'row', alignItems: 'center', minHeight: 0 },
  icone: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nome: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  descricao: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18, color: colors.textMuted, marginTop: 2 },
  textoClaro: { color: colors.white },
});
