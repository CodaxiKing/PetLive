import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Surgir, Tocavel } from '../src/components/Animacoes';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Icone, type NomeIcone } from '../src/components/Icone';
import { usePets } from '../src/pets/PetsProvider';
import { colors } from '../src/theme/colors';
import { shadow } from '../src/theme/tokens';
import { fontFamily } from '../src/theme/typography';

type Grupo = 'Saúde' | 'Dia a dia' | 'Passeios e lugares';
type Atalho = { grupo?: Grupo; nome: string; descricao: string; fundo: string; icone: NomeIcone; cor?: string; claro?: boolean; destino: (petId: string | null) => Href };

/**
 * Todos os atalhos (protótipo TodosAtalhos, BUSINESS.md 5.43), agrupados por
 * assunto para o tutor achar sem ler a lista toda. Os de fases futuras só
 * entram quando a implementação estiver disponível.
 */
const GRUPOS: Grupo[] = ['Saúde', 'Dia a dia', 'Passeios e lugares'];

const ATALHOS: Atalho[] = [
  // Cores com significado (prototipo/paleta.json): rosa saúde, lilás rotina, azul lugares e compras, SOS em vermelho.
  { nome: 'SOS', descricao: 'Clínica 24 h e primeiros socorros', fundo: colors.emergency, icone: 'cruz', cor: colors.emergency, claro: true, destino: () => '/sos' },
  { grupo: 'Passeios e lugares', nome: 'Adoção', descricao: 'Conheça pets de ONGs verificadas', fundo: colors.primarySurface, icone: 'pata', destino: () => '/adocao' },
  { grupo: 'Passeios e lugares', nome: 'Lugares', descricao: 'Clínicas, petshops e mais', fundo: colors.primarySurface, icone: 'local', destino: () => '/mapa' },
  { grupo: 'Saúde', nome: 'Calculadoras', descricao: 'Ração, idade e peso', fundo: colors.healthSurface, icone: 'calculadora', destino: () => '/ferramentas/calculadoras' },
  { grupo: 'Saúde', nome: 'Academy', descricao: 'Artigos para cuidar melhor, sem internet também', fundo: colors.primarySurface, icone: 'livro', destino: (petId) => (petId ? { pathname: '/academy', params: { pet: petId } } : '/academy') },
  { grupo: 'Dia a dia', nome: 'Posso dar isso?', descricao: 'Alimentos seguros e tóxicos', fundo: colors.warningSurface, icone: 'tigela', destino: (petId) => (petId ? { pathname: '/alimentacao/consultor', params: { pet: petId } } : '/alimentacao/consultor') },
  { grupo: 'Saúde', nome: 'Ele precisa de clínica?', descricao: 'Triagem de urgência do SOS', fundo: colors.dangerSurface, icone: 'alerta', destino: () => '/sos/triagem' },
  {
    grupo: 'Dia a dia',
    nome: 'Cuidados de hoje',
    descricao: 'O que fazer hoje e o que já foi feito',
    fundo: colors.premiumSurface,
    icone: 'check',
    destino: (petId) => (petId ? { pathname: '/cuidados', params: { petId } } : '/pet/novo'),
  },
  { grupo: 'Dia a dia', nome: 'Rotina', descricao: 'Banho, tosa, unhas, dentes e vermífugo', fundo: colors.premiumSurface, icone: 'relogio', destino: () => '/lembretes/rotina' },
  { grupo: 'Dia a dia', nome: 'Lembretes', descricao: 'Doses e consultas', fundo: colors.premiumSurface, icone: 'sino', destino: () => '/lembretes' },
  {
    grupo: 'Saúde',
    nome: 'Medicamentos',
    descricao: 'Remédios em andamento',
    fundo: colors.healthSurface,
    icone: 'capsula',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/medicamentos', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Minha Saúde',
    descricao: 'Condições em acompanhamento',
    fundo: colors.healthSurface,
    icone: 'coracao',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/saude', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Jornadas',
    descricao: 'Filhote, recém-adotado, adulto, gestação e pós-operatório',
    fundo: colors.premiumSurface,
    icone: 'bandeira',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/jornadas', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Atividades',
    descricao: 'Passeios, brincadeiras e meta do dia',
    fundo: colors.premiumSurface,
    icone: 'pata',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/atividades', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Comportamento',
    descricao: 'Diário, adestramento e socialização',
    fundo: colors.premiumSurface,
    icone: 'coracao',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/comportamento', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Condição corporal',
    descricao: 'Escore de 1 a 9 com guia visual',
    fundo: colors.healthSurface,
    icone: 'balanca',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/escore', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Alimentação',
    descricao: 'Refeições do dia, ração e o que não pode comer',
    fundo: colors.warningSurface,
    icone: 'pata',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/alimentacao', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Mapa corporal',
    descricao: 'Feridas, nódulos e fotos da evolução',
    fundo: colors.healthSurface,
    icone: 'pata',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/corpo', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Relatório veterinário',
    descricao: 'PDF para levar à consulta',
    fundo: colors.primarySurface,
    icone: 'lapis',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/relatorio', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Suplementos',
    descricao: 'Doses, estoque e reposição',
    fundo: colors.premiumSurface,
    icone: 'frasco',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/suplementos', params: { id: petId } } : '/pet/novo'),
  },
  { grupo: 'Passeios e lugares', nome: 'Pet friendly', descricao: 'Onde o pet pode ir', fundo: colors.primarySurface, icone: 'pata', destino: () => '/mapa/pet-friendly' },
  {
    grupo: 'Saúde',
    nome: 'Carteirinha',
    descricao: 'Vacinas, remédios e mais',
    fundo: colors.healthSurface,
    icone: 'carteirinha',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/carteirinha', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Passeios e lugares',
    nome: 'Viagem',
    descricao: 'Checklist de carro ou avião',
    fundo: colors.premiumSurface,
    icone: 'carro',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/viagem', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Retrospectiva',
    descricao: 'O ano do pet para compartilhar',
    fundo: colors.premiumSurface,
    icone: 'coracao',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/retrospectiva', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Diário de saúde',
    descricao: 'Como o pet está hoje',
    fundo: colors.healthSurface,
    icone: 'diario',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/diario', params: { id: petId } } : '/pet/novo'),
  },
  { grupo: 'Dia a dia', nome: 'Fogos e trovão', descricao: 'Dicas e modo calmo', fundo: colors.premiumSurface, icone: 'alerta', destino: () => '/cuidados/fogos' },
  { grupo: 'Dia a dia', nome: 'Despesas', descricao: 'Quanto você gasta por mês', fundo: colors.primarySurface, icone: 'sacola', destino: () => '/despesas' },
  { grupo: 'Passeios e lugares', nome: 'Passeios', descricao: 'Gravar com GPS, pausar e finalizar', fundo: colors.premiumSurface, icone: 'pata', destino: () => '/passeios' },
];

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
      <HeroiOnda titulo="Atalhos" />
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
  cartao: { borderRadius: 24, padding: 16, gap: 12, minHeight: 124, backgroundColor: colors.surface, ...shadow.card },
  cartaoSos: { backgroundColor: colors.emergency, flexDirection: 'row', alignItems: 'center', minHeight: 0 },
  icone: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nome: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  descricao: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 16, color: colors.textMuted, marginTop: 2 },
  textoClaro: { color: colors.white },
});
