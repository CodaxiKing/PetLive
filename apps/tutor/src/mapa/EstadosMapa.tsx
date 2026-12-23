import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AcaoEstado, CartaoEstadoMapa } from './CartaoEstadoMapa';
import { ehCategoria } from './categorias';
import type { EstadoMapa } from './estadoDoMapa';
import { haQuanto, NOME_NO_PLURAL, RAIO_AMPLO_KM, type Filtro } from './filtros';
import type { CategoriaLugar } from './lugares';
import { Icone } from '../components/Icone';
import { colors } from '../theme/colors';
import { fontFamily } from '../theme/typography';

type Props = {
  estado: EstadoMapa;
  erro: string | null;
  semRede: { desde: Date | null } | null;
  permissao: string;
  categoria: Filtro;
  plurais: Record<CategoriaLugar, string>;
  buscaAtiva: string;
  raioKm: number;
  /** Altura do topo da tela, para o cartão não ficar por baixo dele. */
  alturaTopo: number;
  onTentar: () => void;
  onPermitir: () => void;
  onBuscarRegiao: () => void;
  onLimpar: () => void;
  onAmpliar: () => void;
};

/** Estados do mapa (BUSINESS.md 5.43): falha, sem internet, sem localização e sem resultados. */
export function EstadosMapa({ estado, erro, semRede, permissao, categoria, plurais, buscaAtiva, raioKm, alturaTopo, onTentar, onPermitir, onBuscarRegiao, onLimpar, onAmpliar }: Props) {
  if (estado === 'erro') {
    return (
      <CartaoEstadoMapa icone="local" fundoIcone={colors.primarySurface} titulo="Não foi possível carregar" sub="A consulta de lugares falhou" texto={erro ?? ''} topoMinimo={alturaTopo + 28}>
        <AcaoEstado rotulo="Tentar novamente" onPress={onTentar} />
        <AcaoEstado rotulo="Abrir o SOS" tipo="link" onPress={() => router.push('/sos')} />
      </CartaoEstadoMapa>
    );
  }
  if (estado === 'sem_rede' && semRede) {
    return (
      <CartaoEstadoMapa
        topoMinimo={alturaTopo + 80}
        icone="semRede"
        fundoIcone={colors.warningSurface}
        titulo="Você está sem internet"
        sub={semRede.desde ? `Atualizado ${haQuanto(semRede.desde)}` : 'Nenhum lugar guardado ainda'}
        texto={semRede.desde ? 'Exibindo a consulta guardada desta região e destes filtros. Os dados podem estar desatualizados. Busca e rotas precisam de internet.' : 'Ainda não há uma cópia desta região com estes filtros. Conecte-se à internet para carregar os lugares. Favoritos não são substituídos por outros resultados.'}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/sos/primeiros-socorros')}
          style={({ pressed }) => [estilos.atalhoSos, pressed && { opacity: 0.7 }]}
        >
          <View style={estilos.atalhoSosIcone}>
            <Icone nome="cruz" size={20} cor={colors.healthText} espessura={2.2} />
          </View>
          <View>
            <Text style={estilos.atalhoSosTitulo}>Primeiros socorros</Text>
            <Text style={estilos.atalhoSosSub}>Funciona sem internet</Text>
          </View>
        </Pressable>
        <AcaoEstado
          rotulo="Tentar de novo"
          onPress={onTentar}
        />
      </CartaoEstadoMapa>
    );
  }
  if (estado === 'sem_local') {
    return (
      <CartaoEstadoMapa
        topoMinimo={alturaTopo + 28}
        icone="local"
        fundoIcone={colors.primarySurface}
        titulo={permissao === 'negada' ? 'Ative a localização' : 'Não encontramos sua posição'}
        sub="Para mostrar o que há por perto"
        texto="O PetLive usa a sua posição só enquanto o mapa está aberto, para achar clínicas, petshops e lugares pet friendly perto de você."
      >
        <AcaoEstado rotulo={permissao === 'negada' ? 'Permitir localização' : 'Tentar localizar novamente'} onPress={onPermitir} />
        <AcaoEstado rotulo="Buscar por bairro ou região" tipo="secundaria" onPress={onBuscarRegiao} />
        <AcaoEstado rotulo="Emergência? Abrir o SOS" tipo="link" cor={colors.emergency} onPress={() => router.push('/sos')} />
      </CartaoEstadoMapa>
    );
  }
  if (categoria === 'salvos') {
    return (
      <CartaoEstadoMapa
        topoMinimo={alturaTopo + 28}
        icone="coracao"
        fundoIcone={colors.premiumSurface}
        titulo="Nenhum lugar salvo"
        sub="Seus favoritos aparecem aqui"
        texto="Toque no coração na ficha de um lugar para salvar."
      >
        <AcaoEstado rotulo="Ver lugares por perto" onPress={onLimpar} />
      </CartaoEstadoMapa>
    );
  }
  return (
    <CartaoEstadoMapa
      topoMinimo={alturaTopo + 28}
      icone="lupaMenos"
      fundoIcone={colors.premiumSurface}
      titulo="Nada por perto"
      sub={`Com estes filtros, em ${raioKm} km`}
      texto={`Não achamos ${ehCategoria(categoria) ? plurais[categoria].toLocaleLowerCase('pt-BR') : NOME_NO_PLURAL[categoria]}${buscaAtiva ? ` com "${buscaAtiva}"` : ''} perto de você. Tente um destes caminhos.`}
    >
      {raioKm < RAIO_AMPLO_KM ? (
        <AcaoEstado
          rotulo={`Aumentar a busca para ${RAIO_AMPLO_KM} km`}
          onPress={onAmpliar}
        />
      ) : null}
      {categoria !== 'todos' || buscaAtiva ? (
        <AcaoEstado rotulo="Limpar os filtros" tipo={raioKm < RAIO_AMPLO_KM ? 'secundaria' : 'principal'} onPress={onLimpar} />
      ) : null}
      <AcaoEstado rotulo="Ver lugares pet friendly por perto" tipo="link" onPress={() => router.push('/mapa/pet-friendly')} />
    </CartaoEstadoMapa>
  );
}

const estilos = StyleSheet.create({
  atalhoSos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.healthSurface,
    borderRadius: 22,
    padding: 10,
  },
  atalhoSosIcone: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  atalhoSosTitulo: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.black },
  atalhoSosSub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.healthText },
});
