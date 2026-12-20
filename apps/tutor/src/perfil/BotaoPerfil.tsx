import { useCallback, useState } from 'react';
import { Image, StyleSheet, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { Tocavel } from '../components/Animacoes';
import { supabase } from '../lib/supabase';
import { colors } from '../theme/colors';
import { shadow } from '../theme/tokens';
import { fontFamily } from '../theme/typography';
import { urlFotoPerfil } from './foto';

/**
 * Foto do tutor no topo do Início: abre o Perfil, que saiu do menu inferior
 * para o SOS ficar no centro. Sem foto, mostra a inicial do nome.
 */
export function BotaoPerfil({ nome }: { nome: string }) {
  const { user } = useAuth();
  const [foto, setFoto] = useState<string | null>(null);

  // Recarrega ao voltar: a foto pode ter mudado em Meus dados.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let vivo = true;
      supabase
        .from('profiles')
        .select('avatar_url')
        .eq('id', user.id)
        .maybeSingle()
        .then(({ data }) => urlFotoPerfil(data?.avatar_url))
        .then(
          (url) => vivo && setFoto(url),
          () => undefined,
        );
      return () => {
        vivo = false;
      };
    }, [user]),
  );

  const inicial = (nome.trim().charAt(0) || user?.email?.charAt(0) || '?').toUpperCase();

  return (
    <Tocavel
      accessibilityRole="button"
      accessibilityLabel="Abrir perfil"
      onPress={() => router.push('/perfil')}
      style={estilos.botao}
    >
      {foto ? (
        <Image source={{ uri: foto }} style={estilos.foto} accessibilityIgnoresInvertColors />
      ) : (
        <Text style={estilos.inicial}>{inicial}</Text>
      )}
    </Tocavel>
  );
}

const estilos = StyleSheet.create({
  botao: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...shadow.card,
  },
  foto: { width: 46, height: 46, borderRadius: 23 },
  inicial: { fontFamily: fontFamily.bold, fontSize: 18, color: colors.black },
});
