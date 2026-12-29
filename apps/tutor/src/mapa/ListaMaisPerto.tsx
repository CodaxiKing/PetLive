import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Linha, Lista } from '../components/Design';
import { ICONE_CATEGORIA } from './filtros';
import { formatarDistancia, type CategoriaLugar, type Lugar } from './lugares';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

type Props = { lugares: Lugar[]; nomes: Record<CategoriaLugar, string>; onEscolher: (lugar: Lugar) => void; rodape: number };

/** Lista sob o mapa: os lugares da consulta, do mais perto ao mais longe. */
export function ListaMaisPerto({ lugares, nomes, onEscolher, rodape }: Props) {
  return (
    <View style={[estilos.lista, { marginBottom: rodape }]}>
      <View style={estilos.listaTopo}>
        <Text style={estilos.listaTitulo} accessibilityRole="header">Mais perto</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/mapa/pet-friendly')} style={estilos.listaLink}>
          <Text style={estilos.listaLinkTexto}>Pet friendly</Text>
        </Pressable>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={estilos.listaConteudo}>
        {lugares.length ? (
          <Lista>
            {lugares.map((l) => (
              <Linha
                key={l.id}
                icone={ICONE_CATEGORIA[l.categoria]}
                tom={l.categoria === 'clinica' ? 'perigo' : 'azul'}
                titulo={l.nome}
                sub={[nomes[l.categoria], formatarDistancia(l.distancia_km), l.aberto_24h ? 'Aberto 24h' : null].filter(Boolean).join(' · ')}
                onPress={() => onEscolher(l)}
              />
            ))}
          </Lista>
        ) : null}
        <Lista>
          <Linha icone="pata" titulo="Achei um pet" sub="Avise quem está procurando" onPress={() => router.push('/achei')} />
        </Lista>
        {/* ODbL: crédito dos lugares de dados abertos, fora do mapa do Google. */}
        {lugares.some((l) => l.fonte === 'osm' || l.fonte === 'overture') ? (
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL('https://petlive.app/creditos').catch(() => undefined)}>
            <Text style={estilos.credito}>Lugares: © OpenStreetMap e Overture Maps</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { flex: 1, minHeight: 0, paddingHorizontal: 20, paddingTop: 6 },
  listaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listaTitulo: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black },
  listaLink: { minHeight: 44, justifyContent: 'center' },
  listaLinkTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  credito: { fontFamily: fontFamily.medium, fontSize: 12, textAlign: 'center', color: colors.textMuted },
  listaConteudo: { gap: 12, paddingBottom: 16 },
});
