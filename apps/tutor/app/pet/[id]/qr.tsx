import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Apoio, Aviso, Linha, Lista, SecaoRotulo } from '../../../src/components/Design';
import { HeroiOnda } from '../../../src/components/HeroiOnda';
import { Interruptor } from '../../../src/components/Interruptor';
import { BotaoPrimario } from '../../../src/components/BotaoPrimario';
import { EtiquetaColeira } from '../../../src/pets/EtiquetaColeira';
import { usePets } from '../../../src/pets/PetsProvider';
import { carregarQr, salvarQr, urlQr, type QrPet } from '../../../src/pets/qrColeira';
import { PedirTelefone } from '../../../src/perfil/PedirTelefone';
import { colors } from '../../../src/theme/colors';

const escolhas = { show_photo: 'Foto do pet', show_phone: 'Seu telefone', show_allergies: 'Alergias e condições', show_microchip: 'Número do microchip', active: 'QR ativo' } as const;
const iniciais = { show_photo: false, show_phone: false, show_allergies: false, show_microchip: false, active: true };

export default function QrColeira() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pets, carregando } = usePets();
  const pet = pets.find((p) => p.id === id);
  return carregando ? <ActivityIndicator /> : !pet ? <Text>Pet não encontrado ou em memória.</Text> : <EditorQr key={pet.id} pet={pet.id} nome={pet.nome} />;
}

function EditorQr({ pet, nome }: { pet: string; nome: string }) {
  const insets = useSafeAreaInsets();
  const [salvo, setSalvo] = useState<QrPet | null>(null);
  const [campos, setCampos] = useState(iniciais);
  const [carregando, setCarregando] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const trava = useRef(false);
  const ciclo = useRef(0);
  const etiqueta = useRef<ViewInstance>(null);
  useFocusEffect(useCallback(() => {
    let vivo = true;
    carregarQr(pet).then((q) => {
      if (!vivo) return;
      setSalvo(q); setCampos(q ? { ...iniciais, ...q, show_microchip: q.show_microchip === true } : iniciais); setErro(null); setCarregando(false); setCarregado(true);
    }).catch(() => { if (vivo) { setErro('Não foi possível carregar o QR. Tente novamente.'); setCarregando(false); setCarregado(false); } });
    return () => { vivo = false; ciclo.current++; };
  // A tentativa permite repetir a consulta após falha de rede.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pet, tentativa]));
  const alterado = !salvo || (Object.keys(escolhas) as (keyof typeof escolhas)[]).some((k) => campos[k] !== salvo[k]);
  async function executar(enviar: boolean) {
    if (trava.current) return;
    trava.current = true; setOcupado(true); setErro(null);
    const versao = ciclo.current;
    try {
      if (!enviar) {
        const q = await salvarQr(pet, campos);
        if (versao === ciclo.current) setSalvo(q);
      } else {
        if (!salvo?.active || alterado || !pronto) return;
        if (Platform.OS === 'web') throw new Error('Use o app no celular para salvar a etiqueta.');
        const Sharing = await import('expo-sharing');
        if (!await Sharing.isAvailableAsync()) throw new Error('O compartilhamento não está disponível neste aparelho.');
        const { captureRef } = await import('react-native-view-shot');
        if (versao !== ciclo.current) return;
        const arquivo = await captureRef(etiqueta, { format: 'png', quality: 1, result: 'tmpfile' });
        if (versao !== ciclo.current) return;
        await Sharing.shareAsync(arquivo, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Salvar etiqueta da coleira' });
      }
    } catch (e) {
      if (versao === ciclo.current) setErro(e instanceof Error && !/native module|RNViewShot|ExpoSharing/i.test(e.message) ? e.message : 'Não foi possível salvar a etiqueta. Atualize o app e tente novamente.');
    } finally { trava.current = false; setOcupado(false); }
  }
  const chaves = Object.keys(escolhas) as (keyof typeof escolhas)[];
  return <View style={s.tela}>
    <HeroiOnda icone="qr" subtitulo={nome} titulo="QR da coleira" />
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + 24, gap: 14 }}>
      {carregando ? <ActivityIndicator color={colors.primaryDeep} /> : carregado ? <>
        {salvo?.active ? (
          <View ref={etiqueta} collapsable={false} onLayout={() => setPronto(true)} style={s.etiqueta}>
            <EtiquetaColeira nome={nome} url={urlQr(salvo.code)} />
          </View>
        ) : salvo ? <Aviso titulo="QR desativado" sub="A etiqueta não mostra dados até você ativar de novo." tom="neutro" /> : (
          <Aviso titulo="Crie o QR da coleira" sub="Quem achar o pet escaneia e fala com você. Escolha abaixo o que aparece." tom="azul" />
        )}

        <View style={s.grupo}>
          <SecaoRotulo texto="Quem ler o QR vê" />
          <Lista>
            <Linha titulo="Nome e espécie" sub="Sempre aparecem" icone="pata" tom="roxo" />
            {chaves.filter((k) => k !== 'active').map((k) => (
              <Linha key={k} titulo={escolhas[k]} direita={<Interruptor rotulo={escolhas[k]} ligado={campos[k]} desabilitado={ocupado} onToggle={() => setCampos((c) => ({ ...c, [k]: !c[k] }))} />} />
            ))}
          </Lista>
          {campos.show_phone ? <PedirTelefone motivo="Quem ler a etiqueta liga para você por ele." /> : null}
          <Lista>
            <Linha titulo={escolhas.active} sub="Desligado, a etiqueta não mostra nada" direita={<Interruptor rotulo={escolhas.active} ligado={campos.active} desabilitado={ocupado} onToggle={() => setCampos((c) => ({ ...c, active: !c.active }))} />} />
          </Lista>
        </View>

        {salvo && !alterado ? null : <BotaoPrimario titulo={salvo ? 'Salvar permissões' : 'Gerar QR'} carregando={ocupado} onPress={() => { void executar(false); }} />}
        {salvo?.active ? (
          alterado ? <Apoio texto="Salve as permissões antes de baixar a etiqueta." /> : (
            <BotaoPrimario titulo="Salvar imagem da etiqueta" desabilitado={!pronto || ocupado} onPress={() => { void executar(true); }} />
          )
        ) : null}
      </> : null}
      {erro ? <Aviso titulo={erro} tom="perigo" acao="Recarregar" onAcao={() => setTentativa((n) => n + 1)} /> : null}
      <Apoio texto="As escolhas valem também para etiquetas já impressas, e o endereço do QR não muda. Ao ligar foto, telefone, alergias ou microchip, qualquer pessoa com a etiqueta ou o link vê esses dados. Endereço e histórico de saúde nunca aparecem." />
    </ScrollView>
  </View>;
}
const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  grupo: { gap: 8 },
  etiqueta: { backgroundColor: colors.white, width: '100%', maxWidth: 360, alignSelf: 'center', borderRadius: 24, overflow: 'hidden' },
});
