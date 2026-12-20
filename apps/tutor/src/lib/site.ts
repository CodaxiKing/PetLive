/**
 * Endereço público do site (links de carteirinha, cuidador, guarda, QR da
 * coleira). O build pode trocar por EXPO_PUBLIC_SITE_URL (ex.: site local em
 * desenvolvimento); sem ele, ou com um valor inválido, fica o domínio próprio.
 */
export const SITE_PADRAO = 'https://petlive.app';

export function enderecoSite(valor: string | undefined = process.env.EXPO_PUBLIC_SITE_URL): string {
  try {
    const url = new URL((valor ?? '').trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return SITE_PADRAO;
    return url.origin;
  } catch {
    return SITE_PADRAO;
  }
}

export const SITE = enderecoSite();
