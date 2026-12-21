// Substituto do expo-file-system nos testes (o pacote real é nativo e não
// carrega no Node). A leitura falha de propósito: o código cai no fetch,
// que cada teste controla. Testes que precisam de mais usam vi.mock.
export class File {
  async arrayBuffer(): Promise<ArrayBuffer> {
    throw new Error('expo-file-system indisponível nos testes');
  }
}
export const Paths = { cache: { uri: 'file:///cache/' }, document: { uri: 'file:///document/' } };
export class Directory {
}
export const FileMode = {};
