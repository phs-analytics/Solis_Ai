/**
 * Dívidas da pessoa: quanto crescem com o tempo, ordem para pagar e programas de renegociação.
 * Tudo é estimativa a partir de taxas públicas do Banco Central; o valor certo está no app do banco ou no boleto.
 */
export * from "./jurosBcb.js";
import { type TaxasJuros, type Modalidade, TAXAS_JUROS_RETRATO } from "./jurosBcb.js";

export type TipoDivida = "cartao" | "cheque" | "emprestimo" | "consignado" | "financiamento" | "crediario" | "contas" | "pessoa" | "outra";
export type Negativada = "sim" | "nao" | "nao_sei";

export type Divida = {
  id?: string;
  tipo: TipoDivida;
  /** Banco (nome como em TIPOS_DIVIDA/taxas) ou loja, empresa, pessoa. */
  credor: string;
  /** Quanto era quando atrasou; se em dia, quanto falta pagar. */
  valorCentavos: number;
  /** AAAA-MM-DD do vencimento que atrasou; null quando está em dia. */
  vencimento: string | null;
  negativada: Negativada;
  /** % ao mês do contrato, se a pessoa souber. */
  taxaManual?: number;
  /** Total já pago (só histórico: o que falta é `valorCentavos`, que cai a cada pagamento). */
  pagoCentavos?: number;
  /** AAAA-MM-DD em que foi quitada; quitada não conta mais no total nem cresce. */
  quitadaEm?: string;
};

export const TIPOS_DIVIDA: { v: TipoDivida; rotulo: string; modalidade: Modalidade | null; banco: boolean }[] = [
  { v: "cartao", rotulo: "Cartão atrasado", modalidade: "rotativo", banco: true },
  { v: "cheque", rotulo: "Cheque especial", modalidade: "cheque", banco: true },
  { v: "emprestimo", rotulo: "Empréstimo", modalidade: "pessoal", banco: true },
  { v: "consignado", rotulo: "Consignado", modalidade: "consig_privado", banco: true },
  { v: "financiamento", rotulo: "Financiamento", modalidade: "veiculo", banco: true },
  { v: "crediario", rotulo: "Crediário de loja", modalidade: null, banco: false },
  { v: "contas", rotulo: "Luz, água ou internet", modalidade: null, banco: false },
  { v: "pessoa", rotulo: "Com alguém conhecido", modalidade: null, banco: false },
  { v: "outra", rotulo: "Outra", modalidade: null, banco: false },
];

/** Teto legal do cheque especial: 8% ao mês (Resolução CMN 4.765/2019). */
export const TETO_CHEQUE_ESPECIAL = 8;
const MULTA = 0.02;
const MORA_MES = 0.01;

export type TaxaDivida = {
  /** % ao mês */
  taxaMes: number;
  /** "manual" | "banco" | "mercado" | "mora" (só multa e mora) | "sem_juros" */
  origem: "manual" | "banco" | "mercado" | "mora" | "sem_juros";
  descricao: string;
};

const dataBR = (iso: string) => iso.split("-").reverse().join("/");

export function taxaDaDivida(d: Divida, taxas: TaxasJuros = TAXAS_JUROS_RETRATO): TaxaDivida {
  if (d.taxaManual && d.taxaManual > 0) return { taxaMes: d.taxaManual, origem: "manual", descricao: "a taxa que você informou" };
  if (d.tipo === "pessoa") return { taxaMes: 0, origem: "sem_juros", descricao: "sem juros combinados" };
  const mod = TIPOS_DIVIDA.find((t) => t.v === d.tipo)?.modalidade;
  if (!mod) return { taxaMes: 0, origem: "mora", descricao: "multa de 2% e juros de 1% ao mês, regra comum nessas contas (confira na sua)" };
  const periodo = `${dataBR(taxas.periodo[0])} a ${dataBR(taxas.periodo[1])}`;
  const doBanco = taxas.bancos[d.credor]?.[mod];
  let taxaMes = doBanco ?? taxas.mercado[mod] ?? 0;
  let descricao = doBanco !== undefined ? `média do ${d.credor} no Banco Central (${periodo})` : `média do mercado no Banco Central (${periodo})`;
  if (d.tipo === "cheque" && taxaMes > TETO_CHEQUE_ESPECIAL) {
    taxaMes = TETO_CHEQUE_ESPECIAL;
    descricao += ", limitada ao teto legal de 8% ao mês";
  }
  return { taxaMes, origem: doBanco !== undefined ? "banco" : "mercado", descricao };
}

/** Dias inteiros de `de` (AAAA-MM-DD) até `ate`. */
export function diasEntre(de: string, ate: Date): number {
  const [a, m, d] = de.split("-").map(Number) as [number, number, number];
  const ini = Date.UTC(a, m - 1, d);
  const fim = Date.UTC(ate.getFullYear(), ate.getMonth(), ate.getDate());
  return Math.floor((fim - ini) / 864e5);
}

