import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { CaretLeft } from 'phosphor-react-native/src/icons/CaretLeft';
import { useAuth } from '../../src/auth/AuthProvider';
import { Icone } from '../../src/components/Icone';
import { useExplorar } from '../../src/inicio/useExplorar';
import { voltarOuInicio } from '../../src/lib/voltar';
import { lerFocoLoja } from '../../src/loja/lojasAba';
import { distanciaKm } from '../../src/mapa/descoberta';
import { estadoDoMapa } from '../../src/mapa/estadoDoMapa';
import { EstadosMapa } from '../../src/mapa/EstadosMapa';
import { EventosPerto } from '../../src/mapa/EventosPerto';
import { FichaMapa } from '../../src/mapa/FichaMapa';
import { FILTROS_DE_ATALHO, RAIO_AMPLO_KM, RAIO_PADRAO_KM, type Filtro } from '../../src/mapa/filtros';
import { FiltrosMapa } from '../../src/mapa/FiltrosMapa';
import { FolhaRota } from '../../src/mapa/FolhaRota';
import { acharEndereco } from '../../src/mapa/geocodificar';
import { ListaMaisPerto } from '../../src/mapa/ListaMaisPerto';
import { CENTRO_PADRAO, type Lugar } from '../../src/mapa/lugares';
import { MapaLugares, type ControleMapa } from '../../src/mapa/MapaLugares';
import { useCategoriasMapa } from '../../src/mapa/useCategoriasMapa';
import { useEventosPerto } from '../../src/mapa/useEventosPerto';
import { useLocalizacao } from '../../src/mapa/useLocalizacao';
import { useLugaresPerto } from '../../src/mapa/useLugaresPerto';
import { colors } from '../../src/theme/colors';
import { radius, shadow, spacing } from '../../src/theme/tokens';
import { fontFamily, typography } from '../../src/theme/typography';

/**
 * Mapa em tela inteira, com a busca e os filtros flutuando no topo. Tocar num
 * pin abre o cartão do lugar com ligar, rota e atalho para a ficha; "Ver lista"
 * mostra os mesmos lugares do mais perto ao mais longe.
 */
