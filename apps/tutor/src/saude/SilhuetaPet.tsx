import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Svg, { Circle, Ellipse, G, Path, Rect, Text as TextoSvg } from 'react-native-svg'
import { colors } from '../theme/colors'
import { MAPA, pontoDoToque, posicaoNoDesenho, silhueta, type EspecieMapa, type Forma, type Lado } from './corpoRegras'

const CORPO = colors.primary
const CORPO_ESCURO = '#74BEEB'

function desenhar(f: Forma, i: number) {
  if (f.t === 'elipse') return <Ellipse key={i} cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} fill={CORPO} />
  if (f.t === 'ret') return <Rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx={f.r} fill={CORPO} />
  if (f.t === 'caminho') return <Path key={i} d={f.d} fill={f.escuro ? CORPO_ESCURO : CORPO} />
  return <Path key={i} d={f.d} fill="none" stroke={CORPO} strokeWidth={f.espessura} strokeLinecap="round" />
}

export type PontoMapa = {
  id: string
  x: number
  y: number
  /** Número mostrado dentro do ponto (o mesmo da lista). */
  numero?: number
  /** Marcação resolvida: ponto apagado. */
  apagado?: boolean
}

type Props = {
  especie: EspecieMapa
  lado: Lado
  pontos: PontoMapa[]
  /** Toque na silhueta: devolve o ponto já na silhueta canônica. Sem ele o desenho é só para ver. */
  onTocar?: (ponto: { x: number; y: number }) => void
  /** Ponto em destaque (o que está sendo criado ou visto). */
  destaque?: { x: number; y: number } | null
  descricao: string
}

/**
 * Silhueta do pet de lado, com as marcações. O lado direito é o mesmo
 * desenho espelhado. Os pontos são numerados: a cor nunca é a única pista.
 */
export function SilhuetaPet({ especie, lado, pontos, onTocar, destaque, descricao }: Props) {
  const [largura, setLargura] = useState(0)
  const espelho = lado === 'direito' ? `translate(${MAPA.largura} 0) scale(-1 1)` : undefined
  const conteudo = (
    <Svg width="100%" height="100%" viewBox={`0 0 ${MAPA.largura} ${MAPA.altura}`}>
      <G transform={espelho}>{silhueta(especie).map(desenhar)}</G>
      {pontos.map((p) => {
        const pos = posicaoNoDesenho(p, lado)
        return (
          <G key={p.id} opacity={p.apagado ? 0.45 : 1}>
            <Circle cx={pos.x} cy={pos.y} r={9} fill={p.apagado ? colors.textMuted : colors.emergency} stroke={colors.white} strokeWidth={2} />
            {p.numero != null ? (
              <TextoSvg x={pos.x} y={pos.y + 4.2} fontSize={12} fontWeight="bold" fill={colors.white} textAnchor="middle">
                {p.numero}
              </TextoSvg>
            ) : null}
          </G>
        )
      })}
      {destaque ? (
        <G>
          <Circle cx={posicaoNoDesenho(destaque, lado).x} cy={posicaoNoDesenho(destaque, lado).y} r={15} fill="none" stroke={colors.black} strokeWidth={2} />
          <Circle cx={posicaoNoDesenho(destaque, lado).x} cy={posicaoNoDesenho(destaque, lado).y} r={5} fill={colors.black} />
        </G>
      ) : null}
    </Svg>
  )

  if (!onTocar) {
    return (
      <View style={estilos.quadro} accessible accessibilityRole="image" accessibilityLabel={descricao}>
        {conteudo}
      </View>
    )
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={descricao}
      accessibilityHint="Toque no lugar do corpo para marcar"
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      onPress={(e) => largura > 0 && onTocar(pontoDoToque(e.nativeEvent.locationX, e.nativeEvent.locationY, largura, lado))}
      style={estilos.quadro}
    >
      {/* O SVG não recebe o toque: a posição vem sempre do quadro inteiro. */}
      <View style={[StyleSheet.absoluteFill, estilos.semToque]}>
        {conteudo}
      </View>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  semToque: { pointerEvents: 'none' },
  quadro: { width: '100%', aspectRatio: MAPA.largura / MAPA.altura, backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden' },
})
