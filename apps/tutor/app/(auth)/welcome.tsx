import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Surgir } from '../../src/components/Animacoes';
import { colors } from '../../src/theme/colors';
import { fontFamily, typography } from '../../src/theme/typography';

const FOTO = require('../../assets/fotos/boas-vindas.jpg');
const LOGO = require('../../assets/logo-petlive.png');

/** O que o app faz, em três páginas que o tutor passa com o dedo antes de criar a conta. */
const PAGINAS = [
  { titulo: 'A saúde do seu pet, sempre em dia', texto: 'Vacinas, remédios e lembretes que avisam na hora certa.' },
  { titulo: 'Emergência? Clínica 24 h em um toque', texto: 'SOS com a clínica aberta mais perto e primeiros socorros que funcionam sem internet.' },
  { titulo: 'A carteirinha pronta para o veterinário', texto: 'Vacinas, peso e remédios no celular, para mostrar ou enviar na consulta.' },
];

/**
 * Boas-vindas da versão 2 do protótipo (BoasVindas): foto de ponta a ponta,
 * o logo numa pílula no alto e uma folha branca com as três páginas do
 * convite e os botões. Começar e Já tenho conta ficam sempre à vista.
 * A foto é do Pexels (a mesma do site) e mostra uma tutora, não um usuário.
 */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [pagina, setPagina] = useState(0);
  const [largura, setLargura] = useState(0);

  return (
    <View style={estilos.tela}>
      <Image source={FOTO} resizeMode="cover" style={estilos.foto} accessibilityIgnoresInvertColors />
      <View style={[estilos.marca, { top: insets.top + 16 }]}>
        <Image source={LOGO} style={estilos.logo} accessibilityIgnoresInvertColors />
        <Text style={estilos.marcaTexto}>PetLive</Text>
      </View>

      <Surgir style={[estilos.folha, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <View style={estilos.indicadores} accessibilityLabel={`Página ${pagina + 1} de ${PAGINAS.length}`}>
          {PAGINAS.map((p, i) => (
            <View key={p.titulo} style={i === pagina ? [estilos.traco, estilos.tracoAtivo] : estilos.ponto} />
          ))}
        </View>

        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
          onMomentumScrollEnd={(e) => {
            if (largura > 0) setPagina(Math.min(PAGINAS.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / largura))));
          }}
          style={estilos.paginas}
        >
          {PAGINAS.map((p) => (
            <View key={p.titulo} style={[estilos.pagina, { width: largura }]}>
              <Text style={estilos.titulo} accessibilityRole="header">{p.titulo}</Text>
              <Text style={estilos.subtitulo}>{p.texto}</Text>
            </View>
          ))}
        </ScrollView>

        <BotaoPrimario titulo="Começar" onPress={() => router.push('/criar-conta')} estilo={estilos.botao} />
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/criar-conta?modo=entrar')}
          style={({ pressed }) => [estilos.entrar, pressed && { opacity: 0.6 }]}
        >
          <Text style={estilos.entrarTexto}>Já tenho conta</Text>
        </Pressable>
      </Surgir>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: colors.black,
    justifyContent: 'flex-end',
  },
  foto: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  marca: {
    position: 'absolute',
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingLeft: 8,
    paddingRight: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  logo: {
    width: 30,
    height: 30,
  },
  marcaTexto: {
    fontFamily: fontFamily.extraBold,
    fontSize: 16,
    letterSpacing: -0.2,
    color: colors.black,
  },
  folha: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 12,
  },
  indicadores: {
    flexDirection: 'row',
    gap: 6,
  },
  traco: {
    width: 26,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
  },
  tracoAtivo: {
    backgroundColor: colors.black,
  },
  ponto: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
  },
  paginas: { flexGrow: 0 },
  // As páginas ficam lado a lado e dividem a altura da mais alta: os botões não pulam.
  pagina: { gap: 12 },
  titulo: {
    ...typography.h1,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -1.2,
    color: colors.black,
  },
  subtitulo: {
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
  },
  botao: {
    marginTop: 8,
  },
  entrar: {
    alignSelf: 'center',
    paddingVertical: 8,
  },
  entrarTexto: {
    ...typography.button,
    fontFamily: fontFamily.bold,
    fontSize: 15,
    color: colors.black,
  },
});