/**
 * Estimativa do valor devido daqui a `diasAFrente` dias.
 * Juros compostos da modalidade + multa de 2% + mora de 1% ao mês.
 * Cartão: juros e encargos não passam de 100% do valor original (Lei 14.690/2023, art. 28).
 */
export function valorDividaEm(d: Divida, diasAFrente = 0, hoje = new Date(), taxas: TaxasJuros = TAXAS_JUROS_RETRATO): number {
  if (d.quitadaEm) return 0;
  const base = Math.max(0, d.valorCentavos);
  if (base <= 0 || d.vencimento === null) return base;
  const dias = Math.max(0, diasEntre(d.vencimento, hoje)) + diasAFrente;
  if (dias <= 0) return base;
  const { taxaMes, origem } = taxaDaDivida(d, taxas);
  let encargos = base * MULTA + base * MORA_MES * (dias / 30);
  if (origem !== "mora" && origem !== "sem_juros") encargos += base * (Math.pow(1 + taxaMes / 100, dias / 30) - 1);
  if (origem === "sem_juros") encargos = 0;
  if (d.tipo === "cartao") encargos = Math.min(encargos, base);
  return Math.round(base + encargos);
}

/**
 * Pagamento parcial: abate o total de HOJE (juros incluídos), não só o valor original.
 * Como o cálculo é proporcional ao valor, reduzir o valor na mesma proporção faz o total de hoje cair exatamente o que foi pago.
 */
export function aplicarPagamento(d: Divida, pagoCentavos: number, hoje = new Date(), taxas: TaxasJuros = TAXAS_JUROS_RETRATO): Divida {
  const total = valorDividaEm(d, 0, hoje, taxas);
  const pago = Math.max(0, Math.round(pagoCentavos));
  const novoTotal = total - pago;
  const pagoAcum = (d.pagoCentavos ?? 0) + Math.min(pago, total);
  if (novoTotal <= 0 || total <= 0) return { ...d, pagoCentavos: pagoAcum, quitadaEm: hoje.toISOString().slice(0, 10) };
  return { ...d, valorCentavos: Math.max(1, Math.round((d.valorCentavos * novoTotal) / total)), pagoCentavos: pagoAcum };
}

/** Desenrola 3.0 (MP 1.393/2026): pessoa física, valor original abaixo de R$ 10 mil, atrasada de 720 a 1.645 dias em 25/09/2026. */
export const DESENROLA_3 = { corte: "2026-09-25", diasMin: 720, diasMax: 1645, valorMaxCentavos: 1_000_000 } as const;
export function elegivelDesenrola3(d: Divida): boolean {
  if (d.vencimento === null || ["contas", "pessoa", "financiamento", "consignado"].includes(d.tipo)) return false;
  const [a, m, dia] = DESENROLA_3.corte.split("-").map(Number) as [number, number, number];
  const atraso = diasEntre(d.vencimento, new Date(a, m - 1, dia));
  return d.valorCentavos < DESENROLA_3.valorMaxCentavos && atraso >= DESENROLA_3.diasMin && atraso <= DESENROLA_3.diasMax;
}

/** Ordem sugerida para atacar as dívidas: maiores juros primeiro (avalanche); empate, a menor primeiro. */
export function ordemDePagamento(ds: Divida[], hoje = new Date(), taxas: TaxasJuros = TAXAS_JUROS_RETRATO): Divida[] {
  return [...ds].sort((a, b) => taxaDaDivida(b, taxas).taxaMes - taxaDaDivida(a, taxas).taxaMes || valorDividaEm(a, 0, hoje, taxas) - valorDividaEm(b, 0, hoje, taxas));
}

/** Resumo pronto para a Solis AI (sem expor nada além do que a pessoa cadastrou). */
export type DividaResumo = { rotulo: string; credor: string; hojeCentavos: number; em90Centavos: number; taxaMes: number; negativada: Negativada; desenrola3: boolean; emDia: boolean };
export function resumirDividas(ds: Divida[], hoje = new Date(), taxas: TaxasJuros = TAXAS_JUROS_RETRATO): DividaResumo[] {
  return ordemDePagamento(ds.filter((d) => !d.quitadaEm), hoje, taxas).map((d) => ({
    rotulo: TIPOS_DIVIDA.find((t) => t.v === d.tipo)?.rotulo ?? "Dívida",
    credor: d.credor,
    hojeCentavos: valorDividaEm(d, 0, hoje, taxas),
    em90Centavos: valorDividaEm(d, 90, hoje, taxas),
    taxaMes: taxaDaDivida(d, taxas).taxaMes,
    negativada: d.negativada,
    desenrola3: elegivelDesenrola3(d),
    emDia: d.vencimento === null,
  }));
}
