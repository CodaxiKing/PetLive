import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Deslizar } from '../components/Animacoes';
import { ligarPara } from './acoes';
import { ImagemLugar } from './ImagemLugar';
import { categoriasDoLugar, formatarDistancia, resumoStatus, type CategoriaLugar, type Lugar } from './lugares';
import { useFotosLugares } from './useFotosLugares';
import { Icone } from '../components/Icone';
import { colors } from '../theme/colors';
import { radius, shadow, spacing } from '../theme/tokens';
import { fontFamily, typography } from '../theme/typography';

type Props = { lugar: Lugar; nomes: Record<CategoriaLugar, string>; onRota: () => void; rodape: number };

/** Cartão do lugar tocado no mapa: resumo, ligar, rota e atalho para a ficha. */
export function FichaMapa({ lugar, nomes, onRota, rodape }: Props) {
  const foto = useFotosLugares([lugar.id])[lugar.id]?.mini;
  // "Petshop · Banho e tosa": todos os ramos do mesmo comércio.
  const ramos = categoriasDoLugar(lugar).map((c) => nomes[c]).join(' · ');

  return (
    <Deslizar key={lugar.id} style={[estilos.ficha, { marginBottom: rodape }]}>
      <Pressable
        onPress={() =>
          lugar.id.startsWith('loja:')
            ? router.push({ pathname: '/loja/[id]', params: { id: lugar.id.slice(5) } })
            : router.push({ pathname: '/lugar', params: { id: lugar.id, categoria: lugar.categoria } })
        }
        accessibilityRole="button"
        accessibilityLabel={`Abrir ficha de ${lugar.nome}`}
      >
        <View style={estilos.fichaTopo}>
          <View style={estilos.fichaFoto}>
            <View style={estilos.fichaFotoMiolo}>
              <ImagemLugar categoria={lugar.categoria} tamanho={50} foto={foto} />
            </View>
          </View>
          <View style={estilos.fichaTexto}>
            <Text style={estilos.fichaNome} numberOfLines={1}>
              {lugar.nome}
            </Text>
            <Text style={estilos.fichaLinha} numberOfLines={1}>
              {[
                ramos,
                formatarDistancia(lugar.distancia_km),
                lugar.nota ? `${lugar.nota.toFixed(1).replace('.', ',')} ★` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Icone nome="seta" size={20} espessura={2} />
        </View>

        <View style={estilos.fichaSelinhas}>
          {lugar.aberto_24h || lugar.aberto_agora ? (
            <View style={[estilos.selinha, { backgroundColor: colors.successSurface }]}>
              <Text style={[estilos.selinhaTexto, { color: colors.successText }]}>{resumoStatus(lugar)}</Text>
            </View>
          ) : null}
          <View style={[estilos.selinha, { backgroundColor: colors.premiumSurface }]}>
            <Text style={[estilos.selinhaTexto, { color: colors.premiumText }]}>
              {ramos}
            </Text>
          </View>
        </View>
      </Pressable>

      <View style={estilos.fichaAcoes}>
        {lugar.telefone && (
          <Pressable
            onPress={() => {
              ligarPara(lugar.telefone ?? '').catch(() => undefined);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Ligar para ${lugar.nome}`}
            style={estilos.ligar}
          >
            <Icone nome="telefone" size={24} espessura={2.2} />
          </Pressable>
        )}

        <Pressable
          onPress={onRota}
          accessibilityRole="button"
          accessibilityLabel={`Traçar rota até ${lugar.nome}`}
          style={estilos.rota}
        >
          <Icone nome="rota" size={20} cor={colors.white} espessura={2.2} />
          <Text style={estilos.rotaTexto}>Traçar rota</Text>
        </Pressable>
      </View>
    </Deslizar>
  );
}

const estilos = StyleSheet.create({
  ficha: {
    marginHorizontal: 20,
    marginTop: 12,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 16,
    gap: 12,
    ...shadow.card,
  },
  fichaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flexShrink: 0,
  },
  fichaFoto: {
    width: 56,
    height: 56,
    borderRadius: 28,
    padding: 3,
    backgroundColor: colors.primary,
    flexShrink: 0,
  },
  fichaFotoMiolo: {
    width: 50,
    height: 50,
    borderRadius: 25,
    overflow: 'hidden',
  },
  fichaTexto: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  fichaNome: {
    ...typography.h3,
    fontFamily: fontFamily.bold,
    color: colors.black,
  },
  fichaLinha: {
    ...typography.caption,
    color: colors.textMuted,
  },
  fichaSelinhas: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  selinha: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  selinhaTexto: {
    ...typography.captionMedium,
    fontSize: 13,
  },
  fichaAcoes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  ligar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rota: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.black,
    borderRadius: radius.pill,
    height: 56,
  },
  rotaTexto: {
    ...typography.bodyMedium,
    fontFamily: fontFamily.bold,
    color: colors.white,
  },
});
