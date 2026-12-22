import { Heart } from 'phosphor-react-native/src/icons/Heart';
import { Icone } from '../src/components/Icone';
import { BotaoPrimario } from '../src/components/BotaoPrimario';
import { Tocavel } from '../src/components/Animacoes';
import { Aviso, Linha, Lista, SecaoRotulo } from '../src/components/Design';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { abrirWhatsApp, ligarPara } from '../src/mapa/acoes';
import { FolhaRota } from '../src/mapa/FolhaRota';
import { alternarSalvo, estaSalvo } from '../src/mapa/favoritos';
import { AtribuicaoGoogle } from '../src/mapa/AtribuicaoGoogle';
import { GaleriaFotos } from '../src/mapa/GaleriaFotos';
import { EnviarFotoLugar } from '../src/mapa/EnviarFotoLugar';
import { useFotosLugares } from '../src/mapa/useFotosLugares';
import { SeloDestaquePago } from '../src/mapa/CoroaDestaque';
import { useDestaques } from '../src/mapa/useDestaques';
import { useCategoriasMapa } from '../src/mapa/useCategoriasMapa';
import { destaqueVigente } from '../src/mapa/destaques';
import { lugarPorId, type CategoriaLugar, type Lugar as LugarRegistro, formatarDistancia, resumoStatus } from '../src/mapa/lugares';
import { MapaLugares } from '../src/mapa/MapaLugares';
import { usePets } from '../src/pets/PetsProvider';
import { abrirVitrine, lojaDoLugar, type TipoClinico } from '../src/loja/loja';
import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/tokens';
import { fontFamily, typography } from '../src/theme/typography';

/**
 * Ficha do lugar (canvas "telas do app"): topo azul com o nome, a foto ou o
 * mapa, ligar e traçar rota, e as informações em lista.
 */
