import { ERRO_SEM_INTERNET, textoDeErro } from '../lib/erros';
import { REGRA_SENHA } from './regraSenha';

export const ERRO_ACESSO = 'Não foi possível continuar. Tente de novo em instantes.';

/** Código do Supabase Auth, ou um trecho da mensagem para respostas sem código. */
const CONHECIDOS: { codigos: string[]; trecho: RegExp; texto: string }[] = [
  { codigos: ['invalid_credentials'], trecho: /invalid login/i, texto: 'E-mail ou senha incorretos.' },
  { codigos: ['email_not_confirmed'], trecho: /email not confirmed/i, texto: 'Confirme o e-mail antes de entrar. O link está na mensagem que enviamos.' },
  { codigos: ['user_already_exists', 'email_exists'], trecho: /already (been )?registered/i, texto: 'Este e-mail já tem uma conta. Use "Entrar".' },
  { codigos: ['weak_password'], trecho: /password should|weak/i, texto: `Essa senha não foi aceita. ${REGRA_SENHA}` },
  { codigos: ['email_address_invalid'], trecho: /unable to validate email|email address .* invalid/i, texto: 'Confira o e-mail. Esse endereço não foi aceito.' },
  { codigos: ['user_banned'], trecho: /user is banned/i, texto: 'Esta conta está suspensa. Fale com suporte@petlive.app.' },
  {
    codigos: ['over_request_rate_limit', 'over_email_send_rate_limit'],
    trecho: /rate limit|for security purposes/i,
    texto: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  },
];

/**
 * Erro de login ou cadastro para a tela. Lê o erro original: `textoDeErro`
 * troca toda mensagem em inglês por uma frase genérica, então vem só depois.
 */
export function textoDeErroAcesso(e: unknown, padrao: string = ERRO_ACESSO): string {
  const { code, message } = (e && typeof e === 'object' ? e : {}) as { code?: unknown; message?: unknown };
  const mensagem = typeof message === 'string' ? message : '';
  const conhecido = CONHECIDOS.find((c) => (typeof code === 'string' && c.codigos.includes(code)) || c.trecho.test(mensagem));
  if (conhecido) return conhecido.texto;
  return textoDeErro(e, padrao);
}

export const semInternet = (e: unknown) => textoDeErro(e) === ERRO_SEM_INTERNET;
