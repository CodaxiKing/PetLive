import { Alert } from 'react-native';
import { router } from 'expo-router';
import { registrarEvento } from '../lib/eventos';

/**
 * Convite ao Premium a partir de um bloqueio do plano grátis. Cada origem
 * tem o seu texto, que aparece no alerta e no topo da tela do Premium, e vai
 * nos eventos do funil (premium_bloqueio, paywall_visto, compra).
 */
const CONVITES = {
  pet: { titulo: 'Mais pets na conta', texto: 'O plano grátis cuida de até 2 pets. Com o Premium você cadastra todos na mesma conta.' },
  pet_leitura: { titulo: 'Voltar a editar este pet', texto: 'Com o Premium todos os seus pets voltam a aceitar registros e edições. Nenhum dado foi apagado.' },
  guarda: { titulo: 'Guarda compartilhada', texto: 'Divida os cuidados com a família: até 4 pessoas por pet veem e marcam vacinas, remédios, lembretes, jornadas e diários.' },
  dossie: { titulo: 'Dossiê do veterinário', texto: 'Doze meses de saúde e os exames guardados em um só PDF, pronto para uma consulta nova ou uma segunda opinião.' },
  resumo_mes: { titulo: 'Resumo completo do mês', texto: 'Compare com o mês anterior, veja os gastos, o que vence nos próximos 30 dias e os últimos 12 meses.' },
  documentos: { titulo: 'Documentos sem limite', texto: 'O plano grátis guarda até 5 documentos. Com o Premium você guarda todos os exames, receitas e laudos. Os que já salvou continuam aqui.' },
  cartao_foto: { titulo: 'Ler o cartão de vacina por foto', texto: 'Fotografe o cartão e o PetLive preenche as vacinas para você revisar, sem digitar uma por uma.' },
  carteirinha_pdf: { titulo: 'Carteirinha em PDF', texto: 'Salve ou envie a carteirinha completa em PDF para o veterinário. O link de compartilhar continua grátis.' },
  viagem_pdf: { titulo: 'Checklist de viagem em PDF', texto: 'Leve a lista da viagem em PDF. A lista e o salvar continuam no plano grátis.' },
  qualidade_pdf: { titulo: 'Resumo para o veterinário', texto: 'Gere o resumo da qualidade de vida em PDF para a consulta. As respostas e o histórico continuam grátis.' },
  bordas: { titulo: 'Todas as bordas', texto: 'Escolha qualquer borda para a foto do pet, sem esperar a conquista. As bordas de conquista continuam grátis.' },
  despesas: { titulo: 'Exportar despesas', texto: 'Exporte os gastos em CSV ou PDF e veja o histórico completo, além dos últimos 3 meses.' },
} as const;

export type OrigemPremium = keyof typeof CONVITES;

/** Texto do convite da origem, ou null quando a tela foi aberta sem bloqueio (Perfil). */
export function conviteDe(origem: unknown): { origem: OrigemPremium; titulo: string; texto: string } | null {
  return typeof origem === 'string' && origem in CONVITES ? { origem: origem as OrigemPremium, ...CONVITES[origem as OrigemPremium] } : null;
}

/** Abre a tela do Premium já com o recurso que o tutor tentou usar. */
export function abrirPremium(origem: OrigemPremium): void {
  router.push({ pathname: '/premium', params: { origem } });
}

/** O tutor tocou num recurso do Premium: registra o bloqueio e leva direto à tela. */
export function irParaPremium(origem: OrigemPremium): void {
  registrarEvento('premium_bloqueio', { origem });
  abrirPremium(origem);
}

/** Bloqueio no meio de uma ação: explica o que é do Premium e oferece conhecer. */
export function convidarPremium(origem: OrigemPremium): void {
  registrarEvento('premium_bloqueio', { origem });
  const { titulo, texto } = CONVITES[origem];
  Alert.alert(titulo, texto, [
    { text: 'Agora não', style: 'cancel' },
    { text: 'Conhecer o Premium', onPress: () => abrirPremium(origem) },
  ]);
}
