import { StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Tocavel } from '../components/Animacoes';
import { TONS, type Tom } from '../components/Design';
import { Icone, type NomeIcone } from '../components/Icone';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

type Acao = { nome: string; sub: string; icone: NomeIcone; tom: Tom; destino: Href };

/**
 * "Do que você precisa?": as quatro ações de saúde mais usadas em cartões grandes,
 * cada uma com uma frase dizendo o que acontece ao tocar. O resto fica em
 * "Ver tudo", na tela de atalhos.
 */
export function AcoesRapidas({ petId, diarioHoje }: { petId: string | null; diarioHoje: boolean | null }) {
  const doPet = (destino: (id: string) => Href): Href => (petId ? destino(petId) : '/pet/novo');
  const acoes: Acao[] = [
    { nome: 'Vacinas', sub: 'Ver a carteira', icone: 'vacina', tom: 'azul', destino: doPet((id) => ({ pathname: '/pet/[id]/carteirinha', params: { id } })) },
    { nome: 'Veterinário', sub: 'Achar perto de mim', icone: 'local', tom: 'saude', destino: '/mapa' },
    { nome: 'Remédios', sub: 'Doses e horários', icone: 'capsula', tom: 'roxo', destino: doPet((id) => ({ pathname: '/pet/[id]/medicamentos', params: { id } })) },
    {
      nome: 'Diário',
      sub: diarioHoje ? 'Ver o de hoje' : 'Anotar como foi o dia',
      icone: 'diario',
      tom: 'atencao',
      destino: doPet((id) =>
        diarioHoje === false ? { pathname: '/pet/[id]/diario/registro', params: { id } } : { pathname: '/pet/[id]/diario', params: { id } },
      ),
    },
  ];

  return (
    <View style={estilos.bloco}>
      <View style={estilos.cabeca}>
        <Text style={estilos.titulo} accessibilityRole="header">Do que você precisa?</Text>
        <Tocavel accessibilityRole="button" accessibilityLabel="Ver todos os atalhos" onPress={() => router.push('/atalhos')} style={estilos.verTudo}>
          <Text style={estilos.verTudoTexto}>Ver tudo</Text>
        </Tocavel>
      </View>
      <View style={estilos.grade}>
        {acoes.map((a) => (
          <Tocavel
            key={a.nome}
            accessibilityRole="button"
            accessibilityLabel={`${a.nome}. ${a.sub}`}
            onPress={() => router.push(a.destino)}
            estiloExterno={estilos.celula}
            style={[estilos.cartao, { backgroundColor: TONS[a.tom].fundo }]}
          >
            <Icone nome={a.icone} size={30} cor={TONS[a.tom].texto} />
            <View>
              <Text style={estilos.nome} numberOfLines={1}>{a.nome}</Text>
              <Text style={estilos.sub} numberOfLines={2}>{a.sub}</Text>
            </View>
          </Tocavel>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 10 },
  cabeca: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  titulo: { flex: 1, fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black },
  verTudo: { minHeight: 44, justifyContent: 'center' },
  verTudoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  celula: { flexBasis: '46%', flexGrow: 1 },
  cartao: { minHeight: 118, borderRadius: 24, padding: 16, justifyContent: 'space-between', gap: 12 },
  nome: { fontFamily: fontFamily.extraBold, fontSize: 17, lineHeight: 23, color: colors.black },
  sub: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 19, color: colors.black },
});
