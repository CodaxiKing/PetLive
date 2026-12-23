import { Linha, Lista, SecaoRotulo } from '../src/components/Design';
import { Campo } from '../src/components/Campo';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { Tocavel } from '../src/components/Animacoes';
import { HeroiOnda } from '../src/components/HeroiOnda';
import { Icone } from '../src/components/Icone';
import { ATALHOS, GRUPOS, type Atalho, type Grupo } from '../src/atalhos/lista';
import { usePets } from '../src/pets/PetsProvider';
import { colors } from '../src/theme/colors';
import { fontFamily } from '../src/theme/typography';

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Os quatro primeiros de cada assunto viram blocos coloridos; o resto fica em lista. */
const DESTAQUES = ['Carteirinha', 'Medicamentos', 'Minha Saúde', 'Relatório veterinário', 'Cuidados de hoje', 'Lembretes', 'Alimentação', 'Atividades', 'Lugares', 'Pet friendly', 'Passeios', 'Viagem'];
const CORES: Record<Grupo, { fundo: string; icone: string; tom: 'saude' | 'roxo' | 'azul' }> = {
  'Saúde': { fundo: colors.healthSurface, icone: colors.healthText, tom: 'saude' },
  'Dia a dia': { fundo: colors.premiumSurface, icone: colors.premiumText, tom: 'roxo' },
  'Descubra': { fundo: colors.primarySurface, icone: colors.primaryDeep, tom: 'azul' },
  'Passeios e lugares': { fundo: colors.primarySurface, icone: colors.primaryDeep, tom: 'azul' },
};

export default function TodosAtalhos() {
  const { petAtivo } = usePets();
  const [busca, setBusca] = useState('');
  const petId = petAtivo?.id ?? null;
  const termo = semAcento(busca.trim());
  const achados = termo ? ATALHOS.filter((a) => semAcento(`${a.nome} ${a.descricao}`).includes(termo)) : [];
  const sos = ATALHOS.find((a) => a.claro);
  const abrir = (a: Atalho) => router.push(a.destino(petId));

  return (
    <View style={estilos.tela}>
      <HeroiOnda icone="grade" subtitulo="Encontre o que precisa" titulo="Todos os atalhos" />
      <ScrollView contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Campo rotulo="Buscar" icone={<Icone nome="busca" size={20} />} value={busca} onChangeText={setBusca} placeholder="Vacina, ração, passeio…" autoCorrect={false} returnKeyType="search" />
        {termo ? (
          achados.length ? (
            <Lista>
              {achados.map((a) => <Linha key={a.nome} icone={a.icone} tom={a.grupo ? CORES[a.grupo].tom : 'perigo'} titulo={a.nome} sub={a.descricao} onPress={() => abrir(a)} />)}
            </Lista>
          ) : <Text style={estilos.vazio}>Nenhum atalho com “{busca.trim()}”. Tente outra palavra.</Text>
        ) : (
          <>
            {sos ? (
              <Tocavel accessibilityRole="button" accessibilityLabel={`${sos.nome}: ${sos.descricao}`} onPress={() => abrir(sos)} style={estilos.sos}>
                <Icone nome="alerta" size={24} cor={colors.white} espessura={2.4} />
                <View style={estilos.flex}>
                  <Text style={[estilos.nome, estilos.textoClaro]}>{sos.nome}</Text>
                  <Text style={[estilos.descricao, estilos.textoClaro]}>{sos.descricao}</Text>
                </View>
              </Tocavel>
            ) : null}
            {GRUPOS.map((grupo) => {
              const cores = CORES[grupo];
              const doGrupo = ATALHOS.filter((a) => a.grupo === grupo);
              return (
                <View key={grupo} style={estilos.grupo}>
                  <SecaoRotulo texto={grupo} />
                  {doGrupo.some((a) => DESTAQUES.includes(a.nome)) ? <View style={estilos.grade}>
                    {doGrupo.filter((a) => DESTAQUES.includes(a.nome)).map((a) => (
                      <Tocavel key={a.nome} accessibilityRole="button" accessibilityLabel={`${a.nome}: ${a.descricao}`} onPress={() => abrir(a)} estiloExterno={estilos.celula} style={[estilos.bloco, { backgroundColor: cores.fundo }]}>
                        <Icone nome={a.icone} size={24} cor={cores.icone} espessura={2.2} />
                        <Text style={estilos.nome}>{a.nome}</Text>
                        <Text style={estilos.descricao}>{a.descricao}</Text>
                      </Tocavel>
                    ))}
                  </View> : null}
                  <Lista>
                    {doGrupo.filter((a) => !DESTAQUES.includes(a.nome)).map((a) => <Linha key={a.nome} icone={a.icone} tom={cores.tom} titulo={a.nome} sub={a.descricao} onPress={() => abrir(a)} />)}
                  </Lista>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  conteudo: { gap: 16, paddingHorizontal: 20, paddingBottom: 48 },
  sos: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.emergency },
  grupo: { gap: 12 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  celula: { flexBasis: '46%', flexGrow: 1 },
  bloco: { flex: 1, minHeight: 124, borderRadius: 24, padding: 16, gap: 4 },
  nome: { fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 22, color: colors.black },
  descricao: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.text },
  textoClaro: { color: colors.white },
  vazio: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center', paddingVertical: 24 },
});
