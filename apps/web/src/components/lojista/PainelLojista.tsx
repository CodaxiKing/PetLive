"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { carregarAcessoLojista, PAPEL_LOJA, type LojaDaConta } from "@/lib/lojista/acesso";
import { menuDoPainel, recursosDoPainel, type ContaLojista, type Recursos } from "@/lib/lojista/modelo";
import { carregarConta } from "@/lib/lojista/painel";
import { lojistaConfigurado, supabaseLojista } from "@/lib/lojista/supabase";
import { AtivarAvisos, CHAVE_LOJA, FaixaNovos, useAvisosDaLoja } from "./AvisosPainel";
import { EscolherModelo } from "./EscolherModelo";

type Acesso = NonNullable<Awaited<ReturnType<typeof carregarAcessoLojista>>> & { conta: ContaLojista };
type ValorPainel = {
  /** Loja escolhida no seletor; null quando a conta ainda não tem loja. */
  loja: LojaDaConta | null; lojas: LojaDaConta[]; conta: ContaLojista; recursos: Recursos; usuario: Acesso["usuario"];
  /** Confere de novo sessão, lojas e modelo (depois de criar loja, mudar o modelo etc.). */
  atualizar: () => void; selecionar: (id: string) => void;
};
const Contexto = createContext<ValorPainel | null>(null);
export function useLojaPainel() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useLojaPainel fora do painel da loja");
  return valor;
}
const SEM_LOJAS: LojaDaConta[] = [];
type Estado = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; acesso: Acesso };
export function PainelLojista({ children }: { children: ReactNode }) {
  const router = useRouter();
  const caminho = usePathname();
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });
  const [tentativa, setTentativa] = useState(0);
  const [selecionada, setSelecionada] = useState<string | null>(() => { try { return window.localStorage.getItem(CHAVE_LOJA); } catch { return null; } });
  const [saindo, setSaindo] = useState(false);
  /** No celular o menu fica recolhido: o conteúdo aparece primeiro. */
  const [menuAberto, setMenuAberto] = useState(false);
  const [erroSaida, setErroSaida] = useState<string | null>(null);
  const { pendentes, novos, dispensar } = useAvisosDaLoja(estado.tipo === "pronto" ? estado.acesso.lojas : SEM_LOJAS);
  function atualizar() { setEstado({ tipo: "carregando" }); setTentativa(n => n + 1); }
  useEffect(() => {
    if (!lojistaConfigurado) return;
    const cliente = supabaseLojista();
    let vivo = true, revisao = 0;
    // Conta já conferida nesta tela: renovação de sessão da mesma conta não esconde o painel.
    let contaAtual: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // `discreto`: confere sem esconder a tela (ao voltar para a aba), para não apagar o que o lojista estava preenchendo.
    async function conferir(discreto = false) {
      const versao = ++revisao;
      await Promise.resolve();
      if (!vivo || versao !== revisao) return;
      if (!discreto) setEstado({ tipo: "carregando" });
      try {
        const acesso = await carregarAcessoLojista(cliente);
        if (!vivo || versao !== revisao) return;
        if (!acesso) { router.replace("/lojista/entrar"); return; }
        const conta = await carregarConta(cliente);
        if (!vivo || versao !== revisao) return;
        const novo: Acesso = { ...acesso, conta };
        contaAtual = acesso.usuario.id;
        // Nada mudou: mantém o mesmo objeto, e as telas não recarregam à toa.
        setEstado(atual => atual.tipo === "pronto" && JSON.stringify(atual.acesso) === JSON.stringify(novo) ? atual : { tipo: "pronto", acesso: novo });
      } catch (e) {
        if (vivo && versao === revisao) setEstado({ tipo: "erro", mensagem: e instanceof Error ? e.message : "Não foi possível conferir seu acesso." });
      }
    }
    const { data } = cliente.auth.onAuthStateChange((evento, sessao) => {
      // Mesma conta (token renovado, aba de volta): confere sem apagar o que está na tela.
      const mesma = evento !== "SIGNED_OUT" && !!contaAtual && sessao?.user.id === contaAtual;
      // Saiu ou trocou de conta: esconde os dados na hora. A consulta acontece fora do callback Auth.
      revisao++; if (!mesma) { contaAtual = null; setEstado({ tipo: "carregando" }); }
      clearTimeout(timer); timer = setTimeout(() => { void conferir(mesma); }, 0);
    });
    const retomar = () => { if (document.visibilityState === "visible") void conferir(true); };
    document.addEventListener("visibilitychange", retomar);
    void conferir();
    return () => { vivo = false; revisao++; clearTimeout(timer); data.subscription.unsubscribe(); document.removeEventListener("visibilitychange", retomar); };
  }, [router, tentativa]);

  async function sair() {
    if (saindo) return;
    setSaindo(true); setErroSaida(null);
    try {
      const { error } = await supabaseLojista().auth.signOut({ scope: "local" });
      if (error) throw error;
      setEstado({ tipo: "carregando" }); router.replace("/lojista/entrar");
    } catch { setErroSaida("Não foi possível sair. Confira a conexão e tente novamente."); }
    finally { setSaindo(false); }
  }
  if (!lojistaConfigurado) return <Mensagem titulo="Painel em preparação" texto="Este ambiente ainda não está conectado. Tente novamente mais tarde." />;
  if (estado.tipo === "carregando") return <Mensagem titulo="Conferindo seu acesso" texto="Só um instante." />;
  if (estado.tipo === "erro") return <Mensagem titulo="Não foi possível abrir o painel" texto={estado.mensagem}><button onClick={atualizar} className="rounded-full bg-tinta px-6 py-3 font-bold text-white">Tentar novamente</button><Link href="/lojista/entrar" className="text-sm underline">Voltar para entrar</Link></Mensagem>;
  const { lojas, usuario, conta } = estado.acesso;

  // Primeiro login: antes do painel, a pergunta do modelo de negócio.
  if (!conta.definido) return <main className="min-h-screen bg-suave px-5 py-10 md:px-9">
    <div className="mx-auto max-w-4xl rounded-[28px] bg-white p-7 md:p-10">
      <p className="text-sm font-bold text-azul-escuro">Bem-vindo ao PetLive para negócios</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Conte como é o seu negócio</h1>
      <p className="mb-8 mt-3 max-w-2xl leading-relaxed text-cinza">Com duas respostas o painel mostra só o que você usa. Nada fica travado: dá para mudar depois.</p>
      <EscolherModelo conta={conta} aoSalvar={atualizar} />
      <div className="mt-8 border-t border-borda pt-5 text-sm text-cinza">{usuario.email} · <button onClick={sair} disabled={saindo} className="font-semibold underline disabled:opacity-50">{saindo ? "Saindo…" : "Sair"}</button>{erroSaida ? <span role="alert" className="ml-2 text-perigo">{erroSaida}</span> : null}</div>
    </div>
  </main>;

  const loja = lojas.find(l => l.id === selecionada) ?? lojas[0] ?? null;
  const recursos = recursosDoPainel(conta, loja, lojas.length);
  const menu = menuDoPainel(recursos, !!loja);
  function selecionar(id: string) { setSelecionada(id); try { window.localStorage.setItem(CHAVE_LOJA, id); } catch { /* sem armazenamento: vale só nesta visita */ } }
  const esperando = (href: string) => pendentes.filter(p => p.href === href).length;
  const ativo = (href: string) => href === "/lojista" ? caminho === "/lojista" : caminho === href || caminho.startsWith(`${href}/`);
  return <Contexto.Provider value={{ loja, lojas, conta, recursos, usuario, atualizar, selecionar }}>
    <a href="#conteudo-lojista" className="sr-only focus:not-sr-only focus:p-3">Ir para o conteúdo</a>
    <div className="min-h-screen bg-suave lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="flex flex-col bg-tinta px-5 py-3 text-white lg:sticky lg:top-0 lg:h-screen lg:py-6">
        <div className="flex items-center justify-between gap-3">
        <Link href="/lojista" onClick={() => setMenuAberto(false)} className="text-xl font-extrabold tracking-tight lg:text-2xl">PetLive <span className="rounded-full bg-azul px-2 py-1 text-[10px] tracking-wider text-tinta">LOJISTA</span></Link>
        <button type="button" onClick={() => setMenuAberto(v => !v)} aria-expanded={menuAberto} aria-controls="menu-lojista" className="min-h-11 rounded-full border border-white/30 px-5 text-sm font-bold lg:hidden">{menuAberto ? "Fechar" : "Menu"}{!menuAberto && pendentes.length ? <span className="ml-2 rounded-full bg-perigo px-2 py-0.5 text-xs font-bold text-white">{pendentes.length}<span className="sr-only"> esperando resposta</span></span> : null}</button>
        </div>
        <div id="menu-lojista" className={`${menuAberto ? "flex" : "hidden"} flex-col pb-3 lg:flex lg:flex-1 lg:pb-0`}>
        <p className="mt-2 hidden text-xs text-white/60 lg:block">Seu espaço de trabalho</p>
        <nav aria-label="Menu da loja" className="mt-4 flex flex-col gap-1 lg:mt-7 lg:gap-2">
          {menu.map(item => <Link key={item.href} href={item.href} onClick={() => setMenuAberto(false)} aria-current={ativo(item.href) ? "page" : undefined}
            className={`rounded-2xl px-4 py-3 text-sm ${ativo(item.href) ? "bg-azul font-bold text-tinta" : "text-white/80 hover:bg-white/10 hover:text-white"}`}>
            <span className="flex items-center justify-between gap-3">{item.nome}{esperando(item.href) ? <span className="min-w-6 rounded-full bg-perigo px-2 py-0.5 text-center text-xs font-bold text-white">{esperando(item.href)}<span className="sr-only"> esperando resposta</span></span> : null}</span></Link>)}
        </nav>
        <div className="mt-6 border-t border-white/15 pt-4 lg:mt-auto"><p className="break-all text-xs text-white/70">{usuario.email}</p><button onClick={sair} disabled={saindo} className="mt-3 rounded-full border border-white/30 px-5 py-2 text-sm font-semibold disabled:opacity-50">{saindo ? "Saindo…" : "Sair desta sessão"}</button>{erroSaida ? <p role="alert" className="mt-3 text-sm text-rosa-fundo">{erroSaida}</p> : null}</div>
        </div>
      </aside>
      <div className="min-w-0">
        <FaixaNovos novos={novos} dispensar={dispensar} selecionar={selecionar} />
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-borda bg-white px-5 py-5 md:px-9">
          <div><p className="text-xs font-semibold text-cinza">Painel da loja</p><p className="mt-1 text-lg font-bold">{loja?.name ?? "Sua conta"}</p></div>
          <div className="flex flex-wrap items-end gap-3">{loja ? <AtivarAvisos /> : null}
          {loja && (lojas.length > 1 || recursos.variasLojas) ? <label className="flex flex-col gap-1 text-xs font-semibold text-cinza">Loja<select aria-label="Selecionar loja" value={loja.id} onChange={e => selecionar(e.target.value)} className="max-w-full rounded-xl border border-borda bg-white p-2 text-sm text-tinta">{lojas.map(l => <option key={l.id} value={l.id}>{l.name} · {PAPEL_LOJA[l.role]}</option>)}</select></label> : null}</div>
        </header>
        <main id="conteudo-lojista" className="mx-auto max-w-6xl px-5 py-8 md:px-9">{children}</main>
      </div>
    </div>
  </Contexto.Provider>;
}
function Mensagem({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return <main className="grid min-h-screen place-items-center bg-suave px-6"><div className="flex max-w-lg flex-col items-start gap-5 rounded-[28px] bg-white p-8"><p className="font-extrabold text-azul-escuro">PetLive · Lojista</p><h1 className="text-2xl font-bold">{titulo}</h1><p role="alert" className="text-cinza">{texto}</p>{children}<Link href="/lojistas" className="text-sm underline">Conhecer o PetLive para lojas</Link></div></main>;
}
