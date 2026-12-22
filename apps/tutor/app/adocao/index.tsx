import { Heart } from 'phosphor-react-native/src/icons/Heart';
import { shadow } from '../../src/theme/tokens';
import { Icone } from '../../src/components/Icone';
import { Aviso, Linha, Lista } from '../../src/components/Design';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { FiltrosCatalogo } from '../../src/adocao/FiltrosCatalogo';
import { FILTROS_ADOCAO, idadeAdocao, juntarPaginaAdocao, type CursorAdocao, type FiltrosAdocao, type PetAdocao } from '../../src/adocao/modelo';
import { carregarPaginaAdocao, favoritarAdocao } from '../../src/adocao/repositorio';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { colors } from '../../src/theme/colors';
import { typography, fontFamily } from '../../src/theme/typography';
import { textoDeErro } from '../../src/lib/erros';

export default function Adocao() {
  const { user, carregando } = useAuth();
  if (carregando) return <ActivityIndicator accessibilityLabel="Carregando sua conta" />;
  if (!user) return <Redirect href="/welcome" />;
  return <AdocaoDaConta key={user.id} tutorId={user.id} />;
}
function AdocaoDaConta({ tutorId }: { tutorId: string }) {
  const [filtros, setFiltros] = useState<FiltrosAdocao>({ ...FILTROS_ADOCAO }), [rascunho, setRascunho] = useState(filtros), [editando, setEditando] = useState(false);
  const painel = editando ? <FiltrosCatalogo valor={rascunho} alterar={setRascunho} aplicar={() => { setFiltros({ ...rascunho, cidade: rascunho.cidade.trim() }); setEditando(false); }} /> : null;
  return <View style={s.tela}><HeroiOnda icone="adotar" titulo="Adoção" acao={editando ? 'Fechar filtros' : 'Filtros'} onAcao={() => { if (!editando) setRascunho({ ...filtros }); setEditando(!editando); }} />
        <Catalogo key={JSON.stringify(filtros)} tutorId={tutorId} filtros={filtros} painel={painel} />
  </View>;
}
function Catalogo({ tutorId, filtros, painel }: { tutorId: string; filtros: FiltrosAdocao; painel: ReactNode }) {
  const [itens, setItens] = useState<PetAdocao[]>([]), [carregando, setCarregando] = useState(true), [paginando, setPaginando] = useState(false);
  const [mais, setMais] = useState(false), [erro, setErro] = useState<string | null>(null), [favoritando, setFavoritando] = useState<string[]>([]);
  const vida = useRef(false), epoca = useRef(0), requisicao = useRef(0), ocupado = useRef(false), cursor = useRef<CursorAdocao | null>(null), favs = useRef(new Set<string>());
  const buscar = useCallback(async (proxima = false) => {
    if (proxima && ocupado.current) return;
    const req = ++requisicao.current; ocupado.current = true;
    if (proxima) setPaginando(true); else setCarregando(true);
    setErro(null);
    try {
      const p = await carregarPaginaAdocao(tutorId, filtros, proxima ? cursor.current : null);
      if (!vida.current || requisicao.current !== req) return;
      setItens((anteriores) => proxima ? juntarPaginaAdocao(anteriores, p.itens) : p.itens); setMais(p.tem_mais);
      const ultimo = p.itens.at(-1); cursor.current = ultimo ? { criado_em: ultimo.criado_em, id: ultimo.id } : null;
    } catch (e) { if (vida.current && requisicao.current === req) setErro(textoDeErro(e, 'Tente novamente.')); }
    finally { if (vida.current && requisicao.current === req) { ocupado.current = false; setCarregando(false); setPaginando(false); } }
  }, [tutorId, filtros]);
  useFocusEffect(useCallback(() => { vida.current = true; epoca.current += 1; void buscar(); return () => { vida.current = false; epoca.current += 1; requisicao.current += 1; ocupado.current = false; }; }, [buscar]));
  async function favorito(pet: PetAdocao) {
    if (favs.current.has(pet.id)) return;
    const inicio = epoca.current;
    favs.current.add(pet.id); setFavoritando([...favs.current]); setErro(null);
    try {
      const ativo = await favoritarAdocao(tutorId, pet.id, !pet.favorito);
      if (vida.current && epoca.current === inicio) setItens((anteriores) => anteriores.flatMap((p) => p.id !== pet.id ? [p] : filtros.favoritos && !ativo ? [] : [{ ...p, favorito: ativo }]));
    } catch (e) { if (vida.current && epoca.current === inicio) setErro(textoDeErro(e, 'Não foi possível salvar o favorito.')); }
    finally { favs.current.delete(pet.id); if (vida.current) setFavoritando([...favs.current]); }
  }
  const resumo = [filtros.especie === 'cao' ? 'Cães' : filtros.especie === 'gato' ? 'Gatos' : 'Cães e gatos', filtros.filhote ? 'até 1 ano' : null,
    filtros.porte || null, filtros.sexo === 'femea' ? 'fêmeas' : filtros.sexo === 'macho' ? 'machos' : null, filtros.cidade || 'todas as cidades', filtros.favoritos ? 'meus favoritos' : null].filter(Boolean).join(' · ');
  return <FlatList numColumns={2} columnWrapperStyle={s.colunas} style={s.lista} contentContainerStyle={s.conteudo} data={carregando ? [] : itens} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled"
    refreshing={carregando && itens.length > 0} onRefresh={() => { void buscar(); }}
    ListHeaderComponent={<View style={s.cabecalho}><Aviso tom="ok" icone="escudo" titulo="Só ONGs verificadas" sub="Pets com disponibilidade confirmada nos últimos 60 dias. O PetLive não vende animais." /><Text style={s.filtro}>{resumo}</Text>{painel}
      {erro ? <View style={s.aviso}><Text accessibilityRole="alert" style={s.erro}>{erro}</Text><BotaoPrimario titulo="Atualizar lista" onPress={() => { void buscar(); }} /></View> : null}</View>}
    ListEmptyComponent={carregando ? <ActivityIndicator accessibilityLabel="Carregando pets para adoção" /> : !erro ? <Text style={s.texto}>{filtros.favoritos ? 'Nenhum favorito disponível com estes filtros. Pets adotados ou sem confirmação recente deixam de aparecer.' : 'Nenhum pet disponível com estes filtros. Tente outra cidade ou amplie a seleção.'}</Text> : undefined}
    renderItem={({ item }) => <Cartao pet={item} ocupado={favoritando.includes(item.id)} favoritar={() => { void favorito(item); }} />}
    ListFooterComponent={carregando ? undefined : <View style={s.rodape}>{mais ? <BotaoPrimario titulo="Carregar mais pets" carregando={paginando} onPress={() => { void buscar(true); }} /> : null}<Lista><Linha icone="predio" titulo="Sou de uma ONG" sub="Cadastrar pets e ver interessados" onPress={() => router.push('/ong')} /></Lista></View>} />;
}
function Cartao({ pet, ocupado, favoritar }: { pet: PetAdocao; ocupado: boolean; favoritar: () => void }) {
  const [fotoFalhou, setFotoFalhou] = useState<string | null>(null);
  return <View style={s.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Ver a ficha de ${pet.nome}`} onPress={() => router.push({ pathname: '/adocao/[id]', params: { id: pet.id } })} style={({ pressed }) => pressed && { opacity: 0.8 }}>
      {pet.fotos[0] && fotoFalhou !== pet.fotos[0] ? <Image source={{ uri: pet.fotos[0] }} accessibilityLabel={`Foto de ${pet.nome}`} style={s.foto} resizeMode="cover" onError={() => setFotoFalhou(pet.fotos[0])} /> : <View style={[s.foto, s.semFoto]}><Icone nome="pata" size={36} cor={colors.primaryDeep} /></View>}
      <View style={s.dados}>
        <Text style={s.nome} numberOfLines={1}>{pet.nome}</Text>
        <Text style={s.linha} numberOfLines={2}>{[idadeAdocao(pet.nascimento), PORTE[pet.porte] ?? pet.porte, pet.sexo === 'nao_informado' ? null : pet.sexo === 'femea' ? 'fêmea' : 'macho'].filter(Boolean).join(' · ')}</Text>
        <Text style={s.linha} numberOfLines={1}>{pet.bairro}, {pet.cidade}</Text>
        <Text style={s.ong} numberOfLines={1}>{pet.ong_nome}</Text>
      </View>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`${pet.favorito ? 'Remover' : 'Adicionar'} ${pet.nome} ${pet.favorito ? 'dos' : 'aos'} favoritos`} accessibilityState={{ selected: pet.favorito, disabled: ocupado }} disabled={ocupado} onPress={favoritar} style={[s.favorito, ocupado && { opacity: 0.5 }]}>
      <Heart size={22} weight={pet.favorito ? 'fill' : 'bold'} color={pet.favorito ? colors.emergency : colors.black} />
    </Pressable>
  </View>;
}
const PORTE: Record<string, string> = { medio: 'médio' };
const s = StyleSheet.create({
  filtro: { fontFamily: fontFamily.bold, fontSize: 14, lineHeight: 20, color: colors.black },
  tela: { flex: 1, backgroundColor: colors.background },
  lista: { flex: 1 },
  conteudo: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  colunas: { gap: 12 },
  cabecalho: { gap: 14, paddingBottom: 4 },
  rodape: { gap: 12, marginTop: 8 },
  texto: { ...typography.body, color: colors.textMuted },
  aviso: { gap: 12 },
  erro: { ...typography.body, color: colors.danger },
  card: { flex: 1, maxWidth: '50%', backgroundColor: colors.surface, borderRadius: 24, ...shadow.card },
  dados: { padding: 14, gap: 2 },
  nome: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 24, color: colors.black },
  linha: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  ong: { fontFamily: fontFamily.bold, fontSize: 13, lineHeight: 18, color: colors.successText, marginTop: 2 },
  foto: { width: '100%', height: 150, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.primarySurface },
  semFoto: { justifyContent: 'center', alignItems: 'center' },
  favorito: { position: 'absolute', top: 8, right: 8, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
});
