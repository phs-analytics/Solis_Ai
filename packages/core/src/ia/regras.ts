/**
 * Motor de regras da Solis AI (Modo rápido).
 * Responde perguntas sobre os dados do usuário sem internet e sem inventar nada:
 * todo número vem do ContextoFinanceiro; se o dado não existe, a resposta diz isso e onde cadastrar.
 * Nunca recomenda investimentos.
 */
import type { DividaResumo } from "../dividas/index.js";
import { DIREITOS, AVISO_JURIDICO, AVISO_GOLPE, type Fonte } from "./direitos.js";
import type { Noticia } from "./noticias.js";

export type ContextoFinanceiro = {
  mes: number;
  ano: number;
  totalReceitas: number;
  totalDespesas: number;
  saldoMes: number;
  topCategorias: { categoriaId: string; nome?: string | undefined; totalCentavos: number }[];
  orcamentos: { categoriaId: string; nome?: string | undefined; limiteCentavos: number; gastosCentavos: number; restanteCentavos: number }[];
  /** prazo: "AAAA-MM" ou "AAAA-MM-DD" */
  metas: { nome: string; alvoCentavos: number; atualCentavos: number; pct: number; prazo?: string | null }[];
  recorrentesProximos: { data: string; descricao: string; valorCentavos: number }[];
  pessoa?: { apelido: string; pronomes: string[] };
  /** AAAA-MM-DD; sem ele, usa a data do aparelho. */
  hoje?: string;
  gastoHojeCentavos?: number;
  gastoSemanaCentavos?: number;
  gastoSemanaAnteriorCentavos?: number;
  contas?: { nome: string; saldoCentavos: number }[];
  cartoes?: { nome: string; faturaCentavos: number }[];
  investimentos?: { nome: string; valorCentavos: number; aplicadoCentavos: number }[];
  /** Dívidas cadastradas, já ordenadas para pagar (maiores juros primeiro). */
  dividas?: DividaResumo[];
  /** Notícias oficiais sobre dívidas (gov.br), da última busca. */
  noticias?: Noticia[];
};

export type RespostaIA = {
  texto: string;
  tipo: "info" | "alerta" | "elogio" | "dica";
  /** Aviso fixo mostrado embaixo da resposta (ex.: investimentos). */
  aviso?: string;
  /** Versão em cartão (o chat mostra isto; `texto` fica para leitores de tela, histórico e modelo). */
  cartao?: CartaoResposta;
  /** Links das fontes (leis, gov.br) para a pessoa conferir. */
  fontes?: Fonte[];
};

export type ItemCartao = { rotulo: string; valorCentavos?: number; pct?: number; sub?: string };
export type CartaoResposta = {
  cabecalho: string;
  titulo?: string;
  valorCentavos?: number;
  itens?: ItemCartao[];
  /** Frase de destaque; trechos entre ** ficam em negrito. */
  destaque?: string;
  acao?: { rotulo: string; aba: "Inicio" | "Cartoes" | "Metas" | "Investimentos" };
  sugestoes?: string[];
};

export const AVISO_INVESTIMENTO =
  "Isto é só uma análise dos seus próprios dados. Não é recomendação de investimento.";

/** Perguntas prontas do chat. Cada uma tem resposta garantida (ver teste). */
export type PerguntaPronta = { texto: string; icone: string; grupo: string; so?: "metas" | "investimentos"; rapida?: boolean };
export const PERGUNTAS_PRONTAS: PerguntaPronta[] = [
  { grupo: "Quanto posso gastar", icone: "hoje", texto: "Quanto posso gastar hoje?", rapida: true },
  { grupo: "Quanto posso gastar", icone: "semana", texto: "Quanto posso gastar essa semana?" },
  { grupo: "Quanto posso gastar", icone: "mes", texto: "Quanto posso gastar esse mês?" },
  { grupo: "Quanto posso gastar", icone: "gasto", texto: "Quanto já gastei este mês?" },
  { grupo: "Rotina e categorias", icone: "rotina", texto: "Como está minha rotina de gastos?" },
  { grupo: "Rotina e categorias", icone: "categoria", texto: "Onde estou gastando mais?", rapida: true },
  { grupo: "Rotina e categorias", icone: "orcamento", texto: "Como está meu orçamento?" },
  { grupo: "Rotina e categorias", icone: "resumo", texto: "Resumo da minha semana", rapida: true },
  { grupo: "Contas, cartões e fixas", icone: "saldo", texto: "Qual meu saldo total nas contas?" },
  { grupo: "Contas, cartões e fixas", icone: "cartao", texto: "Quanto está a fatura do meu cartão?" },
  { grupo: "Contas, cartões e fixas", icone: "fixas", texto: "Quais contas fixas ainda vão vencer?" },
  { grupo: "Metas", icone: "meta", texto: "Quanto falta para alcançar minhas metas?", so: "metas", rapida: true },
  { grupo: "Metas", icone: "guardar", texto: "Quanto preciso guardar por mês para bater minha meta?", so: "metas" },
  { grupo: "Investimentos", icone: "invest", texto: "Como estão meus investimentos hoje?", so: "investimentos" },
  { grupo: "Dívidas e seus direitos", icone: "divida", texto: "Como saio das minhas dívidas?" },
  { grupo: "Dívidas e seus direitos", icone: "invest", texto: "Quanto minhas dívidas vão crescer?" },
  { grupo: "Dívidas e seus direitos", icone: "desenrola", texto: "Posso entrar no Desenrola?" },
  { grupo: "Dívidas e seus direitos", icone: "nome", texto: "Paguei e meu nome continua sujo" },
  { grupo: "Dívidas e seus direitos", icone: "direitos", texto: "Quais são meus direitos com dívidas?" },
  { grupo: "Dívidas e seus direitos", icone: "noticias", texto: "Novidades sobre renegociação" },
];

