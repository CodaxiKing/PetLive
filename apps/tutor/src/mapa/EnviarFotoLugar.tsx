import { CaixaFoto } from '../components/CaixaFoto';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { mensagemDeErro } from '../lib/cacheOffline';
import { escolherFoto } from '../pets/CampoFoto';
import { enviarFotoLugar, meuEnvio, type EnvioFoto } from './fotoLugar';

/** Cartão da ficha: enviar a foto do local e acompanhar a análise. */
export function EnviarFotoLugar({ lugarId, temFoto }: { lugarId: string; temFoto: boolean }) {
  const { user } = useAuth();
  // undefined = ainda não se sabe (ou o servidor não tem o recurso): nada aparece.
  const [envio, setEnvio] = useState<EnvioFoto | null | undefined>(undefined);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vivo = true;
    meuEnvio(lugarId).then((e) => { if (vivo) setEnvio(e); }, () => undefined);
    return () => { vivo = false; };
  }, [lugarId]);

  if (!user || envio === undefined) return null;
  const emAnalise = envio?.status === 'em_analise';
  const negada = envio?.status === 'recusada' || envio?.status === 'removida';
  const titulo = emAnalise ? 'Sua foto está em análise' : temFoto ? 'Enviar uma foto mais nova' : 'Enviar foto do local';
  const apoio = emAnalise
    ? 'Ela aparece no mapa quando a equipe aprovar.'
    : negada && envio?.motivo
      ? `A última não foi aceita: ${envio.motivo}. Você pode enviar outra.`
      : 'Ajude outros tutores a reconhecer o lugar.';

  async function enviar(origem: 'galeria' | 'camera') {
    if (!user) return;
    try {
      const foto = await escolherFoto(origem, true);
      if (!foto) return;
      setEnviando(true);
      await enviarFotoLugar(user.id, lugarId, foto);
      setEnvio({ status: 'em_analise', motivo: null });
    } catch (e) {
      Alert.alert('A foto não foi enviada', mensagemDeErro(e instanceof Error ? e.message : 'Tente novamente.'));
    } finally {
      setEnviando(false);
    }
  }

  function perguntar() {
    Alert.alert(
      'Foto do local',
      'Envie uma foto sua, da fachada ou do espaço, sem rosto de pessoas. Depois de aprovada, todos no PetLive podem ver.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Galeria', onPress: () => void enviar('galeria') },
        { text: 'Câmera', onPress: () => void enviar('camera') },
      ],
    );
  }

  return <CaixaFoto titulo={enviando ? 'Enviando a foto…' : titulo} sub={apoio} carregando={enviando} desabilitado={emAnalise} onPress={perguntar} />;
}
