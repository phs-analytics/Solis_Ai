/** Notificações do sino: fatos da última semana, montados só com os dados do próprio celular. */

export type TipoNotificacao = "lancamento" | "vencimento" | "orcamento" | "meta" | "sincronizacao";
export type DestinoNotificacao = "Lancamentos" | "Metas" | "ConexaoBancaria";

export type Notificacao = {
  id: string;
  tipo: TipoNotificacao;
  titulo: string;
  texto: string;
  /** Quando aconteceu (ISO). Avisos de condição (vencimento, orçamento) usam o começo do dia. */
  quando: string;
  destino?: DestinoNotificacao;
};

export type EntradaNotificacoes = {
  agora: Date;
  lancamentos: { id: string; descricao: string; valorCentavos: number; tipo: string; data: string; criadoEm: string }[];
  /** Contas a pagar já previstas: valorCentavos negativo = despesa. */
  vencimentos: { data: string; descricao: string; valorCentavos: number }[];
  orcamentos: { nome: string; limiteCentavos: number; gastosCentavos: number }[];
  depositosMetas: { id: string; nome: string; valorCentavos: number; criadoEm: string }[];
  ultimaSync: string | null;
};

export const JANELA_NOTIFICACOES_H = 168; // 7 dias
/** Só lançamentos a partir de R$ 100 viram aviso; os menores só enchem a lista. */
export const LANCAMENTO_GRANDE_CENTAVOS = 10_000;
export const MAX_NOTIFICACOES = 30;

const HORA = 3_600_000;

function fmt(centavos: number): string {
  return (Math.abs(centavos) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
}
function dia(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function notificacoesRecentes(e: EntradaNotificacoes): Notificacao[] {
  const agora = e.agora.getTime();
  const desde = agora - JANELA_NOTIFICACOES_H * HORA;
  const dentro = (iso: string) => { const t = Date.parse(iso); return t >= desde && t <= agora; };
  // Avisos de condição (vencimento, orçamento) valem para o dia todo: contam como novos uma vez por dia, não a cada consulta.
  const inicioDoDia = new Date(e.agora.getFullYear(), e.agora.getMonth(), e.agora.getDate()).toISOString();
  const out: Notificacao[] = [];

  const hoje = dia(e.agora);
  const diasAFrente = (n: number) => dia(new Date(e.agora.getFullYear(), e.agora.getMonth(), e.agora.getDate() + n));
  const amanha = diasAFrente(1);

  for (const l of e.lancamentos) {
    if (l.tipo === "transferencia" || Math.abs(l.valorCentavos) < LANCAMENTO_GRANDE_CENTAVOS) continue;
    // Importações trazem lançamentos antigos com criadoEm de agora: a data do lançamento também tem de estar na janela.
    if (!dentro(l.criadoEm) || l.data < dia(new Date(desde))) continue;
    const entrada = l.tipo === "receita";
    out.push({ id: `l-${l.id}`, tipo: "lancamento", quando: l.criadoEm, destino: "Lancamentos",
      titulo: entrada ? "Dinheiro entrou" : "Gasto registrado", texto: `${entrada ? "+" : "−"} ${fmt(l.valorCentavos)} em ${l.descricao}` });
  }

  for (const v of e.vencimentos) {
    if (v.valorCentavos >= 0 || v.data < hoje || v.data > diasAFrente(2)) continue;
    const quando = v.data === hoje ? "vence hoje" : v.data === amanha ? "vence amanhã" : "vence em 2 dias";
    out.push({ id: `v-${v.data}-${v.descricao}`, tipo: "vencimento", quando: inicioDoDia, destino: "Lancamentos",
      titulo: "Conta chegando", texto: `${v.descricao} ${quando}: ${fmt(v.valorCentavos)}` });
  }

  for (const o of e.orcamentos) {
    if (o.limiteCentavos <= 0) continue;
    if (o.gastosCentavos > o.limiteCentavos)
      out.push({ id: `o-${o.nome}`, tipo: "orcamento", quando: inicioDoDia, destino: "Lancamentos", titulo: "Orçamento estourado", texto: `${o.nome}: ${fmt(o.gastosCentavos - o.limiteCentavos)} acima do limite.` });
    else if (o.gastosCentavos >= o.limiteCentavos * 0.9)
      out.push({ id: `o-${o.nome}`, tipo: "orcamento", quando: inicioDoDia, destino: "Lancamentos", titulo: "Perto do limite", texto: `${o.nome}: já usou ${Math.round((o.gastosCentavos / o.limiteCentavos) * 100)}% do orçamento.` });
  }

  for (const m of e.depositosMetas) {
    if (m.valorCentavos <= 0 || !dentro(m.criadoEm)) continue;
    out.push({ id: `m-${m.id}`, tipo: "meta", quando: m.criadoEm, destino: "Metas", titulo: "Você guardou dinheiro", texto: `${fmt(m.valorCentavos)} em ${m.nome}` });
  }

  if (e.ultimaSync && dentro(e.ultimaSync))
    out.push({ id: "sync", tipo: "sincronizacao", quando: e.ultimaSync, destino: "ConexaoBancaria", titulo: "Bancos atualizados", texto: "Seus lançamentos do Meu Pluggy foram sincronizados." });

  return out.sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando)).slice(0, MAX_NOTIFICACOES);
}

/** Quantas notificações chegaram depois da última vez que a pessoa abriu o sino. */
export function contarNaoVistas(lista: Notificacao[], vistoEm: string | null): number {
  if (!vistoEm) return lista.length;
  const t = Date.parse(vistoEm);
  return lista.filter((n) => Date.parse(n.quando) > t).length;
}

/** "agora", "há 3 h", "ontem". */
export function quandoRelativo(iso: string, agora: Date): string {
  const min = Math.max(0, Math.round((agora.getTime() - Date.parse(iso)) / 60_000));
  if (min < 2) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return h < 48 ? "ontem" : `há ${Math.floor(h / 24)} dias`;
}

/** Texto do horário na lista: avisos de condição mostram "hoje". */
export function rotuloQuando(n: Notificacao, agora: Date): string {
  return n.tipo === "vencimento" || n.tipo === "orcamento" ? "hoje" : quandoRelativo(n.quando, agora);
}
