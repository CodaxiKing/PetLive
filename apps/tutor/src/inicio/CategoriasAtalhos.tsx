import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Tocavel } from '../components/Animacoes';
import { Linha, Lista, TONS, type Tom } from '../components/Design';
import { Icone, type NomeIcone } from '../components/Icone';
import { ATALHOS, type Grupo } from '../atalhos/lista';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

type Categoria = { grupo: Grupo | 'todos'; nome: string; icone: NomeIcone; tom: Tom };

// Os quadrados do Início: um por grupo de atalhos e o último abre a tela com todos.
const CATEGORIAS: Categoria[] = [
  { grupo: 'Saúde', nome: 'Saúde', icone: 'coracao', tom: 'saude' },
  { grupo: 'Dia a dia', nome: 'Dia a dia', icone: 'relogio', tom: 'dia' },
  { grupo: 'Passeios e lugares', nome: 'Lugares', icone: 'local', tom: 'azul' },
  { grupo: 'todos', nome: 'Todos', icone: 'grade', tom: 'neutro' },
];

/**
 * Categorias de atalhos em quadrados de cantos arredondados. Tocar num
 * quadrado abre logo abaixo a lista daquele grupo; tocar de novo fecha.
 */
export function CategoriasAtalhos({ petId }: { petId: string | null }) {
  const [aberta, setAberta] = useState<Grupo | null>(null);
  const categoria = CATEGORIAS.find((c) => c.grupo === aberta);

  return (
    <View style={estilos.bloco}>
      <View style={estilos.quadrados}>
        {CATEGORIAS.map((c) => {
          const ativa = c.grupo === aberta;
          return (
            <Tocavel
              key={c.nome}
              accessibilityRole="button"
              accessibilityLabel={c.grupo === 'todos' ? 'Todos os atalhos' : `Atalhos de ${c.nome}`}
              accessibilityState={c.grupo === 'todos' ? undefined : { expanded: ativa }}
              onPress={() => (c.grupo === 'todos' ? router.push('/atalhos') : setAberta(ativa ? null : c.grupo))}
              estiloExterno={estilos.celula}
              style={[estilos.quadrado, ativa && { backgroundColor: TONS[c.tom].fundo, borderColor: TONS[c.tom].texto }]}
            >
              <View style={[estilos.icone, { backgroundColor: ativa ? colors.white : TONS[c.tom].fundo }]}>
                <Icone nome={c.icone} size={20} cor={TONS[c.tom].texto} />
              </View>
              <Text style={[estilos.nome, ativa && { color: TONS[c.tom].texto }]} numberOfLines={1}>
                {c.nome}
              </Text>
            </Tocavel>
          );
        })}
      </View>

      {categoria && aberta ? (
        <Lista>
          {ATALHOS.filter((a) => a.grupo === aberta).map((a) => (
            <Linha
              key={a.nome}
              titulo={a.nome}
              sub={a.descricao}
              icone={a.icone}
              tom={categoria.tom}
              onPress={() => router.push(a.destino(petId))}
            />
          ))}
        </Lista>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 12 },
  quadrados: { flexDirection: 'row', gap: 10 },
  celula: { flex: 1 },
  quadrado: {
    aspectRatio: 1,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 6,
  },
  icone: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  nome: { fontFamily: fontFamily.bold, fontSize: 12, color: colors.black },
});
