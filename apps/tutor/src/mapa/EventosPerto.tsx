import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { dataHoraEvento, TIPO_EVENTO, type EventoMapa } from './eventos';
import type { PeriodoEventos } from './useEventosPerto';
import { colors } from '../theme/colors';
import { radius, shadow, spacing } from '../theme/tokens';
import { fontFamily, typography } from '../theme/typography';

type Props = {
  eventos: EventoMapa[];
  carregando: boolean;
  erro: string | null;
  raioKm: number;
  periodo: PeriodoEventos;
  onPeriodo: (valor: PeriodoEventos) => void;
  tipo: EventoMapa['tipo'] | null;
  onTipo: (valor: EventoMapa['tipo'] | null) => void;
  /** Sem GPS e sem bairro escolhido: a lista é do Rio de Janeiro. */
  semRegiao: boolean;
  onTentar: () => void;
  rodape: number;
};

/** Aba Eventos do mapa: período, tipo e a lista do que acontece por perto. */
export function EventosPerto({ eventos, carregando, erro, raioKm, periodo, onPeriodo, tipo, onTipo, semRegiao, onTentar, rodape }: Props) {
  return (
    <View style={[estilos.listaEventos, { marginBottom: rodape }]}>
      <View style={estilos.eventosCabecalho}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.eventosTitulo}>Eventos por perto</Text>
          {semRegiao ? <Text style={estilos.eventosSub}>Rio de Janeiro · busque um bairro para mudar</Text> : null}
          <Text style={estilos.eventosSub}>{periodo === 'hoje' ? 'Hoje' : periodo === 'semana' ? 'Esta semana' : 'Próximos 30 dias'} · até {raioKm} km</Text>
        </View>
        <View style={estilos.acoesEventosTopo}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/eventos/meus')} style={estilos.meusEventosBotao}>
            <Text style={estilos.meusEventosTexto}>Meus</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/eventos/novo')} style={estilos.criarEvento}>
            <Text style={estilos.criarEventoTexto}>Criar</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.filtrosEvento}>
        {([{ valor: 'hoje', rotulo: 'Hoje' }, { valor: 'semana', rotulo: 'Esta semana' }, { valor: 'mes', rotulo: '30 dias' }] as const).map((item) => <Pressable key={item.valor} accessibilityRole="button" accessibilityState={{ selected: periodo === item.valor }} onPress={() => onPeriodo(item.valor)} style={[estilos.filtroEvento, periodo === item.valor && estilos.filtroEventoAtivo]}><Text style={[estilos.filtroEventoTexto, periodo === item.valor && estilos.filtroEventoTextoAtivo]}>{item.rotulo}</Text></Pressable>)}
        <View style={estilos.separadorFiltro} />
        {([null, ...Object.keys(TIPO_EVENTO)] as (EventoMapa['tipo'] | null)[]).map((valor) => <Pressable key={valor ?? 'todos'} accessibilityRole="button" accessibilityState={{ selected: tipo === valor }} onPress={() => onTipo(valor)} style={[estilos.filtroEvento, (tipo === valor) && estilos.filtroEventoAtivo]}><Text style={[estilos.filtroEventoTexto, tipo === valor && estilos.filtroEventoTextoAtivo]}>{valor ? TIPO_EVENTO[valor] : 'Todos os tipos'}</Text></Pressable>)}
      </ScrollView>
      {carregando ? <ActivityIndicator accessibilityLabel="Carregando eventos" color={colors.primaryDeep} /> : erro ? <View style={estilos.eventosVazio}><Text accessibilityRole="alert" style={estilos.eventosVazioTexto}>{erro}</Text><Pressable accessibilityRole="button" onPress={() => onTentar()}><Text style={estilos.eventosVazioAcao}>Tentar novamente</Text></Pressable></View> : eventos.length === 0 ? (
        <View style={estilos.eventosVazio}>
          <Text style={estilos.eventosVazioTitulo}>Nenhum evento por perto</Text>
          <Text style={estilos.eventosVazioTexto}>Você pode criar um evento pet. Ele passa por análise antes de aparecer no mapa.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/eventos/novo')}>
            <Text style={estilos.eventosVazioAcao}>Criar evento</Text>
          </Pressable>
        </View>
      ) : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={estilos.eventosListaInterna}>
        {eventos.map((evento) => {
          return (
            <View key={evento.id} style={estilos.eventoCard}>
              <View style={estilos.eventoEtiquetas}>
                <Text style={estilos.eventoTipo}>{TIPO_EVENTO[evento.tipo]}</Text>
                <Text style={estilos.eventoPreco}>{evento.gratuito ? 'Gratuito' : `R$ ${((evento.preco_centavos ?? 0) / 100).toFixed(2).replace('.', ',')}`}</Text>
              </View>
              <Text style={estilos.eventoTitulo}>{evento.titulo}</Text>
              <Text style={estilos.eventoData}>{dataHoraEvento(evento.inicio_em, evento.fim_em)}</Text>
              <Text style={estilos.eventoLocal}>{evento.local_nome}{evento.distancia_km === null ? '' : ` · ${evento.distancia_km.toFixed(1).replace('.', ',')} km`}</Text>
              <Text style={estilos.eventoDescricao} numberOfLines={3}>{evento.descricao}</Text>
              <View style={estilos.eventoRodape}>
                <Text style={estilos.eventoConfirmados}>{evento.confirmados} confirmados{evento.vagas === null ? '' : ` · ${Math.max(0, evento.vagas - evento.confirmados)} vagas`}</Text>
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/eventos/[id]', params: { id: evento.id } })} style={estilos.presencaBotao}>
                  <Text style={estilos.presencaTexto}>Ver evento</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>}
    </View>
  );
}

const estilos = StyleSheet.create({
  listaEventos: { flex: 2, minHeight: 0, paddingHorizontal: 20, paddingTop: 12 },
  filtrosEvento: { alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.md },
  filtroEvento: { minHeight: 44, justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, paddingHorizontal: 16 },
  filtroEventoAtivo: { backgroundColor: colors.black, borderColor: colors.black },
  filtroEventoTexto: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black },
  filtroEventoTextoAtivo: { color: colors.white },
  separadorFiltro: { width: 1, height: 24, backgroundColor: colors.border, marginHorizontal: spacing.xs },
  eventosCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  eventosTitulo: { ...typography.h3, fontFamily: fontFamily.bold, color: colors.black },
  eventosSub: { ...typography.caption, color: colors.textMuted },
  criarEvento: { backgroundColor: colors.black, borderRadius: radius.pill, paddingHorizontal: spacing.lg, minHeight: 44, justifyContent: 'center' },
  criarEventoTexto: { ...typography.captionMedium, color: colors.white },
  acoesEventosTopo: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  meusEventosBotao: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.pill, paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center', backgroundColor: colors.surface },
  meusEventosTexto: { ...typography.captionMedium, color: colors.text },
  eventosVazio: { backgroundColor: colors.surface, padding: spacing.xl, borderRadius: radius.xl, gap: spacing.sm, ...shadow.card },
  eventosVazioTitulo: { ...typography.bodyMedium, fontFamily: fontFamily.bold, color: colors.black },
  eventosVazioTexto: { ...typography.caption, color: colors.textMuted },
  eventosVazioAcao: { ...typography.captionMedium, color: colors.primaryDeep, paddingTop: spacing.xs },
  eventosListaInterna: { gap: spacing.md, paddingBottom: spacing.xxxl },
  eventoCard: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radius.xl, gap: spacing.sm, ...shadow.card },
  eventoEtiquetas: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eventoTipo: { ...typography.captionMedium, color: colors.primaryDeep },
  eventoPreco: { ...typography.captionMedium, color: colors.successText },
  eventoTitulo: { ...typography.bodyMedium, fontFamily: fontFamily.bold, color: colors.black },
  eventoData: { ...typography.captionMedium, color: colors.text },
  eventoLocal: { ...typography.caption, color: colors.textMuted },
  eventoDescricao: { ...typography.caption, color: colors.text },
  eventoRodape: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.xs },
  eventoConfirmados: { ...typography.caption, color: colors.textMuted, flex: 1 },
  presencaBotao: { backgroundColor: colors.black, borderRadius: radius.pill, paddingHorizontal: spacing.lg, minHeight: 44, justifyContent: 'center' },
  presencaTexto: { ...typography.captionMedium, color: colors.white },
});
