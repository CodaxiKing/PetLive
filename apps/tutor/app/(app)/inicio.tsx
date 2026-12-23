import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { IconeSino } from '../../src/components/Layout';
import { type NomeIcone } from '../../src/components/Icone';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Etiqueta, HeroiMarca, Linha, Lista, SecaoRotulo, TextoFim, TONS } from '../../src/components/Design';
import { useArtigos } from '../../src/academy/dados';
import { artigosParaOPet, idadeEmMeses } from '../../src/academy/regras';
import { Surgir, Tocavel } from '../../src/components/Animacoes';
import { AvisoOffline } from '../../src/components/AvisoOffline';
import { itensEmAndamento, type ItemAndamento } from '../../src/inicio/emAndamento';
import { CartaoClima } from '../../src/clima/CartaoClima';
import { AcoesRapidas } from '../../src/inicio/AcoesRapidas';
import { CartaoComecar } from '../../src/inicio/CartaoComecar';
import { conviteDaVez } from '../../src/inicio/explorar';
import { useExplorar } from '../../src/inicio/useExplorar';
import { useRecurso } from '../../src/lib/configApp';
import { PrimeirosPassos } from '../../src/inicio/CartaoPrimeirosPassos';
import { SeletorPet } from '../../src/inicio/SeletorPet';
import { primeirosPassos } from '../../src/inicio/primeirosPassos';
import { minhasSolicitacoes } from '../../src/loja/loja';
import { meusPedidosAlbumTodos } from '../../src/pets/albumPedido';
import { chegadaAtual } from '../../src/sos/chegada';
import { AVISO_SEM_SALVAR } from '../../src/lib/cacheOffline';
import { useLembretes } from '../../src/lembretes/LembretesProvider';
import type { Lembrete, TipoLembrete } from '../../src/lembretes/types';
import { BotaoPerfil } from '../../src/perfil/BotaoPerfil';
import { AvatarPet } from '../../src/pets/AvatarPet';
import { usePets } from '../../src/pets/PetsProvider';
import { contarNaoLidos } from '../../src/notificacoes/caixa';
import { sincronizarDoses } from '../../src/notificacoes/doses';
import {
  carregarDosesHoje,
  confirmarDose,
  emTratamentoHoje,
  garantirDosesHoje,
  type DoseHoje,
} from '../../src/remedios/doses';
import { useRemedios } from '../../src/remedios/RemediosProvider';
import { useVacinas } from '../../src/saude/VacinasProvider';
import { petsComRegistro } from '../../src/saude/diario';
import { isoLocal } from '../../src/saude/diarioRegras';
import { colors } from '../../src/theme/colors';
import { shadow } from '../../src/theme/tokens';
import { fontFamily } from '../../src/theme/typography';
import { textoDeErro } from '../../src/lib/erros';

/** Item da lista Hoje: lembrete ou dose de remédio do pet escolhido. */
type ItemHoje =
  | { tipo: 'lembrete'; chave: string; titulo: string; quando: string; icone: NomeIcone; lembrete: Lembrete }
  | { tipo: 'dose'; chave: string; titulo: string; quando: string; icone: NomeIcone; dose: DoseHoje };

const ICONE_TIPO: Record<TipoLembrete, NomeIcone> = {
  vacina: 'vacina',
  vermifugo: 'capsula',
  consulta: 'cruz',
  banho_tosa: 'gota',
  outro: 'sino',
};

