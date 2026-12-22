import { Aviso, Etiqueta, Linha, Lista } from '../../src/components/Design';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { listarCadastrosOng, type ResumoCadastroOng } from '../../src/adocao/cadastroOng';
import type { CursorOng } from '../../src/adocao/ong';
import { BotaoPrimario } from '../../src/components/BotaoPrimario';
import { HeroiOnda } from '../../src/components/HeroiOnda';
import { colors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { textoDeErro } from '../../src/lib/erros';
export default function CadastrosOng(){const {user,carregando}=useAuth();if(carregando)return <ActivityIndicator accessibilityLabel="Carregando conta"/>;if(!user)return <Redirect href="/welcome"/>;return <DaConta key={user.id} tutor={user.id}/>;}
function DaConta({tutor}:{tutor:string}){
 const [itens,setItens]=useState<ResumoCadastroOng[]>([]),[mais,setMais]=useState(false),[ocupado,setOcupado]=useState(false),[erro,setErro]=useState<string|null>(null);
 const foco=useRef(false),req=useRef(0),trava=useRef(false),cursor=useRef<CursorOng|null>(null);
 const buscar=useCallback(async(proxima=false)=>{
  if(proxima&&trava.current)return;const r=++req.current;trava.current=true;setOcupado(true);setErro(null);if(!proxima){setItens([]);setMais(false);}
  try{const p=await listarCadastrosOng(tutor,proxima?cursor.current:null);if(foco.current&&req.current===r){setItens(a=>proxima?[...new Map([...a,...p.itens].map(i=>[i.id,i])).values()]:p.itens);setMais(p.tem_mais);cursor.current=p.itens.at(-1)??null;}}
  catch(e){if(foco.current&&req.current===r)setErro(textoDeErro(e, 'Tente novamente.'));}
  finally{if(req.current===r){trava.current=false;setOcupado(false);}}
 },[tutor]);
 useFocusEffect(useCallback(()=>{foco.current=true;void buscar();return()=>{foco.current=false;req.current++;trava.current=false;setItens([]);};},[buscar]));
 const status:Record<string,string>={pendente:'Em análise',aprovada:'Aprovada',recusada:'Recusada',suspensa:'Suspensa'};
 return (
  <View style={s.tela}>
   <HeroiOnda icone="predio" titulo="Cadastros de ONG" subtitulo="Suas organizações" />
   <ScrollView contentContainerStyle={s.lista} showsVerticalScrollIndicator={false}>
    {erro ? <Text accessibilityRole="alert" style={s.erro}>{erro}</Text> : null}
    {itens.length > 0 ? (
     <Lista>
      {itens.map((item) => {
       const rascunho = item.status === 'rascunho';
       const situacao = item.ong_status ?? 'pendente';
       return (
        <Linha
         key={item.id}
         icone="predio"
         titulo={item.nome}
         sub={`${rascunho ? 'Continuar cadastro' : 'Consultar cadastro'} · ${new Date(item.criado_em).toLocaleDateString('pt-BR')}`}
         direita={<Etiqueta texto={rascunho ? 'Rascunho' : status[situacao] ?? 'Enviado'} tom={rascunho ? 'atencao' : TOM_SITUACAO[situacao] ?? 'azul'} />}
         onPress={() => router.push({ pathname: '/ong/cadastro', params: { id: item.id } })}
        />
       );
      })}
     </Lista>
    ) : ocupado ? <ActivityIndicator color={colors.primaryDeep} /> : !erro ? <Text style={s.texto}>Você ainda não possui cadastros de ONG.</Text> : null}
    {mais ? <BotaoPrimario claro titulo="Carregar mais" carregando={ocupado} onPress={() => { void buscar(true); }} /> : null}
    <Aviso tom="azul" icone="escudo" titulo="Dados e documentos ficam privados" sub="A equipe administrativa analisa o cadastro antes de liberar a publicação de pets." />
    <BotaoPrimario claro titulo="Atualizar lista" desabilitado={ocupado} onPress={() => { void buscar(); }} />
   </ScrollView>
   <View style={s.rodape}><BotaoPrimario titulo="Cadastrar organização" onPress={() => router.push('/ong/cadastro')} /></View>
  </View>
 );
}
const TOM_SITUACAO: Record<string, 'atencao' | 'ok' | 'perigo'> = { pendente: 'atencao', aprovada: 'ok', recusada: 'perigo', suspensa: 'perigo' };
const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.background },
  lista: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  rodape: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  texto: { ...typography.body, color: colors.textMuted },
  erro: { ...typography.body, color: colors.danger },
});
