import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Tocavel } from '../components/Animacoes';
import { Icone } from '../components/Icone';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';
import { fontFamily } from '../theme/typography';
import { passosFeitos, type Passo } from './primeirosPassos';

// Fica no aparelho: dispensar é uma preferência de tela, não um dado do pet.
const chave = (petId: string) => `petlive:passos-dispensados:${petId}`;

type Props = { petId: string; nomePet: string; passos: Passo[] };

/** Cartão do Início com os primeiros passos do pet e o progresso. */
export function PrimeirosPassos({ petId, nomePet, passos }: Props) {
  const router = useRouter();
  // O que foi lido vale só para o pet lido; enquanto lê (null), o cartão não pisca para quem já dispensou.
  const [lido, setLido] = useState<{ petId: string; dispensado: boolean } | null>(null);
  const dispensado = lido?.petId === petId ? lido.dispensado : null;

  useEffect(() => {
    let vivo = true;
    AsyncStorage.getItem(chave(petId)).then(
      (v) => { if (vivo) setLido({ petId, dispensado: v === '1' }); },
      () => { if (vivo) setLido({ petId, dispensado: false }); },
    );
    return () => { vivo = false; };
  }, [petId]);

  const feitos = passosFeitos(passos);
  if (dispensado !== false || feitos === passos.length) return null;

  function dispensar() {
    setLido({ petId, dispensado: true });
    AsyncStorage.setItem(chave(petId), '1').catch(() => undefined);
  }

  return (
    <View style={estilos.cartao}>
      <View style={estilos.topo}>
        <View style={estilos.flex}>
          <Text accessibilityRole="header" style={estilos.titulo}>Primeiros passos</Text>
          <Text style={estilos.sub}>{feitos} de {passos.length} feitos para cuidar de {nomePet}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Dispensar os primeiros passos" hitSlop={10} onPress={dispensar}>
          <Text style={estilos.dispensar}>Dispensar</Text>
        </Pressable>
      </View>
      <View style={estilos.barra} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: passos.length, now: feitos }}>
        <View style={[estilos.barraCheia, { width: `${(feitos / passos.length) * 100}%` }]} />
      </View>
      {passos.map((p) => (
        <Tocavel
          key={p.chave}
          accessibilityRole="button"
          accessibilityLabel={`${p.titulo}${p.feito ? ', feito' : `. ${p.sub}`}`}
          disabled={p.feito}
          onPress={() => router.push(p.destino)}
          style={estilos.linha}
        >
          <View style={[estilos.marca, p.feito && estilos.marcaFeita]}>
            {p.feito ? <Icone nome="check" size={14} cor={colors.successText} espessura={2.4} /> : null}
          </View>
          <View style={estilos.flex}>
            <Text style={[estilos.linhaTitulo, p.feito && estilos.linhaFeita]} numberOfLines={1}>{p.titulo}</Text>
            {p.feito ? null : <Text style={estilos.linhaSub} numberOfLines={1}>{p.sub}</Text>}
          </View>
          {p.feito ? null : <Icone nome="seta" size={18} cor={colors.textMuted} />}
        </Tocavel>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 12, ...shadow.card },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titulo: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted, marginTop: 1 },
  dispensar: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.textMuted },
  barra: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  barraCheia: { height: 6, borderRadius: 3, backgroundColor: colors.successText },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  marca: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  marcaFeita: { borderColor: colors.successSurface, backgroundColor: colors.successSurface },
  linhaTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  linhaFeita: { color: colors.textMuted, textDecorationLine: 'line-through' },
  linhaSub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted, marginTop: 1 },
});