export default function Mapa() {
  const { nomes: rotulosCategoria, plurais } = useCategoriasMapa();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [alturaTopo, setAlturaTopo] = useState(200);
  const [alturaTela, setAlturaTela] = useState(0);
  const rodape = Math.max(insets.bottom, 20) + 64 + 12;
  // Eventos e a lista ocupam a parte de baixo; o mapa segue à vista em cima.
  const inicioPainel = Math.max(alturaTopo + 120, alturaTela * 0.48);
  // Atalhos do Início chegam como ?filtro=clinica|banho_tosa|petshop|24h; a escolha manual
  // dos chips passa a valer assim que o toque um.
  const parametros = useLocalSearchParams<{ filtro?: string; aba?: string; loja?: string; lat?: string; lng?: string; ts?: string }>();
  const { filtro, aba: abaInicial } = parametros;
  // Tela Lojas: "Ver no mapa" chega com a loja e o ponto dela.
  const chaveFoco = `${parametros.loja ?? ''}|${parametros.lat ?? ''}|${parametros.lng ?? ''}|${parametros.ts ?? ''}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const foco = useMemo(() => lerFocoLoja(parametros), [chaveFoco]);
  const [categoriaManual, setCategoriaManual] = useState<Filtro | null>(null);
  const filtroDoAtalho = FILTROS_DE_ATALHO.find((valor) => valor === filtro) ?? 'todos';
  const categoria: Filtro = categoriaManual ?? filtroDoAtalho;

  const { permissao, posicao, localizar, localizando } = useLocalizacao();

  const [busca, setBusca] = useState('');
  const [buscaAtiva, setBuscaAtiva] = useState('');
  const [selecionado, setSelecionado] = useState<Lugar | null>(null);
  const [rotaAberta, setRotaAberta] = useState(false);
  const [listaAberta, setListaAberta] = useState(false);
  const [raioKm, setRaioKm] = useState(RAIO_PADRAO_KM);
  // Busca por bairro (sem GPS): o campo passa a mover o mapa até a região.
  const [modoRegiao, setModoRegiao] = useState(false);
  const [regiao, setRegiao] = useState<{ lat: number; lng: number } | null>(null);
  const [aba, setAba] = useState<'lugares' | 'eventos'>(abaInicial === 'eventos' ? 'eventos' : 'lugares');
  const campoBusca = useRef<TextInputInstance>(null);
  const mapaRef = useRef<ControleMapa>(null);
  // O toque no pin também chega ao mapa logo depois; sem isto o cartão
  // do lugar abria e fechava no mesmo toque.
  const tocouPin = useRef(false);
  // Enquanto o tutor não mexer no mapa, o cartão da loja focada fica aberto.
  const [segurarFoco, setSegurarFoco] = useState(false);
  const [focoVisto, setFocoVisto] = useState<string | null>(null);
  // Loja nova chegando da tela Lojas: ajusta o estado já neste render.
  if (foco && focoVisto !== chaveFoco) {
    setFocoVisto(chaveFoco);
    setSegurarFoco(true);
    setSelecionado(null);
    setListaAberta(false);
    setAba('lugares');
    setRegiao({ lat: foco.lat, lng: foco.lng });
  }

  const centro = regiao ?? posicao ?? CENTRO_PADRAO;
  const fecharFicha = useCallback(() => setSelecionado(null), []);
  const { lugares, carregando, erro: erroLugares, semRede, iniciar: iniciarConsulta, refazer } = useLugaresPerto({
    ativo: aba === 'lugares',
    temLocal: Boolean(posicao || regiao),
    centro,
    categoria,
    busca: buscaAtiva,
    raioKm,
    usuario: user?.id ?? '',
    aoTrocar: fecharFicha,
  });
  // Nos primeiros dias o mapa mostra só lugares; quem chega por um evento vê a aba.
  const explorar = useExplorar();
  const comEventos = explorar || abaInicial === 'eventos' || aba === 'eventos';
  const listaEventos = useEventosPerto(aba === 'eventos', centro, raioKm);

  // Loja vinda da tela Lojas: é o lugar do PetLive ligado a ela ou o mesmo ponto;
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
    if (enviado.trim() === buscaAtiva) refazer();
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
    refazer();
  }

  function tentarDeNovo() {
    iniciarConsulta();
    refazer();
  }

  function selecionar(lugar: Lugar) {
    setSegurarFoco(false);
    tocouPin.current = true;
    setTimeout(() => {
      tocouPin.current = false;
    }, 500);
    setSelecionado(lugar);
    setListaAberta(false);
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
      refazer();
      mapaRef.current?.irPara(agora, 15, 350);
    } else {
      localizar();
    }
  }

  const lugar = aba === 'lugares' ? (selecionado ?? (segurarFoco ? (lojaNoMapa ?? lugarDaLoja) : null)) : null;
  // A lista: os lugares da consulta, do mais perto ao mais longe.
  const maisPerto = useMemo(() => [...lugares].sort((a, b) => (a.distancia_km ?? 999) - (b.distancia_km ?? 999)).slice(0, 20), [lugares]);
  // O cartão que explica a falta de lugares (sem internet, sem localização, sem resultados).
  const estado = estadoDoMapa({
    erro: erroLugares,
    semRede: Boolean(semRede),
    semLocal: !posicao && !regiao && !localizando && categoria !== 'salvos',
    carregando,
    quantos: lugares.length,
  });

  return (
    <View style={estilos.tela} onLayout={(e) => setAlturaTela(e.nativeEvent.layout.height)}>
      <View style={aba === 'eventos' ? [estilos.mapaEventos, { height: inicioPainel }] : StyleSheet.absoluteFill}>
        <MapaLugares ref={mapaRef} centro={centro} zoom={13}
          pins={aba === 'lugares' ? pinsLugares : listaEventos.eventos.flatMap((e) => e.lat === null || e.lng === null ? [] : [{ id: e.id, lat: e.lat, lng: e.lng, categoria: 'parque' as const, evento: true }])}
          selecionado={aba === 'lugares' ? lugar?.id : null} mostrarUsuario={permissao === 'concedida'} posicaoCredito={{ right: 10, top: alturaTopo + 2 }}
          margens={{ top: alturaTopo, bottom: aba === 'eventos' ? 0 : rodape }}
          creditoOsm={aba === 'lugares' && lugares.some((l) => l.fonte === 'osm' || l.fonte === 'overture')}
          onPin={(id) => {
            if (aba === 'eventos') { router.push({ pathname: '/eventos/[id]', params: { id } }); return; }
            const escolhido = pinsLugares.find((l) => l.id === id);
            if (escolhido) selecionar(escolhido);
          }}
          onToqueMapa={() => { if (!tocouPin.current) { setSegurarFoco(false); setSelecionado(null); setListaAberta(false); } }}
        />
      </View>

      {/* Topo: busca e filtros flutuando sobre o mapa. */}
      <View style={[estilos.topo, { paddingTop: insets.top + 12 }]} onLayout={(e) => setAlturaTopo(e.nativeEvent.layout.height)}>
        <View style={estilos.linhaBusca}>
          {/* Com filtro ou loja escolhidos em outra tela, o voltar leva de volta a ela. */}
          {filtro || foco ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={8} onPress={voltarOuInicio} style={({ pressed }) => [estilos.voltar, pressed && { opacity: 0.6 }]}>
              <CaretLeft size={22} color={colors.black} weight="bold" />
            </Pressable>
          ) : null}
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
        </View>
        <View style={estilos.linhaContexto}>
        <Pressable onPress={buscarPorRegiao} accessibilityRole="button" accessibilityLabel="Escolher bairro ou cidade" style={estilos.regiaoAtual}>
          <Icone nome="local" size={15} cor={colors.primaryDeep} />
          <Text numberOfLines={1} style={estilos.regiaoTexto}>{regiao ? 'Região escolhida' : posicao ? 'Perto de você' : 'Escolher região'} · {raioKm} km</Text>
        </Pressable>
        {comEventos ? <View style={estilos.abasMapa}>
          {(['lugares', 'eventos'] as const).map((item) => {
            const ativo = aba === item;
            return (
              <Pressable key={item} onPress={() => { if (item === aba) return; setAba(item); setBusca(''); if (item === 'lugares') iniciarConsulta(); }} accessibilityRole="button"
                accessibilityState={{ selected: ativo }} style={[estilos.abaMapa, ativo && estilos.abaMapaAtiva]}>
                <Text style={[estilos.abaMapaTexto, ativo && estilos.abaMapaTextoAtiva]}>{item === 'lugares' ? 'Lugares' : 'Eventos'}</Text>
              </Pressable>
            );
          })}
        </View> : null}
        </View>
        {aba === 'lugares' ? <FiltrosMapa categoria={categoria} plurais={plurais} onEscolher={escolherFiltro} /> : null}
      </View>

      {aba === 'eventos' ? (
        <View style={[estilos.painel, { top: inicioPainel }]}>
          <EventosPerto
            {...listaEventos}
            raioKm={raioKm}
            semRegiao={permissao !== 'concedida' && !regiao}
            rodape={rodape}
          />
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

      {aba === 'lugares' && !lugar && estado ? (
        <EstadosMapa
          estado={estado}
          erro={erroLugares}
          semRede={semRede}
          permissao={permissao}
          categoria={categoria}
          plurais={plurais}
          buscaAtiva={buscaAtiva}
          raioKm={raioKm}
          alturaTopo={alturaTopo}
          onTentar={tentarDeNovo}
          onPermitir={permitirLocalizacao}
          onBuscarRegiao={buscarPorRegiao}
          onLimpar={limparFiltros}
          onAmpliar={() => {
            iniciarConsulta();
            setRaioKm(RAIO_AMPLO_KM);
          }}
        />
      ) : null}

      {/* "Ver lista" e "meu local" somem com a lista ou o cartão do lugar abertos. */}
      {aba === 'lugares' && !lugar && !estado && !listaAberta ? (
        <View style={[estilos.botoes, { bottom: rodape + 20 }]} pointerEvents="box-none">
          <Pressable style={estilos.verLista} onPress={() => setListaAberta(true)} accessibilityRole="button">
            <Text style={estilos.verListaTexto}>Ver lista</Text>
          </Pressable>
          <Pressable style={estilos.fab} onPress={meuLocal} accessibilityRole="button" accessibilityLabel="Centralizar na minha localização">
            <Icone nome="mira" size={24} espessura={2.2} />
          </Pressable>
        </View>
      ) : null}

      {aba === 'lugares' && !lugar && !estado && listaAberta ? (
        <View style={[estilos.painel, { top: inicioPainel }]}>
          <Pressable style={estilos.fecharLista} onPress={() => setListaAberta(false)} accessibilityRole="button" accessibilityLabel="Fechar lista">
            <View style={estilos.puxador} />
          </Pressable>
          <ListaMaisPerto lugares={maisPerto} nomes={rotulosCategoria} onEscolher={selecionar} rodape={rodape} />
        </View>
      ) : null}

      {lugar ? (
        <View style={estilos.fichaSobreMapa} pointerEvents="box-none">
          <FichaMapa key={lugar.id} lugar={lugar} nomes={rotulosCategoria} onRota={() => setRotaAberta(true)} rodape={rodape} />
        </View>
      ) : null}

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
  mapaEventos: { position: 'absolute', top: 0, left: 0, right: 0 },
  topo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // Os filtros rolam até a borda: a faixa conta com esta margem de 20.
    paddingHorizontal: 20,
    paddingBottom: 8,
    gap: 2,
    backgroundColor: colors.surface,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    ...shadow.card,
  },
  linhaBusca: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  voltar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  painel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    ...shadow.card,
  },
  fecharLista: { height: 28, alignItems: 'center', justifyContent: 'center' },
  puxador: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  fichaSobreMapa: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  abasMapa: {
    flexDirection: 'row',
    marginTop: 0,
    alignSelf: 'center',
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  abaMapa: { paddingHorizontal: spacing.md, minHeight: 40, justifyContent: 'center', borderRadius: radius.pill },
  linhaContexto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  regiaoAtual: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1, minWidth: 0, minHeight: 44 },
  regiaoTexto: { ...typography.captionMedium, color: colors.textMuted, flexShrink: 1 },
  abaMapaAtiva: { backgroundColor: colors.black },
  abaMapaTexto: { ...typography.captionMedium, color: colors.textMuted },
  abaMapaTextoAtiva: { color: colors.white },
  busca: {
    flex: 1,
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
  indicador: {
    position: 'absolute',
    top: '45%',
    alignSelf: 'center',
  },
  botoes: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  verLista: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.black, ...shadow.card },
  verListaTexto: { ...typography.captionMedium, fontFamily: fontFamily.bold, color: colors.white },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
});
