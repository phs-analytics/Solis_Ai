/**
 * Opções e regras do perfil usadas no Onboarding e no Perfil (mesmas perguntas, mesmo cálculo).
 */
import { TAXAS_JUROS_RETRATO, TIPOS_DIVIDA, calcularIdade } from "@solis/core";
import type { Divida, Negativada, TipoDivida } from "@solis/core";
import { formatarDinheiro } from "../utils/dinheiro";

export type Opcao = { v: string; t: string };
export const op = (...itens: [string, string][]): Opcao[] => itens.map(([v, t]) => ({ v, t }));

export const PRONOMES = op(["ela", "Ela/dela"], ["ele", "Ele/dele"], ["elu", "Elu/delu"], ["qualquer", "Qualquer pronome"], ["outro", "Outro"], ["nao_dizer", "Prefiro não dizer"]);
export const GENEROS = op(
  ["mulher", "Mulher cis"], ["homem", "Homem cis"], ["mulher_trans", "Mulher trans"], ["homem_trans", "Homem trans"], ["travesti", "Travesti"],
  ["nao_binario", "Não binário"], ["fluido", "Gênero fluido"], ["agenero", "Agênero"], ["outro", "Outro"], ["nao_dizer", "Prefiro não dizer"],
);
export const OBJ_FIN = op(
  ["sair_dividas", "Sair das dívidas"], ["reserva", "Criar uma reserva de emergência"], ["comprar_bem", "Comprar algo (casa, carro, moto)"],
  ["longo_prazo", "Investir a longo prazo"], ["aposentadoria", "Me preparar para a aposentadoria"],
);
export const REACAO = op(
  ["vendo_tudo", "Tiro tudo na hora, não quero perder mais"], ["espero", "Espero com calma até melhorar"],
  ["compro_mais", "Aproveito para colocar mais dinheiro"],
);
export const EXPERIENCIA = op(
  ["nenhuma", "Nunca investi"], ["poupanca", "Poupança"], ["renda_fixa", "CDB, Tesouro, LCI"],
  ["fundos", "Fundos"], ["acoes", "Ações / FIIs"], ["cripto", "Criptomoedas"],
);
export const NEGATIVADA = op(["sim", "Sim"], ["nao", "Não"], ["nao_sei", "Não sei"]);
export const TIPOS_DIV = TIPOS_DIVIDA.map((x) => ({ v: x.v, t: x.rotulo }));
export const BANCOS_DIV = [...Object.keys(TAXAS_JUROS_RETRATO.bancos), "Outro"].map((b) => ({ v: b, t: b }));

/** Texto da opção escolhida (ou o próprio valor, quando é texto livre). */
export const rotuloDe = (ops: Opcao[], v: string) => ops.find((o) => o.v === v)?.t ?? v;

/** DD/MM/AAAA digitado -> AAAA-MM-DD */
export function paraISO(br: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}
export const paraBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : "");
export function mascaraData(t: string): string {
  const d = t.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1]![0] : "")).toUpperCase();
}

/** Dívida como a pessoa digita; vira `Divida` em `montarDivida`. */
export type DividaForm = {
  tipo: TipoDivida | ""; credor: string; credorOutro: string; valor: string; venc: string;
  emDia: boolean; negativada: Negativada | ""; taxa: string;
};
export const NOVA_DIVIDA: DividaForm = { tipo: "", credor: "", credorOutro: "", valor: "", venc: "", emDia: false, negativada: "", taxa: "" };

export const centavosDe = (f: DividaForm) => parseInt(f.valor.replace(/\D/g, "") || "0", 10);
export const mascaraValor = (t: string) => { const n = parseInt(t.replace(/\D/g, "").slice(0, 11) || "0", 10); return n ? formatarDinheiro(n).replace("R$", "").trim() : ""; };
export const temBanco = (f: DividaForm) => !!TIPOS_DIVIDA.find((x) => x.v === f.tipo)?.banco;
export const credorDe = (f: DividaForm) => (temBanco(f) && f.credor !== "Outro" ? f.credor : f.credorOutro.trim());
/** Data válida e não no futuro (um atraso não pode ter começado amanhã). */
export function dataValida(br: string): boolean {
  const iso = paraISO(br);
  return !!iso && calcularIdade(iso) !== null;
}
/** null enquanto faltar tipo, valor ou data; a projeção já aparece antes de a dívida estar completa. */
export function montarDivida(f: DividaForm): Divida | null {
  if (!f.tipo || centavosDe(f) <= 0 || (!f.emDia && !dataValida(f.venc))) return null;
  const taxa = parseFloat(f.taxa.replace(",", "."));
  return {
    tipo: f.tipo, credor: credorDe(f), valorCentavos: centavosDe(f), vencimento: f.emDia ? null : paraISO(f.venc),
    negativada: f.negativada || "nao_sei", ...(taxa > 0 && TIPOS_DIVIDA.find((x) => x.v === f.tipo)?.modalidade ? { taxaManual: taxa } : {}),
  };
}
export const dividaCompleta = (f: DividaForm) => !!f.negativada && !!montarDivida(f) && (!temBanco(f) || !!credorDe(f));
