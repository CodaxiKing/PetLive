import { useCallback, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import { garantirCanal } from '../src/notificacoes/notificacoes';
import { atualizarPush } from '../src/notificacoes/push';
import { BotaoPrimario } from '../src/components/BotaoPrimario';
import { Apoio, BotaoLinha, Etiqueta, Linha, Lista } from '../src/components/Design'
import { HeroiOnda } from '../src/components/HeroiOnda';
import { type NomeIcone } from '../src/components/Icone';
import { usePets } from '../src/pets/PetsProvider';
import { registrarConsentimento, type TipoConsentimento } from '../src/privacidade/consentimentos';
import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/tokens';

type Estado = 'pendente' | 'concedida' | 'negada' | 'adiada';

type Permissao = {
  chave: 'avisos' | 'localizacao';
  consentimento: TipoConsentimento;
  titulo: string;
  descricao: string;
  icone: NomeIcone;
  fundo: string;
  consultar: () => Promise<{ status: string; canAskAgain: boolean }>;
  pedir: () => Promise<{ status: string; canAskAgain: boolean }>;
};

const PERMISSOES: Permissao[] = [
  {
    chave: 'avisos',
    consentimento: 'avisos_push',
    titulo: 'Avisos',
    descricao: 'Lembretes de vacina, vermífugo e remédio na hora certa.',
    icone: 'sino',
    fundo: '#FFF0C9',
    consultar: () => Notifications.getPermissionsAsync(),
    pedir: async () => {
      await garantirCanal();
      return Notifications.requestPermissionsAsync();
    },
  },
  {
    chave: 'localizacao',
    consentimento: 'localizacao',
    titulo: 'Localização ao usar o app',
    descricao: 'Clínicas, petshops e o SOS com a clínica 24 h mais perto.',
    icone: 'local',
    fundo: '#E0F1FA',
    consultar: () => Location.getForegroundPermissionsAsync(),
    pedir: () => Location.requestForegroundPermissionsAsync(),
  },
];

function traduzir(status: string): Estado {
  if (status === 'granted') return 'concedida';
  if (status === 'denied') return 'negada';
  return 'pendente';
}

/**
 * Permissões do app (tela 98, protótipo PermissoesApp; board P0 "Tela de
 * permissões: avisos e localização ao usar o app"). Explica cada pedido
 * antes do diálogo do sistema; "Agora não" não pergunta nada ao sistema.
 * Câmera e fotos só são pedidas na hora de usar.
 */
export default function Permissoes() {
  const { primeiroAcesso } = useLocalSearchParams<{ primeiroAcesso?: string }>();
  const { pets } = usePets();
  const ehPrimeiroAcesso = primeiroAcesso === '1';

  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const [podePerguntar, setPodePerguntar] = useState<Record<string, boolean>>({});
  const [pedindo, setPedindo] = useState<string | null>(null);

  const recarregar = useCallback(() => {
    for (const permissao of PERMISSOES) {
      permissao.consultar().then(
        (resultado) => {
          setEstados((atual) =>
            // "Agora não" vale até sair da tela, se o sistema ainda não sabe.
            atual[permissao.chave] === 'adiada' && resultado.status === 'undetermined'
              ? atual
              : {
                  ...atual,
                  // Android 13+: "negada" antes de perguntar, mas ainda pode
                  // perguntar. Só conta como recusa depois do diálogo.
                  [permissao.chave]:
                    resultado.status === 'denied' && resultado.canAskAgain
                      ? 'pendente'
                      : traduzir(resultado.status),
                },
          );
          setPodePerguntar((atual) => ({ ...atual, [permissao.chave]: resultado.canAskAgain }));
        },
        () => undefined,
      );
    }
  }, []);

  useFocusEffect(recarregar);

  async function permitir(permissao: Permissao) {
    if (pedindo) return;
    // Negada sem poder perguntar de novo: só pelas configurações do sistema.
    if (estados[permissao.chave] === 'negada' && podePerguntar[permissao.chave] === false) {
      Linking.openSettings().catch(() => undefined);
      return;
    }
    setPedindo(permissao.chave);
    try {
      const resultado = await permissao.pedir();
      const estado = traduzir(resultado.status);
      setEstados((atual) => ({ ...atual, [permissao.chave]: estado }));
      setPodePerguntar((atual) => ({ ...atual, [permissao.chave]: resultado.canAskAgain }));
      // Registro do consentimento (LGPD); falha de rede não trava a tela.
      if (estado !== 'pendente') {
        await registrarConsentimento(permissao.consentimento, estado === 'concedida').catch(() => undefined);
        if (permissao.chave === 'avisos') atualizarPush();
      }
    } catch {
      // O sistema recusou o pedido (ex.: web); a tela segue com o estado anterior.
    } finally {
      setPedindo(null);
    }
  }

  function continuar() {
    if (ehPrimeiroAcesso) {
      // Ordem do cadastro (BUSINESS.md 5.43): Termos, Permissões, Cadastro do pet, Início.
      router.replace(pets.length === 0 ? '/pet/novo?primeiroAcesso=1' : '/inicio');
    } else {
      router.back();
    }
  }

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="escudo" subtitulo="Para funcionar melhor" titulo="Permissões" semVoltar={ehPrimeiroAcesso} />

      <ScrollView contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
        <Lista>
          {PERMISSOES.map((permissao) => {
            const estado = estados[permissao.chave] ?? 'pendente';
            return (
              <Linha
                key={permissao.chave}
                titulo={permissao.titulo}
                sub={permissao.descricao}
                icone={permissao.icone}
                tom={permissao.chave === 'avisos' ? 'atencao' : 'azul'}
                direita={estado === 'concedida' ? (
                  <Etiqueta texto="Permitido" tom="ok" />
                ) : (
                  <BotaoLinha
                    texto={estado === 'negada' && podePerguntar[permissao.chave] === false ? 'Ajustes' : 'Permitir'}
                    desabilitado={pedindo !== null}
                    onPress={() => permitir(permissao)}
                  />
                )}
              />
            );
          })}
        </Lista>

        <Apoio texto="Câmera e fotos só são pedidas na hora de usar, por exemplo para a foto do pet. Você pode mudar tudo nos ajustes do celular." />
      </ScrollView>

      <View style={estilos.rodape}>
        <BotaoPrimario titulo="Continuar" onPress={continuar} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: spacing.lg, gap: 12 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
});