function saudacao(): string {
  const hora = new Date().getHours();
  if (hora < 12) return 'Bom dia';
  if (hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

function fimDeHoje(): number {
  const fim = new Date();
  fim.setHours(23, 59, 59, 999);
  return fim.getTime();
}

/** "hoje, 9:00" ou "atrasado desde 12/10". */
function quandoHoje(iso: string): string {
  const data = new Date(iso);
  const inicioDeHoje = new Date();
  inicioDeHoje.setHours(0, 0, 0, 0);
  if (data < inicioDeHoje) {
    return `atrasado desde ${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}`;
  }
  return `hoje, ${data.getHours()}:${String(data.getMinutes()).padStart(2, '0')}`;
}

/**
 * Início (redesenho, canvas "telas do app"): topo azul da marca com o menu, os
 * pets e o sino, a foto do pet e uma frase dizendo quantos cuidados faltam.
 * Abaixo, a lista do dia, com o próximo cuidado em destaque, e as quatro ações
 * de saúde mais usadas. Depois da primeira semana entram um convite por vez
 * (lojas, eventos, adoção) e uma leitura da Academy. O resto fica em "Ver tudo".
 */
export default function Inicio() {
  const router = useRouter();
  const { user } = useAuth();

  const { pets, petsMemoria, petAtivo, carregando: carregandoPets, erro: erroPets } = usePets();
  // Lojas, eventos e adoção entram depois do essencial, um convite por vez.
  const explorar = useExplorar();
  const comComunidade = useRecurso('comunidade', false);
  const [abertura] = useState(() => Date.now());
  const convite = conviteDaVez(user?.created_at, comComunidade, abertura);
  // Só afirma que não há pet depois de consultar com sucesso.
  const semPet = !carregandoPets && !erroPets && pets.length === 0 && petsMemoria.length === 0;
  const { lembretes, concluirLembrete, carregando: carregandoLembretes } = useLembretes();
  const { remedios } = useRemedios();
  const [doses, setDoses] = useState<DoseHoje[]>([]);
  const [naoLidos, setNaoLidos] = useState(0);

  // Diário de saúde: o pet escolhido já tem registro hoje? Null enquanto não se sabe.
  const [diarioHoje, setDiarioHoje] = useState<boolean | null>(null);
  const idPetAtivo = petAtivo?.id;
  useFocusEffect(
    useCallback(() => {
      if (!idPetAtivo) return;
      let vivo = true;
      setDiarioHoje(null);
      petsComRegistro([idPetAtivo], isoLocal(new Date())).then(
        (feitos) => {
          if (vivo) setDiarioHoje(feitos.has(idPetAtivo));
        },
        () => undefined,
      );
      return () => {
        vivo = false;
      };
    }, [idPetAtivo]),
  );

  // Ponto vermelho no sino: avisos ainda não lidos na caixa.
  useFocusEffect(
    useCallback(() => {
      contarNaoLidos().then(setNaoLidos);
    }, []),
  );

  // Em andamento: pedido, Pix por pagar, ida à clínica. Falha de rede só esconde a seção.
  const [andamento, setAndamento] = useState<ItemAndamento[]>([]);
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      Promise.all([
        minhasSolicitacoes().catch(() => []),
        chegadaAtual().catch(() => null),
        meusPedidosAlbumTodos().catch(() => []),
      ]).then(([pedidos, chegada, albuns]) => {
        if (vivo) setAndamento(itensEmAndamento(pedidos, chegada, albuns));
      });
      return () => {
        vivo = false;
      };
    }, []),
  );
  const { vacinas, carregando: carregandoVacinas } = useVacinas();
  const [ola] = useState(saudacao);
  const [limiteHoje] = useState(fimDeHoje);
  const [concluindo, setConcluindo] = useState<string | null>(null);

  // Doses de hoje dos remédios do pet escolhido (geradas como em Medicamentos).
  const emCurso = remedios.filter(emTratamentoHoje);
  const idsRemedios = emCurso.map((r) => r.id).join(',');
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      const lista = remedios.filter((r) => idsRemedios.split(',').includes(r.id));
      garantirDosesHoje(lista)
        .catch(() => undefined)
        .then(() => carregarDosesHoje(lista))
        .then(
          (achadas) => {
            if (vivo) setDoses(achadas);
          },
          () => undefined,
        );
      return () => {
        vivo = false;
      };
    }, [idsRemedios, remedios]),
  );

  // "Hoje" segue o pet escolhido no topo (BUSINESS.md 5.43): os lembretes dele
  // (e os sem pet) e as doses que faltam, na ordem do horário.
  const hoje: ItemHoje[] = [
    ...lembretes
      .filter((l) => (l.pet_id === null || l.pet_id === petAtivo?.id) && new Date(l.proxima_em).getTime() <= limiteHoje)
      .map((l): ItemHoje => ({ tipo: 'lembrete', chave: l.id, titulo: l.titulo, quando: l.proxima_em, icone: ICONE_TIPO[l.tipo], lembrete: l })),
    ...doses
      .filter((d) => !d.confirmada_em && !d.pulada)
      .map((d): ItemHoje => ({
        tipo: 'dose',
        chave: d.id,
        titulo: remedios.find((r) => r.id === d.medication_id)?.nome ?? 'Remédio',
        quando: d.prevista_para,
        icone: 'capsula',
        dose: d,
      })),
  ]
    .sort((a, b) => new Date(a.quando).getTime() - new Date(b.quando).getTime())
    .slice(0, 4);
  const nomePet = petAtivo?.nome ?? 'seu pet';

  function feito(item: ItemHoje) {
    if (concluindo) return;
    setConcluindo(item.chave);
    const salvar =
      item.tipo === 'lembrete'
        ? concluirLembrete(item.lembrete)
        : confirmarDose(item.dose).then(
            () => {
              setDoses((atual) => atual.filter((d) => d.id !== item.dose.id));
              // Dose dada antes da hora: a notificação dela não toca mais.
              sincronizarDoses().catch(() => undefined);
              return true;
            },
            (e: unknown) => {
              // Guarda compartilhada: outra pessoa já deu esta dose.
              const msg = textoDeErro(e, '');
              if (!msg.includes('já marcou')) return false;
              setDoses((atual) => atual.filter((d) => d.id !== item.dose.id));
              sincronizarDoses().catch(() => undefined);
              Alert.alert('Dose já dada', msg);
              return true;
            },
          );
    salvar
      .then((ok) => {
        if (!ok) Alert.alert('Não deu para salvar', AVISO_SEM_SALVAR);
      })
      .finally(() => setConcluindo(null));
  }

  const dataHoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const dataTexto = dataHoje.charAt(0).toUpperCase() + dataHoje.slice(1);
  const nomeTutor =
    (typeof user?.user_metadata?.nome === 'string' && user.user_metadata.nome.trim().split(' ')[0]) ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim().split(' ')[0]) ||
    '';

  const artigos = useArtigos();
  const sugestao = petAtivo
    ? artigosParaOPet(
        artigos,
        { especie: petAtivo.especie, idadeMeses: idadeEmMeses(petAtivo.nascimento, new Date()), raca: petAtivo.raca, condicoes: [] },
        1,
      )[0]
    : undefined;
  const pronome = petAtivo?.sexo === 'femea' ? 'a' : 'o';
  const paraQuem = petAtivo ? ` para ${pronome} ${petAtivo.nome}` : '';
  const tituloHoje =
    hoje.length === 0
      ? petAtivo
        ? `${petAtivo.nome} está com tudo em dia`
        : semPet
          ? 'Que bom ter você aqui'
          : 'Nada pendente hoje'
      : hoje.length === 1
        ? `Falta 1 cuidado${paraQuem}`
        : `Faltam ${hoje.length} cuidados${paraQuem}`;

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
      <HeroiMarca>
        <View style={estilos.topo}>
          <BotaoPerfil />
          <View style={estilos.flex}>
            <SeletorPet />
          </View>
          <Tocavel
            accessibilityRole="button"
            accessibilityLabel={naoLidos > 0 ? `Avisos, ${naoLidos} ${naoLidos === 1 ? 'novo' : 'novos'}` : 'Avisos'}
            onPress={() => router.push('/avisos/caixa')}
            style={estilos.botaoRedondo}
          >
            <IconeSino size={22} />
            {naoLidos > 0 ? <View style={estilos.pontoSino} /> : null}
          </Tocavel>
        </View>
        <Surgir style={estilos.saudacao}>
          <View style={estilos.flex}>
            <Text style={estilos.data} numberOfLines={1}>{nomeTutor ? `${ola}, ${nomeTutor}` : ola}</Text>
            <Text style={estilos.titulo} accessibilityRole="header">{tituloHoje}</Text>
          </View>
          {petAtivo ? (
            <Tocavel
              accessibilityRole="button"
              accessibilityLabel={`Abrir o perfil ${petAtivo.sexo === 'femea' ? 'da' : 'do'} ${petAtivo.nome}`}
              onPress={() => router.push({ pathname: '/pet/[id]', params: { id: petAtivo.id } })}
              style={estilos.retrato}
            >
              <AvatarPet especie={petAtivo.especie} foto={petAtivo.foto_url} size={104} borda={petAtivo.borda} />
            </Tocavel>
          ) : null}
        </Surgir>
      </HeroiMarca>

      <View style={estilos.corpo}>
        <AvisoOffline />
        <CartaoClima />

        {semPet ? <CartaoComecar /> : null}

        {semPet && hoje.length === 0 ? null : <Surgir indice={0}>
          <View style={estilos.cartao}>
            <View style={estilos.cabecaHoje}>
              <View style={estilos.flex}>
                <Text style={estilos.hoje} accessibilityRole="header">Hoje</Text>
                <Text style={estilos.dataHoje}>{dataTexto}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push('/lembretes')} style={estilos.verTudo}>
                <Text style={estilos.verTudoTexto}>Ver todos</Text>
              </Pressable>
            </View>
            {hoje.length === 0 ? (
              <Linha
                titulo="Nada para hoje"
                sub="Toque para criar um lembrete"
                icone="check"
                tom="ok"
                onPress={() => router.push('/lembretes/novo')}
              />
            ) : (
              hoje.map((item, i) => {
                const pet = item.tipo === 'dose' ? petAtivo : pets.find((p) => p.id === item.lembrete.pet_id);
                const quando = quandoHoje(item.quando);
                const atrasado = quando.startsWith('atrasado');
                return (
                  <View key={item.chave} style={i === 0 ? estilos.proximo : i > 1 ? estilos.divisoria : null}>
                    <Linha
                      titulo={item.titulo}
                      sub={pet && pets.length > 1 ? `${pet.nome} · ${quando}` : quando}
                      marcado={false}
                      rotuloAcessivel={`Marcar ${item.titulo} como feito`}
                      onPress={concluindo ? undefined : () => feito(item)}
                      direita={
                        atrasado ? <Etiqueta texto="Atrasado" tom="atencao" /> : <TextoFim texto={quando.replace('hoje, ', '')} />
                      }
                    />
                    {/* O próximo da lista ganha um botão grande: é o que fazer agora. */}
                    {i === 0 ? (
                      <BotaoPrimario
                        titulo={item.tipo === 'dose' ? 'Já dei o remédio' : 'Já fiz'}
                        carregando={concluindo === item.chave}
                        onPress={() => feito(item)}
                      />
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        </Surgir>}

        {/* Só depois de carregar: um passo já feito não aparece como pendente. */}
        {petAtivo && !carregandoVacinas && !carregandoLembretes ? (
          <PrimeirosPassos
            petId={petAtivo.id}
            nomePet={nomePet}
            passos={primeirosPassos({ pet: petAtivo, vacinas: vacinas.length, lembretes })}
          />
        ) : null}

        {andamento.length ? (
          <>
            <SecaoRotulo texto="Em andamento" />
            <Lista>
              {andamento.map((item) => (
                <Linha
                  key={item.chave}
                  titulo={item.titulo}
                  sub={item.sub}
                  icone={item.urgente ? 'sino' : 'relogio'}
                  tom={item.urgente ? 'perigo' : 'azul'}
                  onPress={() => router.push(item.destino)}
                />
              ))}
            </Lista>
          </>
        ) : null}

        <Surgir indice={1}>
          <AcoesRapidas petId={petAtivo?.id ?? null} diarioHoje={diarioHoje} />
        </Surgir>

        {explorar && petAtivo ? (
          <>
            <SecaoRotulo texto="Conheça também" />
            <Lista>
              <Linha titulo={convite.titulo} sub={convite.sub} icone={convite.icone} tom={convite.tom} onPress={() => router.push(convite.destino)} />
            </Lista>
          </>
        ) : null}

        {explorar && sugestao && petAtivo ? (
          <>
            <SecaoRotulo texto={`Para ${pronome} ${petAtivo.nome}`} />
            <Lista>
              <Linha
                titulo={sugestao.titulo}
                sub={`Academy · ${sugestao.minutos} min de leitura`}
                icone="livro"
                tom="azul"
                onPress={() => router.push({ pathname: '/academy/[id]', params: { id: sugestao.id } })}
              />
            </Lista>
          </>
        ) : null}

      </View>

      {/* Espaço para o menu inferior flutuante não cobrir o conteúdo. */}
      <View style={estilos.respiro} />
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  conteudo: { paddingBottom: 130 },
  flex: { flex: 1, minWidth: 0 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  botaoRedondo: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pontoSino: {
    position: 'absolute',
    right: 10,
    top: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.emergency,
    borderWidth: 2,
    borderColor: colors.white,
  },
  saudacao: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 },
  retrato: { borderRadius: 58, borderWidth: 5, borderColor: colors.white },
  data: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 21, color: colors.primaryDark },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.black },
  corpo: { paddingHorizontal: 20, gap: 16, marginTop: 2 },
  cartao: { backgroundColor: colors.surface, borderRadius: 24, padding: 16, gap: 4, ...shadow.card },
  cabecaHoje: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  hoje: { fontFamily: fontFamily.extraBold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: colors.black },
  dataHoje: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  proximo: { backgroundColor: TONS.azul.fundo, borderRadius: 20, paddingHorizontal: 12, paddingBottom: 12, marginHorizontal: -4 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  verTudo: { minHeight: 44, justifyContent: 'center' },
  verTudoTexto: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.primaryDeep },
  respiro: { height: 110 },
});
