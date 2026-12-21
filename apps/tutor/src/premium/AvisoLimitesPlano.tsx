import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import type { LimitesPlano } from './limites';
import { limiteCadastroAtingido, motivoSomenteLeitura } from './limites';
import { irParaPremium } from './convite';

export function AvisoLimitesPlano({ limites, petId }: { limites: LimitesPlano | null; petId?: string }) {
  if (petId && limites?.permissoes?.[petId] === 'ver') {
    return <View style={s.aviso}>
      <Text style={s.titulo}>Você só vê este pet</Text>
      <Text style={s.texto}>{motivoSomenteLeitura(limites, petId)}</Text>
    </View>;
  }
  if (!limites?.ativos || (petId && !limites.petsSomenteLeitura.includes(petId))) return null;
  return <View style={s.aviso}>
    <Text style={s.titulo}>{petId ? 'Este pet está somente em leitura' : 'Limites do seu plano'}</Text>
    <Text style={s.texto}>{petId ? 'Você continua vendo os dados e o histórico. Novos registros e edições estão limitados pelo plano atual. Nenhum dado foi apagado.' :
      `Seu plano permite editar ${limites.petsLimite ?? 'todos os'} pets. ${limites.petsSomenteLeitura.length ? 'Os demais continuam disponíveis para consulta.' : 'Seu histórico continua disponível.'}`}</Text>
    {!petId && limiteCadastroAtingido(limites) ? <Text style={s.texto}>O limite de cadastro foi atingido. Seus pets e históricos continuam disponíveis.</Text> : null}
    {petId || limiteCadastroAtingido(limites) || limites.petsSomenteLeitura.length ? (
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => irParaPremium(petId ? 'pet_leitura' : 'pet')} style={s.acao}>
        <Text style={s.link}>{petId ? 'Voltar a editar com o Premium' : 'Ter vários pets com o Premium'}</Text>
      </Pressable>
    ) : null}
  </View>;
}
const s = StyleSheet.create({ aviso: { backgroundColor: colors.warningSurface, padding: 16, borderRadius: 20, gap: 6 }, titulo: { ...typography.h3, color: colors.warningText }, texto: { ...typography.small, color: colors.warningText }, acao: { alignSelf: 'flex-start', paddingVertical: 6 }, link: { ...typography.small, fontWeight: '700', color: colors.warningText, textDecorationLine: 'underline' } });
