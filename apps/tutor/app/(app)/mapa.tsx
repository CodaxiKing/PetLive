import { Linha, Lista } from '../../src/components/Design';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { ligarPara } from '../../src/mapa/acoes';
import { Deslizar } from '../../src/components/Animacoes';
import { Icone, type NomeIcone } from '../../src/components/Icone';
import { ehErroDeRede } from '../../src/lib/cacheOffline';
import { useAuth } from '../../src/auth/AuthProvider';
import { guardarMapa, lerMapa } from '../../src/mapa/cacheMapa';
import { acharEndereco } from '../../src/mapa/geocodificar';
import { AcaoEstado, CartaoEstadoMapa } from '../../src/mapa/CartaoEstadoMapa';
import { lugaresSalvos } from '../../src/mapa/favoritos';
import { distanciaKm, reunirLugares } from '../../src/mapa/descoberta';
import { FolhaRota } from '../../src/mapa/FolhaRota';
import { ImagemLugar } from '../../src/mapa/ImagemLugar';
import { useFotosLugares } from '../../src/mapa/useFotosLugares';
import { MapaLugares, type ControleMapa } from '../../src/mapa/MapaLugares';
import {
  buscarLugares,
  buscarPetFriendly,
  CENTRO_PADRAO,
  formatarDistancia,
  categoriasDoLugar,
  resumoStatus,
  type CategoriaLugar,
  type Lugar,
} from '../../src/mapa/lugares';
import { useLocalizacao } from '../../src/mapa/useLocalizacao';
import { useCategoriasMapa } from '../../src/mapa/useCategoriasMapa';
import { ehCategoria } from '../../src/mapa/categorias';
import { dataHoraEvento, eventosPorPerto, TIPO_EVENTO, type EventoMapa } from '../../src/mapa/eventos';
import { colors } from '../../src/theme/colors';
import { radius, shadow, spacing } from '../../src/theme/tokens';
import { fontFamily, typography } from '../../src/theme/typography';
import { textoDeErro } from '../../src/lib/erros';
import { lerFocoLoja } from '../../src/loja/lojasAba';

/** 'pet_friendly' chega da tela Pet friendly ("Ver no mapa"). */
type Filtro = 'todos' | CategoriaLugar | '24h' | 'salvos' | 'pet_friendly';

// Serviços mais usados primeiro; a faixa permite acessar os demais filtros.
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'clinica', rotulo: 'Clínicas' },
  { valor: 'petshop', rotulo: 'Petshops' },
  { valor: 'banho_tosa', rotulo: 'Banho e tosa' },
  { valor: 'creche', rotulo: 'Creches' },
  { valor: 'hotelzinho', rotulo: 'Hotelzinhos' },
  { valor: '24h', rotulo: '24 h' },
  { valor: 'salvos', rotulo: 'Salvos' },
];

const ICONE_CATEGORIA: Record<CategoriaLugar, NomeIcone> = {
  clinica: 'cruz',
  banho_tosa: 'gota',
  petshop: 'loja',
  creche: 'casa',
  hotelzinho: 'cama',
  parque: 'passeio',
  praia: 'sol',
  restaurante: 'tigela',
  hotel: 'predio',
};

const FILTROS_DE_ATALHO: Filtro[] = [...FILTROS.map((f) => f.valor), 'pet_friendly'];

/** Para o cartão "Nada por perto": "Não achamos creches perto de você." */
const NOME_NO_PLURAL: Record<Filtro, string> = {
  todos: 'lugares pet',
  clinica: 'clínicas',
  petshop: 'petshops',
  banho_tosa: 'lugares de banho e tosa',
  creche: 'creches',
  hotelzinho: 'hotelzinhos',
  '24h': 'clínicas abertas 24 h',
  salvos: 'lugares salvos',
  pet_friendly: 'lugares pet friendly',
  parque: 'parques',
  praia: 'praias',
  restaurante: 'restaurantes',
  hotel: 'hotéis',
};

/** Raio do mapa (protótipo: "em 3 km"); o cartão sem resultados oferece 10 km. */
const RAIO_PADRAO_KM = 3;
const RAIO_AMPLO_KM = 10;


