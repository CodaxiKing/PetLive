import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { IconeSino } from '../../src/components/Layout';
import { Icone, type NomeIcone } from '../../src/components/Icone';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { Etiqueta, HeroiMarca, Linha, Lista, SecaoRotulo, TextoFim } from '../../src/components/Design';
import { useArtigos } from '../../src/academy/dados';
import { artigosParaOPet, idadeEmMeses } from '../../src/academy/regras';
import { idadePeso } from '../../src/pets/fichaEmergencia';
import { Surgir, Tocavel } from '../../src/components/Animacoes';
import { AvisoOffline } from '../../src/components/AvisoOffline';
import { itensEmAndamento, type ItemAndamento } from '../../src/inicio/emAndamento';
import { PrimeirosPassos } from '../../src/inicio/CartaoPrimeirosPassos';
import { primeirosPassos } from '../../src/inicio/primeirosPassos';
import { minhasSolicitacoes } from '../../src/loja/loja';
import { meusPedidosAlbumTodos } from '../../src/pets/albumPedido';
import { chegadaAtual } from '../../src/sos/chegada';
import { AVISO_SEM_SALVAR } from '../../src/lib/cacheOffline';
import { useLembretes } from '../../src/lembretes/LembretesProvider';
import type { Lembrete, TipoLembrete } from '../../src/lembretes/types';
import { AvatarPet } from '../../src/pets/AvatarPet';
import { BotaoPerfil } from '../../src/perfil/BotaoPerfil';
import {
  antirrabicaEmDia,
  proximaVacina,
  seloProximaVacina,
} from '../../src/pets/carteirinha';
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
 * Início (redesenho, canvas Início): topo azul da marca com o menu, os pets
 * e o sino; o título diz quantos cuidados há hoje. Abaixo, a lista do dia
 * (tocar marca como feito) com o diário, o pet num cartão e uma leitura da
 * Academy para ele. Os atalhos ficam numa tela própria.
 */
