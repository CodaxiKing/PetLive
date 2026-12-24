import type { Href } from 'expo-router';
import type { NomeIcone } from '../components/Icone';
import { colors } from '../theme/colors';

export type Grupo = 'Saúde' | 'Dia a dia' | 'Passeios e lugares' | 'Descubra';
export type Atalho = { grupo?: Grupo; nome: string; descricao: string; fundo: string; icone: NomeIcone; cor?: string; claro?: boolean; destino: (petId: string | null) => Href };

/**
 * Todos os atalhos (protótipo TodosAtalhos, BUSINESS.md 5.43), agrupados por
 * assunto para o tutor achar sem ler a lista toda. Os de fases futuras só
 * entram quando a implementação estiver disponível.
 */
export const GRUPOS: Grupo[] = ['Saúde', 'Dia a dia', 'Passeios e lugares', 'Descubra'];

export const ATALHOS: Atalho[] = [
  // Cores com significado (prototipo/paleta.json): rosa saúde, lilás rotina, azul lugares e compras, SOS em vermelho.
  { nome: 'SOS', descricao: 'Clínica 24 h e primeiros socorros', fundo: colors.emergency, icone: 'cruz', cor: colors.emergency, claro: true, destino: () => '/sos' },
  { grupo: 'Descubra', nome: 'Lojas', descricao: 'Serviços e produtos com preço, perto de você', fundo: colors.primarySurface, icone: 'loja', destino: () => '/lojas' },
  { grupo: 'Descubra', nome: 'Eventos', descricao: 'Encontros e feiras pet', fundo: colors.primarySurface, icone: 'calendario', destino: () => ({ pathname: '/mapa', params: { aba: 'eventos' } }) },
  { grupo: 'Descubra', nome: 'Adoção', descricao: 'Conheça pets de ONGs verificadas', fundo: colors.primarySurface, icone: 'pata', destino: () => '/adocao' },
  { grupo: 'Passeios e lugares', nome: 'Lugares', descricao: 'Clínicas, petshops e mais', fundo: colors.primarySurface, icone: 'local', destino: () => '/mapa' },
  { grupo: 'Saúde', nome: 'Calculadoras', descricao: 'Ração, idade e peso', fundo: colors.healthSurface, icone: 'calculadora', destino: () => '/ferramentas/calculadoras' },
  { grupo: 'Saúde', nome: 'Academy', descricao: 'Artigos para cuidar melhor, sem internet também', fundo: colors.primarySurface, icone: 'livro', destino: (petId) => (petId ? { pathname: '/academy', params: { pet: petId } } : '/academy') },
  { grupo: 'Dia a dia', nome: 'Posso dar isso?', descricao: 'Alimentos seguros e tóxicos', fundo: colors.warningSurface, icone: 'tigela', destino: (petId) => (petId ? { pathname: '/alimentacao/consultor', params: { pet: petId } } : '/alimentacao/consultor') },
  { grupo: 'Saúde', nome: 'Ele precisa de clínica?', descricao: 'Triagem de urgência do SOS', fundo: colors.dangerSurface, icone: 'alerta', destino: () => '/sos/triagem' },
  {
    grupo: 'Dia a dia',
    nome: 'Cuidados de hoje',
    descricao: 'O que fazer hoje e o que já foi feito',
    fundo: colors.premiumSurface,
    icone: 'check',
    destino: (petId) => (petId ? { pathname: '/cuidados', params: { petId } } : '/pet/novo'),
  },
  { grupo: 'Dia a dia', nome: 'Rotina', descricao: 'Banho, tosa, unhas, dentes e vermífugo', fundo: colors.premiumSurface, icone: 'relogio', destino: () => '/lembretes/rotina' },
  { grupo: 'Dia a dia', nome: 'Lembretes', descricao: 'Doses e consultas', fundo: colors.premiumSurface, icone: 'sino', destino: () => '/lembretes' },
  {
    grupo: 'Saúde',
    nome: 'Medicamentos',
    descricao: 'Remédios em andamento',
    fundo: colors.healthSurface,
    icone: 'capsula',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/medicamentos', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Minha Saúde',
    descricao: 'Condições em acompanhamento',
    fundo: colors.healthSurface,
    icone: 'coracao',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/saude', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Jornadas',
    descricao: 'Filhote, recém-adotado, adulto, gestação e pós-operatório',
    fundo: colors.premiumSurface,
    icone: 'bandeira',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/jornadas', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Atividades',
    descricao: 'Passeios, brincadeiras e meta do dia',
    fundo: colors.premiumSurface,
    icone: 'pata',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/atividades', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Comportamento',
    descricao: 'Diário, adestramento e socialização',
    fundo: colors.premiumSurface,
    icone: 'coracao',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/comportamento', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Condição corporal',
    descricao: 'Escore de 1 a 9 com guia visual',
    fundo: colors.healthSurface,
    icone: 'balanca',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/escore', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Alimentação',
    descricao: 'Refeições do dia, ração e o que não pode comer',
    fundo: colors.warningSurface,
    icone: 'pata',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/alimentacao', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Mapa corporal',
    descricao: 'Feridas, nódulos e fotos da evolução',
    fundo: colors.healthSurface,
    icone: 'pata',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/corpo', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Relatório veterinário',
    descricao: 'PDF para levar à consulta',
    fundo: colors.primarySurface,
    icone: 'lapis',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/relatorio', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Suplementos',
    descricao: 'Doses, estoque e reposição',
    fundo: colors.premiumSurface,
    icone: 'frasco',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/suplementos', params: { id: petId } } : '/pet/novo'),
  },
  { grupo: 'Passeios e lugares', nome: 'Pet friendly', descricao: 'Onde o pet pode ir', fundo: colors.primarySurface, icone: 'pata', destino: () => '/mapa/pet-friendly' },
  {
    grupo: 'Saúde',
    nome: 'Carteirinha',
    descricao: 'Vacinas, remédios e mais',
    fundo: colors.healthSurface,
    icone: 'carteirinha',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/carteirinha', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Passeios e lugares',
    nome: 'Viagem',
    descricao: 'Checklist de carro ou avião',
    fundo: colors.premiumSurface,
    icone: 'carro',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/viagem', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Resumo do mês',
    descricao: 'Peso, gastos e o que vence',
    fundo: colors.warningSurface,
    icone: 'balanca',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/resumo-mensal', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Dia a dia',
    nome: 'Retrospectiva',
    descricao: 'O ano do pet para compartilhar',
    fundo: colors.premiumSurface,
    icone: 'coracao',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/retrospectiva', params: { id: petId } } : '/pet/novo'),
  },
  {
    grupo: 'Saúde',
    nome: 'Diário de saúde',
    descricao: 'Como o pet está hoje',
    fundo: colors.healthSurface,
    icone: 'diario',
    destino: (petId) => (petId ? { pathname: '/pet/[id]/diario', params: { id: petId } } : '/pet/novo'),
  },
  { grupo: 'Dia a dia', nome: 'Calor e clima', descricao: 'Melhores horários para passear', fundo: colors.warningSurface, icone: 'sol', destino: () => '/clima' },
  { grupo: 'Dia a dia', nome: 'Fogos e trovão', descricao: 'Dicas e modo calmo', fundo: colors.premiumSurface, icone: 'alerta', destino: () => '/cuidados/fogos' },
  { grupo: 'Dia a dia', nome: 'Despesas', descricao: 'Quanto você gasta por mês', fundo: colors.primarySurface, icone: 'sacola', destino: () => '/despesas' },
  { grupo: 'Passeios e lugares', nome: 'Passeios', descricao: 'Gravar com GPS, pausar e finalizar', fundo: colors.premiumSurface, icone: 'pata', destino: () => '/passeios' },
];