/** "hoje", "ontem" ou "há 3 dias". */
function haQuanto(data: Date): string {
  const dias = Math.floor((Date.now() - data.getTime()) / 86_400_000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `há ${dias} dias`;
}

/**
 * Mapa (canvas "telas do app"): topo azul com busca e filtros, o mapa num
 * cartão e, embaixo, a lista do mais perto. Tocar num pin ou numa linha abre
 * o cartão do lugar com ligar, rota e atalho para a ficha.
 */
export default function Mapa() {
  const { nomes: rotulosCategoria, plurais } = useCategoriasMapa();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [alturaTopo, setAlturaTopo] = useState(200);
  const rodape = Math.max(insets.bottom, 20) + 64 + 12;
  // Atalhos do Início chegam como ?filtro=clinica|banho_tosa|petshop|24h; a escolha manual
  // dos chips passa a valer assim que o toque um.
  const parametros = useLocalSearchParams<{ filtro?: string; aba?: string; loja?: string; lat?: string; lng?: string; ts?: string }>();
  const { filtro, aba: abaInicial } = parametros;
  // Aba Lojas: "Ver no mapa" chega com a loja e o ponto dela.
  const chaveFoco = `${parametros.loja ?? ''}|${parametros.lat ?? ''}|${parametros.lng ?? ''}|${parametros.ts ?? ''}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const foco = useMemo(() => lerFocoLoja(parametros), [chaveFoco]);
  const [categoriaManual, setCategoriaManual] = useState<Filtro | null>(null);
  const filtroDoAtalho = FILTROS_DE_ATALHO.find((valor) => valor === filtro) ?? 'todos';
  const categoria: Filtro = categoriaManual ?? filtroDoAtalho;

  const { permissao, posicao, localizar, localizando } = useLocalizacao();

  const [busca, setBusca] = useState('');
  const [buscaAtiva, setBuscaAtiva] = useState('');
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroLugares, setErroLugares] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<Lugar | null>(null);
  const [rotaAberta, setRotaAberta] = useState(false);
  const [raioKm, setRaioKm] = useState(RAIO_PADRAO_KM);
  // Sem internet: mostra os últimos lugares vistos e quando foram atualizados.
  const [semRede, setSemRede] = useState<{ desde: Date | null } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  // Busca por bairro (sem GPS): o campo passa a mover o mapa até a região.
  const [modoRegiao, setModoRegiao] = useState(false);
  const [regiao, setRegiao] = useState<{ lat: number; lng: number } | null>(null);
  const [aba, setAba] = useState<'lugares' | 'eventos'>(abaInicial === 'eventos' ? 'eventos' : 'lugares');
  const [eventos, setEventos] = useState<EventoMapa[]>([]);
  const [carregandoEventos, setCarregandoEventos] = useState(false);
  const [erroEventos, setErroEventos] = useState<string | null>(null);
  const [filtroEvento, setFiltroEvento] = useState<'hoje' | 'semana' | 'mes'>('mes');
  const [tipoEvento, setTipoEvento] = useState<EventoMapa['tipo'] | null>(null);
  const campoBusca = useRef<TextInputInstance>(null);
  const mapaRef = useRef<ControleMapa>(null);
  // O toque no pin também chega ao mapa logo depois; sem isto o cartão
  // do lugar abria e fechava no mesmo toque.
  const tocouPin = useRef(false);
  // Enquanto o tutor não mexer no mapa, o cartão da loja focada fica aberto.
  const [segurarFoco, setSegurarFoco] = useState(false);
  const [focoVisto, setFocoVisto] = useState<string | null>(null);
  // Loja nova chegando da aba Lojas: ajusta o estado já neste render.
  if (foco && focoVisto !== chaveFoco) {
    setFocoVisto(chaveFoco);
    setSegurarFoco(true);
    setSelecionado(null);
    setAba('lugares');
    setRegiao({ lat: foco.lat, lng: foco.lng });
  }

  const centro = regiao ?? posicao ?? CENTRO_PADRAO;

  // Loja vinda da aba Lojas: é o lugar do PetLive ligado a ela ou o mesmo ponto;
  // se o mapa não a trouxer (raio, filtro), entra um pin só para ela.
  const lugarDaLoja = useMemo<Lugar | null>(() => {
    if (!foco) return null;
    return {
      id: `loja:${foco.lojaId}`,
      nome: foco.nome,
      categoria: foco.categoria,
      endereco: foco.endereco,
      telefone: foco.telefone,
      horario: null,
      website: null,
      lat: foco.lat,
      lng: foco.lng,
      aberto_24h: false,
      distancia_km: posicao ? distanciaKm(posicao, foco) : undefined,
    };
  }, [foco, posicao]);
  const lojaNoMapa = foco
    ? lugares.find((l) => foco.lugarId !== null && l.id === foco.lugarId) ??
      lugares.find((l) => distanciaKm(l, foco) < 0.03) ??
      null
    : null;
  const pinsLugares = lugarDaLoja && !lojaNoMapa ? [lugarDaLoja, ...lugares] : lugares;
  const so24h = categoria === '24h';

  const iniciarConsulta = useCallback(() => {
    setLugares([]);
    setSelecionado(null);
    setErroLugares(null);
    setSemRede(null);
    setCarregando(true);
  }, []);

  // Revalida também ao voltar da ficha: os favoritos podem ter mudado lá.
  useFocusEffect(useCallback(() => {
    if (aba !== 'lugares') return;
    if (!posicao && !regiao && categoria !== 'salvos') return;
    iniciarConsulta();
    let vivo = true;
    const consultaCache = { usuario: user?.id ?? '', lat: centro.lat, lng: centro.lng, raioKm, categoria, busca: buscaAtiva };
    let parciais: Lugar[] = [];
    const aoCarregar = (lista: Lugar[]) => {
      if (!vivo) return;
      parciais = reunirLugares([parciais, lista]);
      setLugares(parciais);
      setSelecionado(null);
      setErroLugares(null);
      setSemRede(null);
      setCarregando(false);
    };
    const consulta =
      categoria === 'salvos'
        ? lugaresSalvos()
        : categoria === 'pet_friendly'
          ? buscarPetFriendly({ lat: centro.lat, lng: centro.lng }, raioKm, aoCarregar)
          : buscarLugares({
              lat: centro.lat,
              lng: centro.lng,
              categoria: so24h || categoria === 'todos' ? null : categoria,
              busca: buscaAtiva,
              aberto24h: so24h ? true : null,
              raioKm,
              incluirPetFriendly: categoria === 'todos',
              aoCarregar,
            });
    consulta
      .then((lista) => {
        if (!vivo) return;
        setLugares(reunirLugares([lista]));
        setSelecionado(null);
        setSemRede(null);
        setErroLugares(null);
        setCarregando(false);
        void guardarMapa(consultaCache, lista);
      })
      .catch(async (e: Error) => {
        if (!vivo) return;
        setSelecionado(null);
        if (ehErroDeRede(e.message)) {
          const ultimos = await lerMapa(consultaCache);
          if (!vivo) return;
          setLugares(ultimos?.lugares ?? []);
          setSemRede({ desde: ultimos?.quando ?? null });
          setErroLugares(null);
        } else {
          setLugares([]);
          setSemRede(null);
          setErroLugares('Não foi possível consultar os lugares agora. Tente novamente em instantes.');
        }
        setCarregando(false);
      });
    return () => {
      vivo = false;
    };
  // O contador força nova consulta mesmo sem mudança de região/filtro.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba, centro.lat, centro.lng, posicao, regiao, categoria, buscaAtiva, so24h, raioKm, tentativa, user?.id, iniciarConsulta]));

  useFocusEffect(useCallback(() => {
    if (aba !== 'eventos') return;
    let vivo = true;
    setCarregandoEventos(true); setErroEventos(null); setEventos([]);
    eventosPorPerto({ lat: centro.lat, lng: centro.lng }, raioKm, filtroEvento, tipoEvento)
      .then((lista) => { if (vivo) setEventos(lista); })
      .catch((erro: unknown) => { if (vivo) setErroEventos(textoDeErro(erro, 'Tente novamente.')); })
      .finally(() => { if (vivo) setCarregandoEventos(false); });
    return () => { vivo = false; };
  // Recria a consulta ao tocar em Tentar novamente.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba, centro.lat, centro.lng, raioKm, tentativa, filtroEvento, tipoEvento]));

  useEffect(() => {
    if (foco) mapaRef.current?.irPara(foco, 16, 600);
  }, [foco]);

  // Chegou a localização real: centraliza o mapa nela.
  useEffect(() => {
    if (posicao && !regiao) {
      mapaRef.current?.irPara(posicao, 14, 600);
    }
  }, [posicao, regiao]);

  function escolherFiltro(valor: Filtro) {
    if (valor === categoria) return;
    setSegurarFoco(false);
    setCategoriaManual(valor);
    setSelecionado(null);
    iniciarConsulta();
  }

  // O texto vem do próprio envio: o estado do campo pode ainda não ter chegado.
  async function aplicarBusca(enviado: string = busca) {
    setSegurarFoco(false);
    if (modoRegiao || aba === 'eventos') {
      // Bairro ou região: o mapa vai até lá e a busca por perto usa esse ponto.
      const texto = enviado.trim();
      if (!texto) return;
      const ponto = await acharEndereco(texto, centro);
      if (!ponto) {
        Alert.alert('Não achamos esse lugar', `Confira "${texto}" ou tente o nome do bairro e da cidade.`);
        return;
      }
      setRegiao(ponto);
      mapaRef.current?.irPara(ponto, 14, 600);
      setModoRegiao(false);
      setBusca('');
      iniciarConsulta();
      return;
    }
    setBuscaAtiva(enviado.trim());
    if (enviado.trim() === buscaAtiva) setTentativa((n) => n + 1);
    setSelecionado(null);
    iniciarConsulta();
  }

  function buscarPorRegiao() {
    setModoRegiao(true);
    setBusca('');
    campoBusca.current?.focus();
  }

  async function permitirLocalizacao() {
    const { canAskAgain } = await Location.getForegroundPermissionsAsync();
    if (canAskAgain) localizar();
    else Linking.openSettings().catch(() => undefined);
  }

  function limparFiltros() {
    setCategoriaManual('todos');
    setBusca('');
    setBuscaAtiva('');
    iniciarConsulta();
    setTentativa((n) => n + 1);
  }

  function selecionar(lugar: Lugar) {
    setSegurarFoco(false);
    tocouPin.current = true;
    setTimeout(() => {
      tocouPin.current = false;
    }, 500);
    setSelecionado(lugar);
    mapaRef.current?.irPara(lugar, 15, 350);
  }

  function meuLocal() {
    setSegurarFoco(false);
    // O ponto azul anda com o GPS; a primeira posição fica de reserva.
    const agora = mapaRef.current?.posicaoUsuario() ?? posicao;
    if (agora) {
      iniciarConsulta();
      setRegiao(agora);
      setBusca('');
      setBuscaAtiva('');
      setTentativa((n) => n + 1);
      mapaRef.current?.irPara(agora, 15, 350);
    } else {
      localizar();
    }
  }

  const lugar = aba === 'lugares' ? (selecionado ?? (segurarFoco ? (lojaNoMapa ?? lugarDaLoja) : null)) : null;
  // "Petshop · Banho e tosa": todos os ramos do mesmo comércio.
  const ramos = lugar ? categoriasDoLugar(lugar).map((c) => rotulosCategoria[c]).join(' · ') : '';
  // Algum cartão de estado (sem internet, sem localização, sem resultados) na tela.
  // A lista sob o mapa: os lugares da consulta, do mais perto ao mais longe.
  const maisPerto = useMemo(() => [...lugares].sort((a, b) => (a.distancia_km ?? 999) - (b.distancia_km ?? 999)).slice(0, 20), [lugares]);
  const fotoLugar = useFotosLugares(lugar ? [lugar.id] : []);
  const comEstado = aba === 'lugares' && !lugar && (Boolean(erroLugares) || Boolean(semRede) || (!posicao && !regiao && !localizando && categoria !== 'salvos') || (!carregando && lugares.length === 0));

  return (
    <View style={estilos.tela}>
      <View onLayout={(e) => setAlturaTopo(e.nativeEvent.layout.height)}>
        {/* Com filtro ou loja escolhidos em outra tela, o voltar leva de volta a ela. */}
        <HeroiOnda semVoltar={!filtro && !foco} icone="mapa" subtitulo={regiao ? 'Região escolhida' : 'Mapa'} titulo={aba === 'eventos' ? 'Eventos perto de você' : 'Lugares perto de você'} />
        <View style={estilos.controles}>
          <View style={estilos.busca}>
            <TextInput
              style={estilos.buscaEntrada}
              ref={campoBusca}
              placeholder={modoRegiao || aba === 'eventos' ? 'Bairro ou região' : 'Buscar lugares pet'}
              placeholderTextColor={colors.textMuted}
              value={busca}
              onChangeText={setBusca}
              onSubmitEditing={(e) => aplicarBusca(e.nativeEvent.text)}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Buscar lugares no mapa"
            />
            <Icone nome="busca" size={22} />
          </View>
        <View style={estilos.linhaContexto}>
        <Pressable onPress={buscarPorRegiao} accessibilityRole="button" accessibilityLabel="Escolher bairro ou cidade" style={estilos.regiaoAtual}>
          <Icone nome="local" size={15} cor={colors.primaryDeep} />
          <Text numberOfLines={1} style={estilos.regiaoTexto}>{regiao ? 'Região escolhida' : posicao ? 'Perto de você' : 'Escolher região'} · {raioKm} km</Text>
        </Pressable>
        <View style={estilos.abasMapa}>
          {(['lugares', 'eventos'] as const).map((item) => {
            const ativo = aba === item;
            return (
              <Pressable key={item} onPress={() => { if (item === aba) return; setAba(item); setBusca(''); if (item === 'lugares') iniciarConsulta(); }} accessibilityRole="button"
                accessibilityState={{ selected: ativo }} style={[estilos.abaMapa, ativo && estilos.abaMapaAtiva]}>
                <Text style={[estilos.abaMapaTexto, ativo && estilos.abaMapaTextoAtiva]}>{item === 'lugares' ? 'Lugares' : 'Eventos'}</Text>
              </Pressable>
            );
          })}
        </View>
        </View>
        {aba === 'lugares' ? <ScrollView
          horizontal
          bounces={false}
          contentInsetAdjustmentBehavior="never"
          showsHorizontalScrollIndicator={false}
          style={estilos.filtrosRolagem}
          contentContainerStyle={estilos.filtros}
        >
          {FILTROS.map((opcao) => {
            const ativo = categoria === opcao.valor;
            return (
              <Pressable
                key={opcao.valor}
                onPress={() => escolherFiltro(opcao.valor)}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                style={[estilos.pilula, ativo && estilos.pilulaAtiva]}
              >
                {ativo ? <Icone nome="check" size={15} cor={colors.white} /> : null}
                <Text style={[estilos.pilulaTexto, ativo && estilos.pilulaTextoAtiva]}>
                  {ehCategoria(opcao.valor) ? plurais[opcao.valor] : opcao.rotulo}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => escolherFiltro('pet_friendly')}
            accessibilityRole="button"
            accessibilityState={{ selected: categoria === 'pet_friendly' }}
            style={[estilos.pilula, categoria === 'pet_friendly' && estilos.pilulaAtiva]}
          >
            <Text style={[estilos.pilulaTexto, categoria === 'pet_friendly' && estilos.pilulaTextoAtiva]}>
              Pet friendly
            </Text>
          </Pressable>
          {/* SOS no fim dos filtros, em vermelho cheio (protótipo Mapa, BUSINESS 5.17). */}
          <Pressable
            onPress={() => router.push('/sos')}
            accessibilityRole="button"
            accessibilityLabel="SOS: emergência"
            style={[estilos.pilula, estilos.pilulaSos]}
          >
            <Text style={[estilos.pilulaTexto, estilos.pilulaTextoSos]}>SOS</Text>
          </Pressable>
        </ScrollView> : null}
        </View>
      </View>

      <View style={estilos.mapa}>
        <MapaLugares ref={mapaRef} centro={centro} zoom={13}
          pins={aba === 'lugares' ? pinsLugares : eventos.flatMap((e) => e.lat === null || e.lng === null ? [] : [{ id: e.id, lat: e.lat, lng: e.lng, categoria: 'parque' as const, evento: true }])}
          selecionado={aba === 'lugares' ? lugar?.id : null} mostrarUsuario={permissao === 'concedida'} posicaoCredito={estilos.creditoMapa}
          creditoOsm={aba === 'lugares' && lugares.some((l) => l.fonte === 'osm' || l.fonte === 'overture')}
          onPin={(id) => {
            if (aba === 'eventos') { router.push({ pathname: '/eventos/[id]', params: { id } }); return; }
            const escolhido = pinsLugares.find((l) => l.id === id);
            if (escolhido) selecionar(escolhido);
          }}
          onToqueMapa={() => { if (!tocouPin.current) { setSegurarFoco(false); setSelecionado(null); } }}
        />
        {/* Botão "meu local" (some enquanto o card do lugar está aberto). */}
        {aba === 'lugares' && !lugar && !comEstado ? (
          <Pressable style={estilos.fab} onPress={meuLocal} accessibilityRole="button" accessibilityLabel="Centralizar na minha localização">
            <Icone nome="mira" size={24} espessura={2.2} />
          </Pressable>
        ) : null}
      </View>

      {aba === 'eventos' ? (
        <View style={[estilos.listaEventos, { marginBottom: rodape }]}>
          <View style={estilos.eventosCabecalho}>
            <View style={{ flex: 1 }}>
              <Text style={estilos.eventosTitulo}>Eventos por perto</Text>
              {permissao !== 'concedida' && !regiao ? <Text style={estilos.eventosSub}>Rio de Janeiro · busque um bairro para mudar</Text> : null}
              <Text style={estilos.eventosSub}>{filtroEvento === 'hoje' ? 'Hoje' : filtroEvento === 'semana' ? 'Esta semana' : 'Próximos 30 dias'} · até {raioKm} km</Text>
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
            {([{ valor: 'hoje', rotulo: 'Hoje' }, { valor: 'semana', rotulo: 'Esta semana' }, { valor: 'mes', rotulo: '30 dias' }] as const).map((item) => <Pressable key={item.valor} accessibilityRole="button" accessibilityState={{ selected: filtroEvento === item.valor }} onPress={() => setFiltroEvento(item.valor)} style={[estilos.filtroEvento, filtroEvento === item.valor && estilos.filtroEventoAtivo]}><Text style={[estilos.filtroEventoTexto, filtroEvento === item.valor && estilos.filtroEventoTextoAtivo]}>{item.rotulo}</Text></Pressable>)}
            <View style={estilos.separadorFiltro} />
            {([null, ...Object.keys(TIPO_EVENTO)] as (EventoMapa['tipo'] | null)[]).map((valor) => <Pressable key={valor ?? 'todos'} accessibilityRole="button" accessibilityState={{ selected: tipoEvento === valor }} onPress={() => setTipoEvento(valor)} style={[estilos.filtroEvento, (tipoEvento === valor) && estilos.filtroEventoAtivo]}><Text style={[estilos.filtroEventoTexto, tipoEvento === valor && estilos.filtroEventoTextoAtivo]}>{valor ? TIPO_EVENTO[valor] : 'Todos os tipos'}</Text></Pressable>)}
          </ScrollView>
          {carregandoEventos ? <ActivityIndicator accessibilityLabel="Carregando eventos" color={colors.primaryDeep} /> : erroEventos ? <View style={estilos.eventosVazio}><Text accessibilityRole="alert" style={estilos.eventosVazioTexto}>{erroEventos}</Text><Pressable accessibilityRole="button" onPress={() => setTentativa((n) => n + 1)}><Text style={estilos.eventosVazioAcao}>Tentar novamente</Text></Pressable></View> : eventos.length === 0 ? (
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
      ) : null}

      {aba === 'lugares' && (localizando || (carregando && (categoria === 'salvos' || Boolean(posicao || regiao)))) && (
        <ActivityIndicator
          style={estilos.indicador}
          size="large"
          color={colors.primaryDeep}
          accessibilityLabel="Carregando lugares"
        />
      )}

      {/* Estados do mapa (BUSINESS.md 5.43): sem internet, sem localização, sem resultados. */}
      {aba === 'lugares' && semRede ? (
        <View style={[estilos.faixaSemRede, { top: alturaTopo + 30 }]} pointerEvents="none">
          <Icone nome="semRede" size={18} cor={colors.warningText} espessura={2} />
          <Text style={estilos.faixaSemRedeTexto}>{semRede.desde ? 'Sem internet. Mostrando a cópia desta região.' : 'Sem internet. Nenhuma cópia desta consulta.'}</Text>
        </View>
      ) : null}

      {aba !== 'lugares' ? null : !lugar && !carregando && erroLugares ? (
        <CartaoEstadoMapa icone="local" fundoIcone={colors.primarySurface} titulo="Não foi possível carregar" sub="A consulta de lugares falhou" texto={erroLugares} topoMinimo={alturaTopo + 28}>
          <AcaoEstado rotulo="Tentar novamente" onPress={() => { iniciarConsulta(); setTentativa((n) => n + 1); }} />
          <AcaoEstado rotulo="Abrir o SOS" tipo="link" onPress={() => router.push('/sos')} />
        </CartaoEstadoMapa>
      ) : !lugar && !carregando && semRede ? (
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
            onPress={() => {
              iniciarConsulta();
              setTentativa((t) => t + 1);
            }}
          />
        </CartaoEstadoMapa>
      ) : !lugar && !posicao && !regiao && !localizando && categoria !== 'salvos' ? (
        <CartaoEstadoMapa
          topoMinimo={alturaTopo + 28}
          icone="local"
          fundoIcone={colors.primarySurface}
          titulo={permissao === 'negada' ? 'Ative a localização' : 'Não encontramos sua posição'}
          sub="Para mostrar o que há por perto"
          texto="O PetLive usa a sua posição só enquanto o mapa está aberto, para achar clínicas, petshops e lugares pet friendly perto de você."
        >
          <AcaoEstado rotulo={permissao === 'negada' ? 'Permitir localização' : 'Tentar localizar novamente'} onPress={permitirLocalizacao} />
          <AcaoEstado rotulo="Buscar por bairro ou região" tipo="secundaria" onPress={buscarPorRegiao} />
          <AcaoEstado rotulo="Emergência? Abrir o SOS" tipo="link" cor={colors.emergency} onPress={() => router.push('/sos')} />
        </CartaoEstadoMapa>
      ) : !lugar && !carregando && lugares.length === 0 ? (
        categoria === 'salvos' ? (
          <CartaoEstadoMapa
            topoMinimo={alturaTopo + 28}
            icone="coracao"
            fundoIcone={colors.premiumSurface}
            titulo="Nenhum lugar salvo"
            sub="Seus favoritos aparecem aqui"
            texto="Toque no coração na ficha de um lugar para salvar."
          >
            <AcaoEstado rotulo="Ver lugares por perto" onPress={limparFiltros} />
          </CartaoEstadoMapa>
        ) : (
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
                onPress={() => {
                  iniciarConsulta();
                  setRaioKm(RAIO_AMPLO_KM);
                }}
              />
            ) : null}
            {categoria !== 'todos' || buscaAtiva ? (
              <AcaoEstado rotulo="Limpar os filtros" tipo={raioKm < RAIO_AMPLO_KM ? 'secundaria' : 'principal'} onPress={limparFiltros} />
            ) : null}
            <AcaoEstado rotulo="Ver lugares pet friendly por perto" tipo="link" onPress={() => router.push('/mapa/pet-friendly')} />
          </CartaoEstadoMapa>
        )
      ) : null}

      {aba === 'lugares' && !lugar && !comEstado ? (
        <View style={[estilos.lista, { marginBottom: rodape }]}>
          <View style={estilos.listaTopo}>
            <Text style={estilos.listaTitulo} accessibilityRole="header">Mais perto</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push('/mapa/pet-friendly')} style={estilos.listaLink}>
              <Text style={estilos.listaLinkTexto}>Pet friendly</Text>
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={estilos.listaConteudo}>
            {maisPerto.length ? (
              <Lista>
                {maisPerto.map((l) => (
                  <Linha
                    key={l.id}
                    icone={ICONE_CATEGORIA[l.categoria]}
                    tom={l.categoria === 'clinica' ? 'perigo' : 'azul'}
                    titulo={l.nome}
                    sub={[rotulosCategoria[l.categoria], formatarDistancia(l.distancia_km), l.aberto_24h ? 'Aberto 24h' : null].filter(Boolean).join(' · ')}
                    onPress={() => selecionar(l)}
                  />
                ))}
              </Lista>
            ) : null}
            <Lista>
              <Linha icone="pata" titulo="Achei um pet" sub="Avise quem está procurando" onPress={() => router.push('/achei')} />
            </Lista>
          </ScrollView>
        </View>
      ) : null}

      {/* Card do lugar selecionado: resumo + ligar, rota e ficha. */}
      {lugar && (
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
                  <ImagemLugar categoria={lugar.categoria} tamanho={50} foto={fotoLugar[lugar.id]?.mini} />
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
              onPress={() => setRotaAberta(true)}
              accessibilityRole="button"
              accessibilityLabel={`Traçar rota até ${lugar.nome}`}
              style={estilos.rota}
            >
              <Icone nome="rota" size={20} cor={colors.white} espessura={2.2} />
              <Text style={estilos.rotaTexto}>Traçar rota</Text>
            </Pressable>
          </View>
        </Deslizar>
      )}

      <FolhaRota
        destino={
          rotaAberta && lugar
            ? {
                ...lugar,
                placeId: lugar.fonte === 'google' ? lugar.id : null,
                distanciaKm: lugar.distancia_km,
              }
            : null
        }
        onFechar={() => setRotaAberta(false)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: colors.background,
  },
  mapa: { flex: 1.2, minHeight: 140, marginHorizontal: 20, marginTop: 4, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.primarySurface },
  controles: { paddingHorizontal: 20, gap: 2 },
  lista: { flex: 1, minHeight: 0, paddingHorizontal: 20, paddingTop: 6 },
  listaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listaTitulo: { fontFamily: fontFamily.extraBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: colors.black },
  listaLink: { minHeight: 44, justifyContent: 'center' },
  listaLinkTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  listaConteudo: { gap: 12, paddingBottom: 16 },
  abasMapa: {
    flexDirection: 'row',
    marginTop: 0,
    alignSelf: 'center',
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  abaMapa: { paddingHorizontal: spacing.md, minHeight: 40, justifyContent: 'center', borderRadius: radius.pill },
  linhaContexto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  regiaoAtual: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 0, minHeight: 44 },
  regiaoTexto: { ...typography.captionMedium, color: colors.textMuted, flexShrink: 1 },
  abaMapaAtiva: { backgroundColor: colors.black },
  abaMapaTexto: { ...typography.captionMedium, color: colors.textMuted },
  abaMapaTextoAtiva: { color: colors.white },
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
  creditoMapa: { right: 8, top: 8 },
  busca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#8A94A3',
    backgroundColor: colors.surface,
  },
  buscaEntrada: {
    flex: 1,
    ...typography.bodyMedium,
    color: colors.black,
    padding: 0,
  },
  filtrosRolagem: {
    height: 52,
    maxHeight: 52,
    flexGrow: 0,
    flexShrink: 0,
    marginHorizontal: -20,
  },
  filtros: {
    gap: spacing.sm,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  pilula: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  pilulaSos: {
    backgroundColor: colors.emergency,
  },
  pilulaTextoSos: {
    color: colors.white,
    fontFamily: fontFamily.bold,
  },
  pilulaAtiva: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },
  pilulaTexto: {
    ...typography.captionMedium,
    color: colors.text,
  },
  pilulaTextoAtiva: {
    color: colors.white,
  },
  faixaSemRede: {
    position: 'absolute',
    top: 168,
    left: spacing.xxl,
    right: spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.warningSurface,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    ...shadow.card,
  },
  faixaSemRedeTexto: { flex: 1, fontFamily: fontFamily.bold, fontSize: 13, color: colors.warningText },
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
  indicador: {
    position: 'absolute',
    top: '45%',
    alignSelf: 'center',
  },
  fab: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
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
