import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { BotaoPrimario } from '../components/BotaoPrimario';
import { Campo } from '../components/Campo';
import { Aviso } from '../components/Design';
import { mensagemDeErro } from '../lib/cacheOffline';
import { textoDeErro } from '../lib/erros';
import { telefoneValido } from '../lib/mascaras';
import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';

/**
 * Pede o celular do tutor só onde ele serve (ficha para a clínica, SOS, pet
 * perdido e QR da coleira), em vez de no cadastro. Não aparece para quem já
 * tem o número no perfil e nunca impede de seguir sem ele.
 */
export function PedirTelefone({ motivo }: { motivo: string }) {
  const { user } = useAuth();
  const [falta, setFalta] = useState(false);
  const [telefone, setTelefone] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const tutorId = user?.id;

  useEffect(() => {
    if (!tutorId) return;
    let vivo = true;
    supabase
      .from('profiles')
      .select('telefone')
      .eq('id', tutorId)
      .maybeSingle()
      .then(
        ({ data, error }) => {
          if (vivo && !error) setFalta(!(data as { telefone: string | null } | null)?.telefone?.trim());
        },
        () => undefined,
      );
    return () => {
      vivo = false;
    };
  }, [tutorId]);

  async function salvar() {
    if (!tutorId || salvando) return;
    if (!telefoneValido(telefone)) return setErro('Digite o celular com DDD, como (21) 99999-9999.');
    setSalvando(true);
    setErro(null);
    try {
      const { error } = await supabase.from('profiles').update({ telefone }).eq('id', tutorId);
      if (error) throw error;
      setSalvo(true);
    } catch (e) {
      setErro(mensagemDeErro(textoDeErro(e)));
    } finally {
      setSalvando(false);
    }
  }

  if (!falta) return null;
  if (salvo) return <Aviso tom="ok" titulo="Celular salvo" sub="Você pode mudar em Perfil, Editar perfil." />;
  return (
    <View style={estilos.cartao}>
      <Aviso tom="azul" icone="telefone" titulo="Qual é o seu celular?" sub={`${motivo} É opcional.`} />
      <Campo rotulo="Celular com DDD" placeholder="(21) 99999-9999" mascara="telefone" autoComplete="tel" value={telefone} onChangeText={setTelefone} erro={erro} />
      <BotaoPrimario titulo="Salvar celular" claro carregando={salvando} onPress={salvar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { gap: 12, backgroundColor: colors.surface, borderRadius: 24, padding: 14 },
});