export default function Inicio() {
  const router = useRouter();
  const { user } = useAuth();

  const { pets, petAtivo, definirPetAtivo, seniores } = usePets();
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
        .then(() => carregarDosesHoje(lista.map((r) => r.id)))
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
  const proxima = proximaVacina(vacinas);
  const nomePet = petAtivo?.nome ?? 'seu pet';

  function feito(item: ItemHoje) {
    if (concluindo) return;
    setConcluindo(item.chave);
    const salvar =
      item.tipo === 'lembrete'
        ? concluirLembrete(item.lembrete)
        : confirmarDose(item.dose.id).then(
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
  const tituloHoje =
    hoje.length === 0 ? 'Nada pendente hoje' : hoje.length === 1 ? '1 cuidado hoje' : `${hoje.length} cuidados hoje`;
  const seloPet = proxima
    ? { texto: seloProximaVacina(proxima), tom: 'atencao' as const }
    : antirrabicaEmDia(vacinas)
      ? { texto: 'Saúde em dia', tom: 'ok' as const }
      : null;
  const pronome = petAtivo?.sexo === 'femea' ? 'a' : 'o';

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} showsVerticalScrollIndicator={false}>
      <HeroiMarca>
        <View style={estilos.topo}>
          <BotaoPerfil />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={estilos.flex} contentContainerStyle={estilos.pets}>
            {pets.map((pet) => {
              const ativo = pet.id === petAtivo?.id;
              return (
                <Tocavel
                  key={pet.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  accessibilityLabel={ativo ? `Abrir ${pet.nome}` : `Mostrar ${pet.nome}`}
                  onPress={() =>
                    ativo ? router.push({ pathname: '/pet/[id]', params: { id: pet.id } }) : definirPetAtivo(pet.id)
                  }
                  style={[estilos.petChip, ativo ? estilos.petChipAtivo : estilos.petChipInativo]}
                >
                  <AvatarPet especie={pet.especie} foto={pet.foto_url} size={32} borda={pet.borda} />
                  <Text style={estilos.petNome} numberOfLines={1}>{pet.nome}</Text>
                  {seniores.has(pet.id) ? <Text style={estilos.etiquetaSenior}>Sênior</Text> : null}
                </Tocavel>
              );
            })}
            <Tocavel
              accessibilityRole="button"
              accessibilityLabel="Adicionar pet"
              onPress={() => router.push('/pet/novo')}
              style={[estilos.petChip, estilos.petChipInativo, estilos.petMais]}
            >
              <Icone nome="cruz" size={16} espessura={2.4} />
            </Tocavel>
          </ScrollView>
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
        <Surgir style={estilos.titulos}>
          <Text style={estilos.data} numberOfLines={1}>
            {nomeTutor ? `${ola}, ${nomeTutor} · ${dataTexto}` : dataTexto}
          </Text>
          <Text style={estilos.titulo} accessibilityRole="header">{tituloHoje}</Text>
        </Surgir>
      </HeroiMarca>

      <View style={estilos.corpo}>
        <AvisoOffline />

        <Surgir indice={0}>
          <View style={estilos.cartao}>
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
                  <View key={item.chave} style={i > 0 ? estilos.divisoria : null}>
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
                  </View>
                );
              })
            )}
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/lembretes')} style={estilos.verTudo}>
              <Text style={estilos.verTudoTexto}>Ver todos os lembretes</Text>
            </Pressable>
            {petAtivo ? (
              <BotaoPrimario
                titulo={diarioHoje ? 'Ver o diário de hoje' : 'Registrar como foi o dia'}
                onPress={() =>
                  router.push(
                    diarioHoje === false
                      ? { pathname: '/pet/[id]/diario/registro', params: { id: petAtivo.id } }
                      : { pathname: '/pet/[id]/diario', params: { id: petAtivo.id } },
                  )
                }
              />
            ) : null}
          </View>
        </Surgir>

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

        {petAtivo ? (
          <Surgir indice={1}>
            <Tocavel
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${petAtivo.nome}`}
              onPress={() => router.push({ pathname: '/pet/[id]', params: { id: petAtivo.id } })}
              escala={0.98}
              style={estilos.petCartao}
            >
              <AvatarPet especie={petAtivo.especie} foto={petAtivo.foto_url} size={56} borda={petAtivo.borda} />
              <View style={estilos.flex}>
                <Text style={estilos.petCartaoNome} numberOfLines={1}>{petAtivo.nome}</Text>
                <Text style={estilos.petCartaoSub} numberOfLines={1}>
                  {[petAtivo.raca, idadePeso(petAtivo)].filter(Boolean).join(' · ') || 'Ver perfil'}
                </Text>
              </View>
              {seloPet ? <Etiqueta texto={seloPet.texto} tom={seloPet.tom} /> : null}
            </Tocavel>
          </Surgir>
        ) : null}

        {sugestao && petAtivo ? (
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

        <Lista>
          <Linha
            titulo="Todos os atalhos"
            sub="Vacinas, remédios, passeios e mais"
            icone="grade"
            tom="neutro"
            onPress={() => router.push('/atalhos')}
          />
        </Lista>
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
  pets: { gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  petChip: { height: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 14 },
  petChipAtivo: { backgroundColor: colors.white },
  petChipInativo: { backgroundColor: 'rgba(255,255,255,0.6)' },
  petMais: { width: 44, paddingLeft: 0, paddingRight: 0, justifyContent: 'center' },
  petNome: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.black, maxWidth: 110 },
  etiquetaSenior: {
    fontFamily: fontFamily.bold,
    fontSize: 10,
    color: colors.warningText,
    backgroundColor: colors.warningSurface,
    borderRadius: 999,
    overflow: 'hidden',
    paddingVertical: 2,
    paddingHorizontal: 7,
  },
  titulos: { marginTop: 18, gap: 4 },
  data: { fontFamily: fontFamily.semiBold, fontSize: 15, color: colors.primaryDark },
  titulo: { fontFamily: fontFamily.extraBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: colors.black },
  corpo: { paddingHorizontal: 20, gap: 14, marginTop: 2 },
  cartao: { backgroundColor: colors.surface, borderRadius: 22, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 16, gap: 8 },
  divisoria: { borderTopWidth: 1, borderTopColor: colors.border },
  verTudo: { alignSelf: 'flex-start', paddingVertical: 4 },
  verTudoTexto: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.primaryDeep },
  petCartao: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderRadius: 22, padding: 16 },
  petCartaoNome: { fontFamily: fontFamily.bold, fontSize: 16, color: colors.black },
  petCartaoSub: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted, marginTop: 2 },
  respiro: { height: 110 },
});
