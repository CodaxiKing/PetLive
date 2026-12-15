/** O servidor devolve no máximo esta quantidade de linhas por consulta (max_rows). */
const PAGINA = 1000

type Resposta = { data: unknown[] | null; error: { message: string } | null }

/**
 * Lê todas as linhas de uma consulta, uma página por vez. Sem isso o servidor
 * corta em 1000 linhas sem avisar. A consulta precisa ter ordem fixa.
 */
export async function todasAsPaginas<T>(consultar: (de: number, ate: number) => PromiseLike<Resposta>): Promise<T[]> {
  const linhas: T[] = []
  for (;;) {
    const { data, error } = await consultar(linhas.length, linhas.length + PAGINA - 1)
    if (error) throw new Error(error.message)
    linhas.push(...((data ?? []) as T[]))
    if ((data?.length ?? 0) < PAGINA) return linhas
  }
}
