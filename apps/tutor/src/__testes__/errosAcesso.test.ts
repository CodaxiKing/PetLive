import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { ERRO_ACESSO, semInternet, textoDeErroAcesso } from '../auth/erros';
import { ERRO_SEM_INTERNET } from '../lib/erros';

describe('textoDeErroAcesso', () => {
  it('diz o que houve nas respostas do servidor', () => {
    expect(textoDeErroAcesso(new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'))).toBe('E-mail ou senha incorretos.');
    expect(textoDeErroAcesso(new AuthApiError('Email not confirmed', 400, 'email_not_confirmed'))).toContain('Confirme o e-mail');
    expect(textoDeErroAcesso(new AuthApiError('User already registered', 422, 'user_already_exists'))).toContain('já tem uma conta');
    expect(textoDeErroAcesso(new AuthApiError('Password should be at least 8 characters.', 422, 'weak_password'))).toContain('Essa senha não foi aceita');
    expect(textoDeErroAcesso(new AuthApiError('User is banned', 400, 'user_banned'))).toContain('suspensa');
    expect(textoDeErroAcesso(new AuthApiError('email rate limit exceeded', 429, 'over_email_send_rate_limit'))).toContain('Muitas tentativas');
  });

  it('reconhece a mensagem quando não vem o código', () => {
    expect(textoDeErroAcesso(new Error('Invalid login credentials'))).toBe('E-mail ou senha incorretos.');
    expect(textoDeErroAcesso(new Error('For security purposes, you can only request this after 21 seconds.'))).toContain('Muitas tentativas');
  });

  it('separa falta de internet e esconde erro técnico', () => {
    const rede = new AuthRetryableFetchError('Network request failed', 0);
    expect(textoDeErroAcesso(rede)).toBe(ERRO_SEM_INTERNET);
    expect(semInternet(rede)).toBe(true);
    expect(textoDeErroAcesso(new Error('Database error saving new user'))).toBe(ERRO_ACESSO);
    expect(textoDeErroAcesso(undefined)).toBe(ERRO_ACESSO);
    expect(semInternet(new Error('boom'))).toBe(false);
  });

  it('mantém o que o app já escreveu em português', () => {
    expect(textoDeErroAcesso(new Error('Login com Google não retornou a sessão.'))).toBe('Login com Google não retornou a sessão.');
  });
});