export default function Lugar() {
  const { nomes: rotulosCategoria } = useCategoriasMapa();
  const { id, categoria } = useLocalSearchParams<{ id: string; categoria?: CategoriaLugar }>();
  const { pets, petAtivo } = usePets();
  const [lugar, setLugar] = useState<LugarRegistro | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [falha, setFalha] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [rotaAberta, setRotaAberta] = useState(false);
  const [lojaId, setLojaId] = useState<string | null>(null);
  // Clínica que assumiu o lugar e tem agenda pelo app: tipo de atendimento a abrir primeiro.
  const [agendaClinica, setAgendaClinica] = useState<TipoClinico | 'horario' | null>(null);

  // Lugar assumido por uma loja do PetLive: mostra a vitrine (BUSINESS.md 5.1).
  useEffect(() => {
    if (!id) return;
    lojaDoLugar(id).then((loja) => {
      setLojaId(loja);
      if (!loja) return;
      abrirVitrine(loja).then((v) => {
        if (!v.disponivel || v.loja.kind !== 'clinica') return;
        const porHorario = v.servicos.filter((sv) => sv.modelo === 'horario');
        if (porHorario.length) setAgendaClinica(porHorario.find((sv) => sv.tipo_clinico === 'consulta') ? 'consulta' : 'horario');
      }, () => undefined);
    }, () => undefined);
  }, [id]);
  const destaques = useDestaques(typeof id === 'string' ? [id] : []);
  const foto = useFotosLugares(typeof id === 'string' ? [id] : [])[id ?? ''];
  const [fotoFalhou, setFotoFalhou] = useState(false);

  useEffect(() => {
    if (id) estaSalvo(id).then(setSalvo, () => undefined);
  }, [id]);

  function alternarFavorito() {
    if (!lugar || salvando) return;
    setSalvando(true);
    // Muda na hora; volta se o servidor recusar.
    setSalvo(!salvo);
    alternarSalvo(lugar.id, salvo)
      .then(setSalvo, () => setSalvo(salvo))
      .finally(() => setSalvando(false));
  }

  useEffect(() => {
    let vivo = true;
    (id ? lugarPorId(id, categoria) : Promise.resolve(null))
      .then((registro) => {
        if (!vivo) return;
        setLugar(registro);
        if (!registro) setFalha(true);
        setCarregando(false);
      })
      .catch(() => {
        if (!vivo) return;
        setFalha(true);
        setCarregando(false);
      });
    return () => {
      vivo = false;
    };
  }, [id, categoria]);

  if (carregando || falha || !lugar) {
    return (
      <View style={estilos.centro}>
        {carregando ? (
          <ActivityIndicator size="large" color={colors.primaryDeep} />
        ) : (
          <>
            <Text style={estilos.centroTitulo}>Lugar não encontrado</Text>
            <Text style={estilos.centroTexto}>Os dados do mapa podem ter mudado.</Text>
            <Pressable onPress={() => router.back()} accessibilityRole="button">
              <Text style={estilos.centroVoltar}>Voltar</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  const telefone = lugar.telefone;

  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <HeroiOnda
          subtitulo={rotulosCategoria[lugar.categoria]}
          titulo={lugar.nome}
          direita={
            <Tocavel
              accessibilityRole="button"
              accessibilityLabel={salvo ? 'Remover dos salvos' : 'Salvar lugar'}
              accessibilityState={{ selected: salvo }}
              onPress={alternarFavorito}
              style={estilos.favorito}
            >
              <Heart size={24} color={salvo ? colors.emergency : colors.black} weight={salvo ? 'fill' : 'bold'} />
            </Tocavel>
          }
        />
        <View style={estilos.corpo}>
          <View style={estilos.fotoCaixa}>
            {lugar.fotos?.length ? (
              <GaleriaFotos fotos={lugar.fotos} altura={220} />
            ) : foto && !fotoFalhou ? (
              <Image
                source={{ uri: foto.grande }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                accessibilityLabel={`Foto de ${lugar.nome}, enviada por tutor`}
                onError={() => setFotoFalhou(true)}
              />
            ) : (
              <MapaLugares
                centro={lugar}
                zoom={15.5}
                pins={[lugar]}
                selecionado={lugar.id}
                interativo={false}
                mostrarUsuario
                creditoOsm={lugar.fonte === 'osm' || lugar.fonte === 'overture'}
              />
            )}
          </View>

          <View style={estilos.acoes}>
            {telefone ? (
              <BotaoPrimario
                titulo="Ligar"
                estilo={estilos.acao}
                icone={<Icone nome="telefone" size={20} />}
                onPress={() => {
                  ligarPara(telefone).catch(() => undefined);
                }}
              />
            ) : null}
            <BotaoPrimario claro={Boolean(telefone)} titulo="Traçar rota" estilo={estilos.acao} icone={<Icone nome="mapa" size={20} />} onPress={() => setRotaAberta(true)} />
          </View>

          {destaqueVigente(destaques, lugar.id) ? <SeloDestaquePago /> : null}

          {lugar.aberto_24h || lugar.horario || lugar.endereco || telefone || lugar.website || lugar.nota ? (
            <Lista>
              {lugar.aberto_24h || lugar.horario ? (
                <Linha icone="relogio" tom="ok" titulo={resumoStatus(lugar) ?? 'Horário'} sub={lugar.horario && resumoStatus(lugar) !== lugar.horario ? lugar.horario : null} linhasSub={8} />
              ) : null}
              {lugar.nota ? (
                <Linha
                  icone="estrela"
                  tom="atencao"
                  titulo={`${lugar.nota.toFixed(1).replace('.', ',')} no Google`}
                  sub={lugar.avaliacoes ? `${lugar.avaliacoes} avaliações` : null}
                />
              ) : null}
              {lugar.endereco ? <Linha icone="local" titulo={lugar.endereco} sub={formatarDistancia(lugar.distancia_km)} /> : null}
              {telefone ? <Linha icone="telefone" titulo={telefone} sub="Telefone" /> : null}
              {telefone ? (
                <Linha
                  icone="balao"
                  tom="ok"
                  titulo="Conversar no WhatsApp"
                  onPress={() => {
                    abrirWhatsApp(telefone).catch(() => undefined);
                  }}
                />
              ) : null}
              {lugar.website ? <Linha icone="navegador" titulo={lugar.website} sub="Site" /> : null}
            </Lista>
          ) : (
            <Aviso tom="neutro" titulo="Poucas informações no mapa" sub="Vale ligar antes ou ir até lá." />
          )}

          {lojaId || (lugar.categoria === 'clinica' && pets.length > 0) ? (
            <Lista>
              {lojaId && agendaClinica ? (
                <Linha
                  icone="calendario"
                  titulo="Agendar pelo PetLive"
                  sub="Consulta, vacina ou retorno com horário confirmado"
                  onPress={() =>
                    router.push({ pathname: '/loja/agendar', params: { loja: lojaId, ...(agendaClinica === 'horario' ? {} : { tipo: agendaClinica }) } })
                  }
                />
              ) : null}
              {lojaId && !agendaClinica ? (
                <Linha icone="loja" titulo="Ver a loja no PetLive" sub="Produtos, preços, retirada ou entrega" onPress={() => router.push(`/loja/${lojaId}`)} />
              ) : null}
              {lugar.categoria === 'clinica' && pets.length > 0 ? (
                <Linha
                  icone="carteirinha"
                  tom="saude"
                  titulo={`Enviar a ficha ${(petAtivo ?? pets[0]).sexo === 'femea' ? 'da' : 'do'} ${(petAtivo ?? pets[0]).nome}`}
                  sub="Alergias, remédios, vacinas e peso, pelo WhatsApp"
                  onPress={() => router.push({ pathname: '/ficha/enviar', params: { lugar: lugar.id, nome: lugar.nome, telefone: telefone ?? '' } })}
                />
              ) : null}
            </Lista>
          ) : null}

          {lugar.fonte !== 'google' ? (
            <>
              <SecaoRotulo texto="Fotos de tutores" />
              <EnviarFotoLugar lugarId={lugar.id} temFoto={Boolean(foto)} />
            </>
          ) : null}

          {lugar.fonte === 'google' ? (
            <View style={estilos.fonteGoogle}>
              <AtribuicaoGoogle />
              <Text style={estilos.fonte}>Informações podem estar desatualizadas: confirme com o local.</Text>
              {lugar.google_maps ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => Linking.openURL(lugar.google_maps as string).catch(() => undefined)}
                  style={estilos.verNoGoogle}
                >
                  <Text style={estilos.verNoGoogleTexto}>Ver no Google Maps</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <Text style={estilos.fonte}>
              {lugar.fonte === 'tutor'
                ? 'Indicado por tutores do PetLive e conferido pela equipe. Confirme com o local antes de ir.'
                : lugar.fonte === 'overture'
                  ? 'Informações do Overture Maps (dados abertos). Confirme com o local antes de ir.'
                  : 'Informações do OpenStreetMap. Confirme com o local antes de ir.'}
            </Text>
          )}
        </View>
      </ScrollView>
      <FolhaRota
        destino={
          rotaAberta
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
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingBottom: 40 },
  corpo: { paddingHorizontal: 20, paddingTop: 6, gap: 14 },
  favorito: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  fotoCaixa: { height: 220, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.primarySurface },
  acoes: { flexDirection: 'row', gap: 10 },
  acao: { flex: 1, minWidth: 0 },
  fonteGoogle: { alignItems: 'center', gap: 4 },
  verNoGoogle: { minHeight: 44, justifyContent: 'center' },
  verNoGoogleTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  fonte: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xxl,
    backgroundColor: colors.surface,
  },
  centroTitulo: {
    ...typography.h3,
    fontFamily: fontFamily.bold,
    color: colors.black,
  },
  centroTexto: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
  },
  centroVoltar: {
    ...typography.bodyMedium,
    fontFamily: fontFamily.bold,
    color: colors.primaryDeep,
    paddingVertical: spacing.sm,
  },
});