// ── Utilitários ───────────────────────────────────────────────────────────

function fmt(centavos: number): string {
  return (Math.abs(centavos) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
}
function normalizar(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}
function dataHoje(ctx: ContextoFinanceiro): Date {
  return ctx.hoje ? new Date(`${ctx.hoje}T12:00:00`) : new Date();
}
function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function ddmm(isoData: string): string {
  return `${isoData.slice(8, 10)}/${isoData.slice(5, 7)}`;
}
/** Dias até o fim do mês, contando hoje. */
function diasRestantesMes(h: Date): number {
  return new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate() - h.getDate() + 1;
}
/** Dias até sábado, contando hoje (semana começa no domingo). */
function diasRestantesSemana(h: Date): number {
  return 7 - h.getDay();
}
const nomeCat = (c: { nome?: string | undefined }) => c.nome ?? "Sem nome";
const pct = (v: number, t: number) => (t > 0 ? Math.round((v / t) * 100) : 0);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ── Intenções ─────────────────────────────────────────────────────────────

export type Intencao =
  | "investimentos" | "guardar_meta" | "metas" | "fatura" | "saldo_contas" | "recorrentes"
  | "posso_gastar_hoje" | "posso_gastar_semana" | "posso_gastar_mes"
  | "rotina" | "onde_gasto" | "orcamento" | "quanto_gastei" | "saldo_mes" | "resumo_semana"
  | "desenrola" | "noticias_dividas" | "nome_sujo" | "direitos" | "dividas_crescer" | "dividas_plano"
  | "desconhecida";

// A ordem importa: o mais específico primeiro.
const PADROES: { intencao: Intencao; re: RegExp }[] = [
  { intencao: "desenrola", re: /desenrola|programa do governo/ },
  { intencao: "noticias_dividas", re: /novidade|noticia/ },
  { intencao: "nome_sujo", re: /nome (continua |esta |ta )?sujo|paguei|limpar (o |meu )?nome|negativad/ },
  { intencao: "direitos", re: /direito|\blei\b|abusiv|prescri|corte de luz|superendivid/ },
  { intencao: "dividas_crescer", re: /divida.*(cresc|juros|aumenta|quanto (vai|vao))|(cresc|juros|aumenta).*divida/ },
  { intencao: "dividas_plano", re: /divida|devo |devendo|sair d|quitar|renegoci/ },
  { intencao: "investimentos", re: /invest|carteira|acoes|\bacao\b|renda fixa|\bcdb\b|tesouro|\bfii|rendendo/ },
  { intencao: "guardar_meta", re: /guardar por mes|preciso guardar|quanto guardar|bater (a |minha |as )?meta|no prazo/ },
  { intencao: "metas", re: /meta|cofrinho|cofre|objetivo|juntando/ },
  { intencao: "fatura", re: /fatura|cartao|cartoes/ },
  { intencao: "saldo_contas", re: /saldo total|saldo nas contas|saldo das contas|quanto tenho|dinheiro nas contas|saldo do banco/ },
  { intencao: "recorrentes", re: /recorrente|fixa|vencer|vence|vencimento|boleto/ },
  { intencao: "posso_gastar_hoje", re: /(posso|consigo) (gastar|comprar).*hoje|hoje.*(posso|consigo) gastar/ },
  { intencao: "posso_gastar_semana", re: /(posso|consigo) (gastar|comprar).*semana/ },
  { intencao: "posso_gastar_mes", re: /posso gastar|posso comprar|consigo gastar|tem dinheiro/ },
  { intencao: "rotina", re: /rotina|habito/ },
  { intencao: "onde_gasto", re: /onde.*gast|gastando mais|maior gasto|categoria/ },
  { intencao: "orcamento", re: /orcamento|limite|estouro|estourei/ },
  { intencao: "quanto_gastei", re: /gastei|despesa|gastos|saiu/ },
  { intencao: "saldo_mes", re: /saldo|sobrou|resultado do mes|balanco/ },
  { intencao: "resumo_semana", re: /resumo|semana|como estou|analise|feedback/ },
];

export function detectarIntencao(pergunta: string): Intencao {
  const n = normalizar(pergunta);
  return PADROES.find((p) => p.re.test(n))?.intencao ?? "desconhecida";
}

// ── Cálculos ──────────────────────────────────────────────────────────────

/** Contas fixas (saídas) que ainda vencem até o fim do mês de `h`. */
function fixasAteFimDoMes(ctx: ContextoFinanceiro, h: Date) {
  const hoje = iso(h), fim = iso(new Date(h.getFullYear(), h.getMonth() + 1, 0));
  return ctx.recorrentesProximos.filter((r) => r.valorCentavos < 0 && r.data >= hoje && r.data <= fim);
}

/**
 * Dinheiro livre até o fim do mês: saldo nas contas (ou o resultado do mês, se não houver contas)
 * menos as contas fixas que ainda vencem e as faturas abertas.
 */
export function dinheiroLivreMes(ctx: ContextoFinanceiro): { livre: number; base: string } {
  const h = dataHoje(ctx);
  const fixas = fixasAteFimDoMes(ctx, h).reduce((s, r) => s + Math.abs(r.valorCentavos), 0);
  const faturas = (ctx.cartoes ?? []).reduce((s, c) => s + Math.max(0, c.faturaCentavos), 0);
  const temContas = (ctx.contas?.length ?? 0) > 0;
  const base = temContas ? ctx.contas!.reduce((s, c) => s + c.saldoCentavos, 0) : ctx.saldoMes;
  const partes = [temContas ? "o saldo das contas" : "o que sobrou no mês"];
  const desconto = [fixas > 0 && "as contas fixas que faltam", faturas > 0 && "as faturas abertas"].filter(Boolean);
  return { livre: base - fixas - faturas, base: desconto.length ? `${partes[0]}, já descontando ${desconto.join(" e ")}` : partes[0]! };
}

/** Meses entre hoje e o prazo (contando o mês atual), mínimo 1. */
export function mesesAtePrazo(prazo: string, hoje: Date): number {
  const [a, m] = prazo.slice(0, 7).split("-").map(Number);
  return Math.max(1, (a! - hoje.getFullYear()) * 12 + (m! - 1 - hoje.getMonth()) + 1);
}

// ── Respostas ─────────────────────────────────────────────────────────────

function semDados(o_que: string, onde: string): RespostaIA {
  return { tipo: "dica", texto: `Ainda não há ${o_que} registrados no Solis. ${onde}` };
}

function rInvestimentos(ctx: ContextoFinanceiro): RespostaIA {
  const inv = ctx.investimentos ?? [];
  if (!inv.length) return { ...semDados("investimentos", "Quando você conectar um banco pelo Meu Pluggy, eles aparecem em Invest."), aviso: AVISO_INVESTIMENTO };
  const tot = inv.reduce((s, a) => s + a.valorCentavos, 0), ap = inv.reduce((s, a) => s + a.aplicadoCentavos, 0);
  const maior = [...inv].sort((a, b) => b.valorCentavos - a.valorCentavos)[0]!;
  const dif = tot - ap;
  return {
    tipo: "info", aviso: AVISO_INVESTIMENTO,
    texto: `Você tem ${plural(inv.length, "investimento", "investimentos")} somando ${fmt(tot)}. ` +
      (ap > 0 ? `Em relação ao valor aplicado (${fmt(ap)}), a diferença é de ${dif >= 0 ? "+" : "−"}${fmt(dif)}. ` : "") +
      `O maior é "${maior.nome}", com ${fmt(maior.valorCentavos)}.`,
    cartao: {
      cabecalho: "Sua carteira hoje", titulo: "Total investido", valorCentavos: tot,
      itens: [...inv].sort((a, b) => b.valorCentavos - a.valorCentavos).slice(0, 4).map((a) => ({ rotulo: a.nome, valorCentavos: a.valorCentavos, pct: pct(a.valorCentavos, tot) })),
      ...(ap > 0 ? { destaque: `Diferença em relação ao aplicado: **${dif >= 0 ? "+" : "−"}${fmt(dif)}**.` } : {}),
      acao: { rotulo: "Ver a carteira", aba: "Investimentos" }, sugestoes: ["Onde estou gastando mais?"],
    },
  };
}

function rGuardarMeta(ctx: ContextoFinanceiro): RespostaIA {
  if (!ctx.metas.length) return semDados("metas", "Crie uma em Metas, com valor e prazo, e eu calculo quanto guardar por mês.");
  const h = dataHoje(ctx);
  const abertas = ctx.metas.filter((m) => m.atualCentavos < m.alvoCentavos);
  if (!abertas.length) return { tipo: "elogio", texto: "Todas as suas metas já foram alcançadas. 🎉" };
  const linhas = abertas.map((m) => {
    const falta = m.alvoCentavos - m.atualCentavos;
    if (!m.prazo) return `• ${m.nome}: faltam ${fmt(falta)}, mas a meta não tem prazo. Coloque um prazo nela para eu calcular.`;
    const n = mesesAtePrazo(m.prazo, h);
    return `• ${m.nome}: faltam ${fmt(falta)} até ${m.prazo.slice(5, 7)}/${m.prazo.slice(0, 4)}. Em ${plural(n, "mês", "meses")}, guarde ${fmt(Math.ceil(falta / n))} por mês.`;
  });
  const itens = abertas.map((m) => {
    const falta = m.alvoCentavos - m.atualCentavos;
    if (!m.prazo) return { rotulo: m.nome, valorCentavos: falta, sub: "faltam · sem prazo" };
    const n = mesesAtePrazo(m.prazo, h);
    return { rotulo: m.nome, valorCentavos: Math.ceil(falta / n), sub: `por mês · ${plural(n, "mês", "meses")}` };
  });
  return { tipo: "dica", texto: linhas.join("\n"), cartao: { cabecalho: "Para bater no prazo", itens, acao: { rotulo: "Ver metas", aba: "Metas" }, sugestoes: ["Quanto posso gastar esse mês?"] } };
}

function rMetas(ctx: ContextoFinanceiro): RespostaIA {
  if (!ctx.metas.length) return semDados("metas", "Toque em Metas para criar a primeira.");
  const linhas = ctx.metas.map((m) => {
    const falta = m.alvoCentavos - m.atualCentavos;
    return falta <= 0 ? `• ${m.nome}: alcançada 🎉` : `• ${m.nome}: ${Math.round(m.pct * 100)}%, faltam ${fmt(falta)}`;
  });
  const falta = ctx.metas.reduce((s, m) => s + Math.max(0, m.alvoCentavos - m.atualCentavos), 0);
  return {
    tipo: "info", texto: linhas.join("\n"),
    cartao: {
      cabecalho: "Suas metas", titulo: "Falta juntar", valorCentavos: falta,
      itens: ctx.metas.map((m) => ({ rotulo: m.nome, valorCentavos: Math.max(0, m.alvoCentavos - m.atualCentavos), pct: Math.min(100, Math.round(m.pct * 100)), sub: "concluído" })),
      acao: { rotulo: "Ver metas", aba: "Metas" }, sugestoes: ["Quanto preciso guardar por mês para bater minha meta?"],
    },
  };
}

function rFatura(ctx: ContextoFinanceiro): RespostaIA {
  const cs = ctx.cartoes ?? [];
  if (!cs.length) return semDados("cartões", "Cadastre um em Cartões ou conecte o banco pelo Meu Pluggy.");
  const tot = cs.reduce((s, c) => s + c.faturaCentavos, 0);
  return { tipo: "info", texto: cs.map((c) => `• ${c.nome}: ${fmt(c.faturaCentavos)}`).join("\n") + (cs.length > 1 ? `\nTotal das faturas: ${fmt(tot)}.` : ""),
    cartao: { cabecalho: "Faturas abertas", titulo: "Total", valorCentavos: tot, itens: cs.map((c) => ({ rotulo: c.nome, valorCentavos: c.faturaCentavos, pct: pct(c.faturaCentavos, tot) })), acao: { rotulo: "Ver cartões", aba: "Cartoes" }, sugestoes: ["Quanto posso gastar esse mês?"] } };
}

function rSaldoContas(ctx: ContextoFinanceiro): RespostaIA {
  const cs = ctx.contas ?? [];
  if (!cs.length) return semDados("contas", "Crie uma conta em Início ou conecte o banco pelo Meu Pluggy.");
  const tot = cs.reduce((s, c) => s + c.saldoCentavos, 0);
  return {
    tipo: tot < 0 ? "alerta" : "info",
    texto: cs.map((c) => `• ${c.nome}: ${c.saldoCentavos < 0 ? "−" : ""}${fmt(c.saldoCentavos)}`).join("\n") + `\nTotal nas contas: ${tot < 0 ? "−" : ""}${fmt(tot)}.`,
    cartao: { cabecalho: "Seu dinheiro hoje", titulo: "Total nas contas", valorCentavos: tot, itens: cs.map((c) => ({ rotulo: c.nome, valorCentavos: c.saldoCentavos, ...(tot > 0 && c.saldoCentavos > 0 ? { pct: pct(c.saldoCentavos, tot) } : {}) })), sugestoes: ["Quanto posso gastar hoje?"] },
  };
}

function rRecorrentes(ctx: ContextoFinanceiro): RespostaIA {
  const rs = ctx.recorrentesProximos.filter((r) => r.valorCentavos < 0);
  if (!rs.length) return { tipo: "info", texto: "Nenhuma conta fixa prevista para os próximos 30 dias." };
  const tot = rs.reduce((s, r) => s + Math.abs(r.valorCentavos), 0);
  return { tipo: "info", texto: `Contas fixas nos próximos 30 dias (${fmt(tot)} no total):\n` + rs.map((r) => `• ${ddmm(r.data)} · ${r.descricao}: ${fmt(r.valorCentavos)}`).join("\n"),
    cartao: { cabecalho: "Contas fixas", titulo: "Próximos 30 dias", valorCentavos: tot, itens: rs.map((r) => ({ rotulo: r.descricao, valorCentavos: Math.abs(r.valorCentavos), sub: ddmm(r.data) })), sugestoes: ["Quanto posso gastar esse mês?"] } };
}

function rPossoGastar(ctx: ContextoFinanceiro, quando: "hoje" | "semana" | "mes"): RespostaIA {
  const h = dataHoje(ctx);
  const { livre, base } = dinheiroLivreMes(ctx);
  if (livre <= 0) {
    return { tipo: "alerta", cartao: { cabecalho: "Atenção", destaque: `**Não sobra dinheiro livre** até o fim do mês (faltam ${fmt(livre)}). Evite gastos novos até a próxima entrada.` }, texto: `Somando ${base}, não sobra dinheiro livre até o fim do mês (faltam ${fmt(livre)}). Evite gastos novos até a próxima entrada.` };
  }
  const dias = diasRestantesMes(h);
  const nota = `A conta usa ${base}.`;
  if (quando === "mes") return { tipo: "info", cartao: { cabecalho: "Até o fim do mês", titulo: `Dinheiro livre (${plural(dias, "dia", "dias")})`, valorCentavos: livre, destaque: nota, sugestoes: ["Onde estou gastando mais?"] }, texto: `Até o fim do mês (${plural(dias, "dia", "dias")}) você tem ${fmt(livre)} livres. A conta usa ${base}.` };
  if (quando === "semana") {
    const ds = Math.min(diasRestantesSemana(h), dias);
    return { tipo: "info", cartao: { cabecalho: "Até sábado", titulo: `Pode gastar até (${plural(ds, "dia", "dias")})`, valorCentavos: Math.floor((livre / dias) * ds), destaque: nota, sugestoes: ["Quanto posso gastar esse mês?"] }, texto: `Até sábado (${plural(ds, "dia", "dias")}) dá para gastar até ${fmt(Math.floor((livre / dias) * ds))}, mantendo o mesmo ritmo até o fim do mês. A conta usa ${base}.` };
  }
  const gastoHoje = ctx.gastoHojeCentavos ?? 0;
  const limiteDia = Math.floor((livre + gastoHoje) / dias);
  const resta = limiteDia - gastoHoje;
  return {
    tipo: resta < 0 ? "alerta" : "info",
    cartao: { cabecalho: "Seu limite de hoje", titulo: resta < 0 ? "Passou do limite em" : "Pode gastar até", valorCentavos: Math.abs(resta), itens: [{ rotulo: "Limite do dia", valorCentavos: limiteDia }, { rotulo: "Já gasto hoje", valorCentavos: gastoHoje }], destaque: nota, sugestoes: ["Quanto posso gastar essa semana?"] },
    texto: resta < 0
      ? `Hoje você já passou do limite do dia em ${fmt(resta)}: o limite era ${fmt(limiteDia)} e você gastou ${fmt(gastoHoje)}.`
      : `Hoje você pode gastar até ${fmt(resta)}.${gastoHoje ? ` O limite do dia é ${fmt(limiteDia)} e você já gastou ${fmt(gastoHoje)}.` : ""} A conta usa ${base}, dividido pelos ${plural(dias, "dia", "dias")} que faltam.`,
  };
}

function rOndeGasto(ctx: ContextoFinanceiro): RespostaIA {
  if (!ctx.topCategorias.length) return semDados("gastos com categoria nos últimos 30 dias", "Lance seus gastos ou importe um extrato.");
  const top = ctx.topCategorias.slice(0, 3), tot = ctx.topCategorias.reduce((s, c) => s + c.totalCentavos, 0);
  return {
    tipo: "info", texto: "Onde mais saiu dinheiro nos últimos 30 dias:\n" + top.map((c, i) => `${i + 1}. ${nomeCat(c)}: ${fmt(c.totalCentavos)}`).join("\n"),
    cartao: { cabecalho: "Encontrei isto", titulo: "Gastos com categoria (30 dias)", valorCentavos: tot, itens: top.map((c) => ({ rotulo: nomeCat(c), valorCentavos: c.totalCentavos, pct: pct(c.totalCentavos, tot) })), destaque: `**${nomeCat(top[0]!)}** é o que mais pesa.`, sugestoes: ["Como está meu orçamento?", "Quanto posso gastar hoje?"] },
  };
}

function rRotina(ctx: ContextoFinanceiro): RespostaIA {
  if (ctx.gastoSemanaCentavos === undefined) return rOndeGasto(ctx);
  const s = ctx.gastoSemanaCentavos, ant = ctx.gastoSemanaAnteriorCentavos ?? 0;
  const top = ctx.topCategorias[0];
  let texto = `Nos últimos 7 dias você gastou ${fmt(s)}`;
  texto += ant > 0 ? `, ${s <= ant ? "menos" : "mais"} que nos 7 dias anteriores (${fmt(ant)}).` : ".";
  if (top) texto += ` A categoria que mais pesa é ${nomeCat(top)}.`;
  return {
    tipo: ant > 0 && s <= ant ? "elogio" : "info", texto,
    cartao: { cabecalho: "Sua rotina", titulo: "Gasto em 7 dias", valorCentavos: s, ...(ant > 0 ? { itens: [{ rotulo: "7 dias anteriores", valorCentavos: ant }], destaque: `**${fmt(s - ant)} ${s <= ant ? "a menos" : "a mais"}** que antes.${top ? ` ${nomeCat(top)} é o que mais pesa.` : ""}` } : {}), sugestoes: ["Onde estou gastando mais?"] },
  };
}

function rOrcamento(ctx: ContextoFinanceiro): RespostaIA {
  if (!ctx.orcamentos.length) return semDados("orçamentos", "Crie limites por categoria em Lançamentos → Orçamento.");
  const est = ctx.orcamentos.filter((o) => o.restanteCentavos < 0);
  const quase = ctx.orcamentos.filter((o) => o.restanteCentavos >= 0 && o.restanteCentavos < o.limiteCentavos * 0.1);
  const linhas = ctx.orcamentos.map((o) => `• ${nomeCat(o)}: ${fmt(o.gastosCentavos)} de ${fmt(o.limiteCentavos)}${o.restanteCentavos < 0 ? " (estourou)" : ""}`);
  const cab = est.length ? `${plural(est.length, "orçamento estourou", "orçamentos estouraram")} este mês.`
    : quase.length ? `${plural(quase.length, "orçamento está", "orçamentos estão")} quase no limite.`
    : "Todos os orçamentos estão dentro do limite. 🎉";
  return {
    tipo: est.length || quase.length ? "alerta" : "elogio", texto: `${cab}\n${linhas.join("\n")}`,
    cartao: { cabecalho: cab, itens: ctx.orcamentos.map((o) => ({ rotulo: nomeCat(o), valorCentavos: o.gastosCentavos, pct: pct(o.gastosCentavos, o.limiteCentavos), sub: `de ${fmt(o.limiteCentavos)}` })), sugestoes: ["Onde estou gastando mais?"] },
  };
}

function rQuantoGastei(ctx: ContextoFinanceiro): RespostaIA {
  const top = ctx.topCategorias[0];
  return {
    tipo: "info",
    texto: `Neste mês você gastou ${fmt(ctx.totalDespesas)} e recebeu ${fmt(ctx.totalReceitas)}.` + (top ? ` O maior gasto é ${nomeCat(top)} (${fmt(top.totalCentavos)}).` : ""),
    cartao: {
      cabecalho: "Encontrei isto", titulo: "Gasto no mês", valorCentavos: ctx.totalDespesas,
      itens: [{ rotulo: "Recebido no mês", valorCentavos: ctx.totalReceitas }],
      destaque: ctx.saldoMes >= 0 ? `Sobraram **${fmt(ctx.saldoMes)}**.` : `O mês está **${fmt(ctx.saldoMes)} no negativo**.`,
      sugestoes: ["Onde estou gastando mais?"],
    },
  };
}

function rSaldoMes(ctx: ContextoFinanceiro): RespostaIA {
  const pos = ctx.saldoMes >= 0;
  return {
    tipo: pos ? "info" : "alerta",
    texto: pos
      ? `Neste mês você recebeu ${fmt(ctx.totalReceitas)} e gastou ${fmt(ctx.totalDespesas)}. Sobrou ${fmt(ctx.saldoMes)}.`
      : `Neste mês você recebeu ${fmt(ctx.totalReceitas)} e gastou ${fmt(ctx.totalDespesas)}. Está ${fmt(ctx.saldoMes)} no negativo.`,
  };
}

function rResumoSemana(ctx: ContextoFinanceiro): RespostaIA {
  const linhas: string[] = [];
  if (ctx.gastoSemanaCentavos !== undefined) {
    const ant = ctx.gastoSemanaAnteriorCentavos ?? 0;
    linhas.push(`Gastos dos últimos 7 dias: ${fmt(ctx.gastoSemanaCentavos)}${ant > 0 ? ` (antes: ${fmt(ant)})` : ""}.`);
  }
  linhas.push(ctx.saldoMes >= 0 ? `✅ Mês positivo: sobram ${fmt(ctx.saldoMes)}.` : `⚠️ Mês negativo em ${fmt(ctx.saldoMes)}.`);
  const est = ctx.orcamentos.filter((o) => o.restanteCentavos < 0).length;
  if (est) linhas.push(`⚠️ ${plural(est, "orçamento estourado", "orçamentos estourados")}.`);
  else if (ctx.orcamentos.length) linhas.push("✅ Orçamentos dentro do limite.");
  const fixas = fixasAteFimDoMes(ctx, dataHoje(ctx)).length;
  if (fixas) linhas.push(`📅 ${plural(fixas, "conta fixa ainda vence", "contas fixas ainda vencem")} este mês.`);
  const ant = ctx.gastoSemanaAnteriorCentavos ?? 0;
  return {
    tipo: ctx.saldoMes >= 0 && !est ? "elogio" : "info", texto: linhas.join("\n"),
    cartao: {
      cabecalho: "Sua semana",
      ...(ctx.gastoSemanaCentavos !== undefined ? { titulo: "Gasto em 7 dias", valorCentavos: ctx.gastoSemanaCentavos } : {}),
      itens: [
        ...(ant > 0 ? [{ rotulo: "7 dias anteriores", valorCentavos: ant }] : []),
        { rotulo: ctx.saldoMes >= 0 ? "Sobra no mês" : "Negativo no mês", valorCentavos: Math.abs(ctx.saldoMes) },
      ],
      destaque: [est ? `**${plural(est, "orçamento estourado", "orçamentos estourados")}**.` : ctx.orcamentos.length ? "Orçamentos dentro do limite." : "",
        fixas ? `${plural(fixas, "conta fixa ainda vence", "contas fixas ainda vencem")} este mês.` : ""].filter(Boolean).join(" "),
      sugestoes: ["Onde estou gastando mais?"],
    },
  };
}

// ── Dívidas e direitos ────────────────────────────────────────────────────

const AVISO_ESTIMATIVA = "Estimativa com a taxa média do banco publicada pelo Banco Central. O valor certo está no app do banco ou no boleto.";
const pctMes = (n: number) => `${String(n).replace(".", ",")}% ao mês`;

function rDividasPlano(ctx: ContextoFinanceiro): RespostaIA {
  const ds = ctx.dividas ?? [];
  if (!ds.length) return { tipo: "elogio", texto: "Você não cadastrou dívidas. Se aparecer alguma, me conta que eu te ajudo a organizar.", cartao: { cabecalho: "Suas dívidas", destaque: "Você não cadastrou **nenhuma dívida**. Se aparecer alguma, me conta que eu te ajudo a organizar.", sugestoes: ["Quais são meus direitos com dívidas?"] } };
  const total = ds.reduce((s, d) => s + d.hojeCentavos, 0), livre = Math.max(0, dinheiroLivreMes(ctx).livre), p = ds[0]!;
  const destaque = `A ordem começa pela que tem **juros mais altos**, porque é a que mais cresce.\n1. **Ligue primeiro para ${p.credor || "o credor da primeira"}** e peça para parcelar ou quitar com desconto. Pagar antes dá direito a desconto nos juros.\n2. Só aceite parcela que caiba: este mês sobram **${fmt(livre)}** depois das contas fixas e faturas.\n3. ${AVISO_GOLPE}`;
  return {
    tipo: "dica", texto: `Total das dívidas hoje: ${fmt(total)}. Comece por ${p.rotulo} (${p.credor}).`, aviso: "Não é recomendação de investimento nem aconselhamento jurídico.",
    cartao: {
      cabecalho: "Plano para sair das dívidas", titulo: "Total hoje", valorCentavos: total,
      itens: ds.map((d, i) => ({ rotulo: `${i + 1}º ${d.rotulo} · ${d.credor}`, valorCentavos: d.hojeCentavos, sub: [d.taxaMes ? pctMes(d.taxaMes) : "sem juros altos", d.negativada === "sim" ? "nome sujo" : ""].filter(Boolean).join(" · ") })),
      destaque, sugestoes: ["Posso entrar no Desenrola?", "Quanto minhas dívidas vão crescer?"],
    },
  };
}

function rDividasCrescer(ctx: ContextoFinanceiro): RespostaIA {
  const ds = (ctx.dividas ?? []).filter((d) => !d.emDia);
  if (!ds.length) return { tipo: "elogio", texto: "Você não tem dívidas atrasadas cadastradas, então nada está crescendo com juros de atraso.", cartao: { cabecalho: "Suas dívidas", destaque: "Nenhuma dívida atrasada cadastrada: **nada está crescendo** com juros de atraso.", sugestoes: ["Quais são meus direitos com dívidas?"] } };
  const hoje = ds.reduce((s, d) => s + d.hojeCentavos, 0), em90 = ds.reduce((s, d) => s + d.em90Centavos, 0);
  return {
    tipo: "alerta", texto: `Hoje: ${fmt(hoje)}. Em 90 dias, sem pagar: ${fmt(em90)}.`, aviso: AVISO_ESTIMATIVA,
    cartao: {
      cabecalho: "Se nada for pago", titulo: "Daqui a 90 dias", valorCentavos: em90,
      itens: ds.map((d) => ({ rotulo: `${d.rotulo} · ${d.credor}`, valorCentavos: d.em90Centavos, sub: `hoje ${fmt(d.hojeCentavos)}${d.taxaMes ? ` · ${pctMes(d.taxaMes)}` : ""}` })),
      destaque: `Hoje o total é **${fmt(hoje)}**. Em 90 dias, só de juros e multa, aumenta **${fmt(em90 - hoje)}**.`, sugestoes: ["Como saio das minhas dívidas?"],
    },
  };
}

function rDesenrola(ctx: ContextoFinanceiro): RespostaIA {
  const cabem = (ctx.dividas ?? []).filter((d) => d.desenrola3), t = DIREITOS.desenrola;
  const abre = cabem.length
    ? `**${cabem.length === 1 ? "Uma dívida sua parece" : `${cabem.length} dívidas suas parecem`} se encaixar no Desenrola 3.0.** Quando a renegociação abrir, o Solis avisa.\n`
    : ctx.dividas?.length ? "Nenhuma dívida sua se encaixa no Desenrola 3.0.\n" : "";
  return {
    tipo: cabem.length ? "elogio" : "info", texto: abre + t.texto, fontes: t.fontes, aviso: "Regras de programas do governo mudam. Confira sempre no gov.br antes de fechar acordo.",
    cartao: { cabecalho: t.titulo, itens: cabem.map((d) => ({ rotulo: `${d.rotulo} · ${d.credor}`, valorCentavos: d.hojeCentavos, sub: "pode entrar no Desenrola 3.0" })), destaque: abre + t.texto, sugestoes: ["Como saio das minhas dívidas?"] },
  };
}

function rTema(id: "nome_sujo" | "direitos", sugestoes: string[]): RespostaIA {
  const t = DIREITOS[id];
  return { tipo: "info", texto: t.texto, fontes: t.fontes, aviso: AVISO_JURIDICO, cartao: { cabecalho: t.titulo, destaque: t.texto, sugestoes } };
}

function rNoticias(ctx: ContextoFinanceiro): RespostaIA {
  const ns = ctx.noticias ?? [];
  if (!ns.length) {
    const t = DIREITOS.desenrola;
    return { tipo: "info", texto: t.texto, fontes: t.fontes, aviso: "Sem notícias novas do gov.br agora (ou sem internet). Este é o resumo guardado no Solis.", cartao: { cabecalho: "Novidades sobre renegociação", destaque: t.texto, sugestoes: ["Posso entrar no Desenrola?"] } };
  }
  return {
    tipo: "info", texto: ns.map((n) => n.titulo).join("\n"), fontes: ns.map((n) => ({ titulo: n.titulo, url: n.link })),
    aviso: "Notícias oficiais do gov.br. Toque para ler no site.",
    cartao: { cabecalho: "Novidades sobre renegociação", destaque: `Encontrei **${plural(ns.length, "notícia", "notícias")}** no gov.br sobre dívidas e renegociação.`, sugestoes: ["Posso entrar no Desenrola?"] },
  };
}

// ── Ponto de entrada ──────────────────────────────────────────────────────

export function responder(pergunta: string, ctx: ContextoFinanceiro): RespostaIA {
  switch (detectarIntencao(pergunta)) {
    case "investimentos": return rInvestimentos(ctx);
    case "guardar_meta": return rGuardarMeta(ctx);
    case "metas": return rMetas(ctx);
    case "fatura": return rFatura(ctx);
    case "saldo_contas": return rSaldoContas(ctx);
    case "recorrentes": return rRecorrentes(ctx);
    case "posso_gastar_hoje": return rPossoGastar(ctx, "hoje");
    case "posso_gastar_semana": return rPossoGastar(ctx, "semana");
    case "posso_gastar_mes": return rPossoGastar(ctx, "mes");
    case "rotina": return rRotina(ctx);
    case "onde_gasto": return rOndeGasto(ctx);
    case "orcamento": return rOrcamento(ctx);
    case "quanto_gastei": return rQuantoGastei(ctx);
    case "saldo_mes": return rSaldoMes(ctx);
    case "resumo_semana": return rResumoSemana(ctx);
    case "desenrola": return rDesenrola(ctx);
    case "noticias_dividas": return rNoticias(ctx);
    case "nome_sujo": return rTema("nome_sujo", ["Quais são meus direitos com dívidas?"]);
    case "direitos": return rTema("direitos", ["Paguei e meu nome continua sujo", "Como saio das minhas dívidas?"]);
    case "dividas_crescer": return rDividasCrescer(ctx);
    case "dividas_plano": return rDividasPlano(ctx);
    default:
      return { tipo: "dica", texto: "Não encontrei isso nos seus dados. Posso responder sobre saldo, gastos, orçamento, cartões, contas fixas, metas e investimentos. Toque em + para ver as perguntas prontas." };
  }
}

/** Fatos do cofre em texto, para o modelo local. Só o que existe; nada é estimado. */
export function fatosParaModelo(ctx: ContextoFinanceiro): string {
  const l: string[] = [];
  const h = dataHoje(ctx);
  l.push(`Hoje: ${iso(h)}. Faltam ${diasRestantesMes(h)} dias para o fim do mês.`);
  l.push(`Mês ${ctx.mes}/${ctx.ano}: receitas ${fmt(ctx.totalReceitas)}, despesas ${fmt(ctx.totalDespesas)}, resultado ${ctx.saldoMes < 0 ? "−" : ""}${fmt(ctx.saldoMes)}.`);
  if (ctx.contas?.length) l.push("Contas: " + ctx.contas.map((c) => `${c.nome} ${c.saldoCentavos < 0 ? "−" : ""}${fmt(c.saldoCentavos)}`).join("; ") + ".");
  else l.push("Contas: nenhuma registrada.");
  if (ctx.cartoes?.length) l.push("Faturas abertas: " + ctx.cartoes.map((c) => `${c.nome} ${fmt(c.faturaCentavos)}`).join("; ") + ".");
  else l.push("Cartões: nenhum registrado.");
  if (ctx.gastoHojeCentavos !== undefined) l.push(`Gasto hoje: ${fmt(ctx.gastoHojeCentavos)}.`);
  if (ctx.gastoSemanaCentavos !== undefined) l.push(`Gasto nos últimos 7 dias: ${fmt(ctx.gastoSemanaCentavos)}; nos 7 dias anteriores: ${fmt(ctx.gastoSemanaAnteriorCentavos ?? 0)}.`);
  l.push(`Dinheiro livre até o fim do mês (calculado): ${fmt(dinheiroLivreMes(ctx).livre)}${dinheiroLivreMes(ctx).livre < 0 ? " negativo" : ""}.`);
  l.push(ctx.topCategorias.length ? "Gastos por categoria (30 dias): " + ctx.topCategorias.map((c) => `${nomeCat(c)} ${fmt(c.totalCentavos)}`).join("; ") + "." : "Gastos por categoria: nenhum registrado.");
  l.push(ctx.orcamentos.length ? "Orçamentos: " + ctx.orcamentos.map((o) => `${nomeCat(o)} gastou ${fmt(o.gastosCentavos)} de ${fmt(o.limiteCentavos)}`).join("; ") + "." : "Orçamentos: nenhum registrado.");
  const fixas = ctx.recorrentesProximos.filter((r) => r.valorCentavos < 0);
  l.push(fixas.length ? "Contas fixas a vencer (30 dias): " + fixas.map((r) => `${ddmm(r.data)} ${r.descricao} ${fmt(r.valorCentavos)}`).join("; ") + "." : "Contas fixas a vencer: nenhuma registrada.");
  l.push(ctx.metas.length ? "Metas: " + ctx.metas.map((m) => `${m.nome} ${fmt(m.atualCentavos)} de ${fmt(m.alvoCentavos)}${m.prazo ? `, prazo ${m.prazo.slice(0, 7)}` : ", sem prazo"}`).join("; ") + "." : "Metas: nenhuma registrada.");
  l.push(ctx.investimentos?.length ? "Investimentos: " + ctx.investimentos.map((a) => `${a.nome} ${fmt(a.valorCentavos)} (aplicado ${fmt(a.aplicadoCentavos)})`).join("; ") + "." : "Investimentos: nenhum registrado.");
  l.push(ctx.dividas?.length ? "Dívidas (estimativa de hoje): " + ctx.dividas.map((d) => `${d.rotulo} ${d.credor} ${fmt(d.hojeCentavos)}${d.taxaMes ? ` a ${pctMes(d.taxaMes)}` : ""}${d.negativada === "sim" ? ", nome sujo" : ""}`).join("; ") + "." : "Dívidas: nenhuma registrada.");
  return l.join("\n");
}

// ── Alertas automáticos ───────────────────────────────────────────────────

export function gerarAlertas(ctx: ContextoFinanceiro): RespostaIA[] {
  const alertas: RespostaIA[] = [];
  for (const o of ctx.orcamentos) {
    if (o.restanteCentavos < 0) alertas.push({ tipo: "alerta", texto: `Orçamento estourado: ${fmt(Math.abs(o.restanteCentavos))} acima do limite.` });
  }
  const em7dias = dataHoje(ctx);
  em7dias.setDate(em7dias.getDate() + 7);
  for (const r of ctx.recorrentesProximos) {
    if (new Date(r.data) <= em7dias) alertas.push({ tipo: "alerta", texto: `Conta recorrente próxima: "${r.descricao}" em ${r.data} — ${fmt(r.valorCentavos)}.` });
  }
  if (ctx.saldoMes < 0) alertas.push({ tipo: "alerta", texto: `Saldo do mês está negativo (${fmt(ctx.saldoMes)}). Revise seus gastos.` });
  return alertas;
}
