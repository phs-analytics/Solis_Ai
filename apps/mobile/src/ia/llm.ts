/**
 * Solis AI v2 — modelo Qwen2.5-1.5B rodando localmente via llama.rn.
 * Fallback automático para o motor de regras v1 em caso de falha ou ausência do modelo.
 * Nunca recomenda investimentos.
 */

import { File, Paths, DownloadTask } from "expo-file-system";
import { initLlama, type LlamaContext } from "llama.rn";
import type { ContextoFinanceiro, RespostaIA } from "@solis/core";
import { AVISO_INVESTIMENTO, ESTADOS, detectarIntencao, fatosParaModelo, flexaoDe, responder } from "@solis/core";

// Versão fixa do repositório (commit) e o SHA-256 publicado pelo HuggingFace para o arquivo dessa versão.
// Para trocar de modelo: atualizar os dois juntos (GET /api/models/<repo>/revision/main?blobs=true).
const MODELO_URL =
  "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf";
const MODELO_SHA256 = "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e";
const NOME_ARQUIVO = "solis-ai.gguf";

function arquivoModelo(): File {
  return new File(Paths.document, NOME_ARQUIVO);
}

export function caminhoModelo(): string {
  return arquivoModelo().uri;
}

export function modeloExiste(): boolean {
  return arquivoModelo().exists;
}

export type ProgressoDownload = { baixado: number; total: number };

export async function baixarModelo(
  onProgresso: (p: ProgressoDownload) => void,
  signal?: AbortSignal
): Promise<void> {
  const destino = arquivoModelo();
  if (destino.exists) destino.delete();
  const task = new DownloadTask(MODELO_URL, destino, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      onProgresso({ baixado: bytesWritten, total: totalBytes });
    },
    signal,
  });
  const resultado = await task.downloadAsync();
  if (!resultado) {
    if (destino.exists) destino.delete();
    throw new Error("Download cancelado ou falhou");
  }
  // Arquivo diferente do publicado (corrompido ou trocado no caminho) não chega ao llama.rn.
  const hash = await destino.digest("SHA-256");
  if (hash !== MODELO_SHA256) {
    destino.delete();
    throw new Error("O arquivo baixado não confere com o original. Tente baixar de novo.");
  }
}

export function removerModelo(): void {
  liberarModelo();
  const f = arquivoModelo();
  if (f.exists) f.delete();
  // Sobras de um download interrompido (o nome começa igual) também saem.
  for (const item of Paths.document.list()) {
    if (item.name.startsWith(NOME_ARQUIVO) && item.exists) item.delete();
  }
}

let _ctx: LlamaContext | null = null;

export async function iniciarModelo(): Promise<boolean> {
  if (_ctx) return true;
  if (!modeloExiste()) return false;
  try {
    _ctx = await initLlama({ model: caminhoModelo(), n_ctx: 2048, n_threads: 4 });
    return true;
  } catch {
    _ctx = null;
    return false; // OOM → v1 assume
  }
}

export function liberarModelo(): void {
  _ctx?.release();
  _ctx = null;
}

export function montarSystemPrompt(ctx: ContextoFinanceiro): string {
  return [
    "Você é a Solis AI, assistente de organização financeira que roda offline no celular da pessoa.",
    "Responda em português do Brasil, simples e direto, em no máximo 4 frases curtas.",
    "",
    "REGRAS OBRIGATÓRIAS:",
    "1. Use SOMENTE os FATOS abaixo. Eles vêm do aplicativo e são a única verdade.",
    "2. NUNCA invente números, valores, datas, categorias, metas, contas ou nomes de bancos.",
    "3. Não faça contas novas além de somar ou comparar valores que estão nos FATOS.",
    "4. Se a pergunta for sobre algo que não está nos FATOS, diga: \"Ainda não há registros sobre isso no Solis\" e indique onde cadastrar (Início, Cartões, Metas ou Invest.).",
    "5. NUNCA recomende investimentos, ativos, compra ou venda. Pode só descrever os dados da própria pessoa.",
    "6. Se não souber, diga que não sabe. Não adivinhe.",
    ...(ctx.pessoa ? [
      `Chame a pessoa de "${ctx.pessoa.apelido}".`,
      ctx.pessoa.pronomes.length && !ctx.pessoa.pronomes.includes("Prefiro não dizer")
        ? `A pessoa usa os pronomes ${ctx.pessoa.pronomes.join(", ")}. Flexione o gênero das palavras de acordo com eles${
            flexaoDe(ctx.pessoa.pronomes) === "neutro" ? "." : ` (ex.: "você está ${ESTADOS[flexaoDe(ctx.pessoa.pronomes)].pronto}").`}`
        : "Não presuma gênero: prefira frases neutras.",
    ] : []),
    "",
    "FATOS:",
    fatosParaModelo(ctx),
  ].join("\n");
}

const INVEST = /invest|carteira|acoes|\bacao\b|renda fixa|\bcdb\b|tesouro|\bfii|cripto|bitcoin/;

/**
 * Perguntas que o motor de regras reconhece são respondidas por ele (números exatos);
 * o modelo só entra nas perguntas livres, preso aos fatos do cofre.
 */
export async function gerarResposta(
  pergunta: string,
  ctx: ContextoFinanceiro
): Promise<RespostaIA> {
  if (detectarIntencao(pergunta) !== "desconhecida") return responder(pergunta, ctx);
  if (!_ctx) {
    const ok = await iniciarModelo();
    if (!ok) return responder(pergunta, ctx);
  }
  const aviso = INVEST.test(pergunta.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")) ? { aviso: AVISO_INVESTIMENTO } : {};
  try {
    const resultado = await _ctx!.completion({
      messages: [
        { role: "system", content: montarSystemPrompt(ctx) },
        { role: "user", content: pergunta },
      ],
      n_predict: 220,
      temperature: 0.2,
      stop: ["<|im_end|>", "\n\n\n"],
    });
    const texto = resultado.text.trim();
    if (!texto) return responder(pergunta, ctx);
    return { texto, tipo: "info", ...aviso };
  } catch {
    return responder(pergunta, ctx);
  }
}
