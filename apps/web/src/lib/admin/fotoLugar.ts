import { supabaseAdmin } from "./supabase";

const LADO_GRANDE = 1080;
const LADO_MINI = 160;

/** Redesenha a imagem: reduz e tira os metadados da câmera (que podem ter o GPS). */
async function reduzir(imagem: ImageBitmap, largura: number, altura: number): Promise<Blob> {
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const desenho = tela.getContext("2d");
  if (!desenho) throw new Error("Este navegador não conseguiu preparar a foto.");
  // PNG transparente vira fundo branco, não preto.
  desenho.fillStyle = "#fff";
  desenho.fillRect(0, 0, largura, altura);
  // Preenche a tela pelo centro, sem esticar.
  const escala = Math.max(largura / imagem.width, altura / imagem.height);
  const l = imagem.width * escala;
  const a = imagem.height * escala;
  desenho.drawImage(imagem, (largura - l) / 2, (altura - a) / 2, l, a);
  return new Promise((resolver, recusar) =>
    tela.toBlob((b) => (b ? resolver(b) : recusar(new Error("Não foi possível preparar a foto."))), "image/jpeg", 0.8),
  );
}

/** Publica a foto da fila nas duas versões do app: a da ficha e a da bolinha do mapa. */
export async function publicarFotoLugar(foto: { id: string; user_id: string; caminho: string }): Promise<void> {
  const storage = supabaseAdmin().storage;
  const { data: original, error } = await storage.from("lugares-envios").download(foto.caminho);
  if (error || !original) throw new Error("Não foi possível abrir a foto enviada.");
  const imagem = await createImageBitmap(original);
  try {
    const escala = Math.min(1, LADO_GRANDE / Math.max(imagem.width, imagem.height));
    const versoes: [string, Blob][] = [
      [`${foto.user_id}/${foto.id}.jpg`, await reduzir(imagem, Math.max(1, Math.round(imagem.width * escala)), Math.max(1, Math.round(imagem.height * escala)))],
      [`${foto.user_id}/${foto.id}-mini.jpg`, await reduzir(imagem, LADO_MINI, LADO_MINI)],
    ];
    for (const [nome, arquivo] of versoes) {
      const { error: falha } = await storage.from("lugares").upload(nome, arquivo, { contentType: "image/jpeg", cacheControl: "31536000" });
      // Uma tentativa anterior pode ter parado no meio: o arquivo é o mesmo.
      if (falha && !/already exists|duplicate/i.test(falha.message)) throw new Error("Não foi possível publicar a foto. Tente de novo.");
    }
  } finally {
    imagem.close();
  }
}
