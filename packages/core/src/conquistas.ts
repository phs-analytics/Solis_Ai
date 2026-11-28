/**
 * Conquistas do Perfil: pequenas metas de hábito, sem pressão. Só leem fatos que já existem no cofre.
 */
export type FatosConquistas = {
  contas: number;
  lancamentos: number;
  /** Maior sequência de dias seguidos com algum gasto anotado. */
  diasSeguidosMax: number;
  /** Meses fechados com receitas maiores que despesas. */
  mesesNoAzul: number;
  /** Maior sequência de depósitos seguidos numa mesma meta, sem retirada no meio. */
  depositosSeguidosMax: number;
  /** Soma do que está guardado nas metas e cofrinhos. */
  guardadoCentavos: number;
  dividasQuitadas: number;
  metasConcluidas: number;
  /** Limites de orçamento criados. */
  orcamentos: number;
  /** Categorias diferentes usadas nos lançamentos. */
  categoriasUsadas: number;
  /** Já sincronizou os bancos pelo Meu Pluggy. */
  sincronizouBanco: boolean;
};

export type Conquista = { id: string; titulo: string; descricao: string; icone: string; feita: boolean; progresso: number; meta: number; unidade?: string };

const R = (reais: number) => reais * 100;

export function calcularConquistas(f: FatosConquistas): Conquista[] {
  const c = (id: string, titulo: string, descricao: string, icone: string, atual: number, meta: number, unidade?: string): Conquista =>
    ({ id, titulo, descricao, icone, feita: atual >= meta, progresso: Math.min(atual, meta), meta, ...(unidade ? { unidade } : {}) });
  return [
    c("primeiro_passo", "Primeiro passo", "Criou a primeira conta ou anotou o primeiro gasto", "star", f.contas + f.lancamentos > 0 ? 1 : 0, 1),
    c("anotador", "Anotador", "Registrou 10 lançamentos", "list", f.lancamentos, 10, "lançamentos"),
    c("caderno_cheio", "Caderno cheio", "Registrou 100 lançamentos", "book", f.lancamentos, 100, "lançamentos"),
    c("semana", "Semana organizada", "Anotou gastos 7 dias seguidos", "clock", f.diasSeguidosMax, 7, "dias"),
    c("quinzena", "Quinzena firme", "Anotou gastos 15 dias seguidos", "sparkles", f.diasSeguidosMax, 15, "dias"),
    c("mes_dedicado", "Mês dedicado", "Anotou gastos 30 dias seguidos", "heart", f.diasSeguidosMax, 30, "dias"),
    c("mes_azul", "Mês no azul", "Fechou um mês ganhando mais do que gastou", "arrow-trend-up", f.mesesNoAzul, 1),
    c("trimestre_azul", "Trimestre no azul", "Fechou 3 meses ganhando mais do que gastou", "chart-line-up", f.mesesNoAzul, 3, "meses"),
    c("guardiao", "Guardião do cofrinho", "Guardou dinheiro numa meta 3 vezes seguidas", "piggy-bank", f.depositosSeguidosMax, 3, "depósitos"),
    c("constante", "Constância", "Guardou dinheiro numa meta 10 vezes seguidas", "arrows-repeat", f.depositosSeguidosMax, 10, "depósitos"),
    c("reserva", "Reserva iniciada", "Juntou os primeiros R$ 500,00 guardados", "shield-check", f.guardadoCentavos, R(500), "centavos"),
    c("mil_guardado", "Mil guardados", "Juntou R$ 1.000,00 guardados", "coins", f.guardadoCentavos, R(1000), "centavos"),
    c("cinco_mil", "Cinco mil guardados", "Juntou R$ 5.000,00 guardados", "sack-dollar", f.guardadoCentavos, R(5000), "centavos"),
    c("meta_cumprida", "Meta cumprida", "Completou uma meta", "bullseye", f.metasConcluidas, 1),
    c("sonhador", "Sonhos realizados", "Completou 3 metas", "gift", f.metasConcluidas, 3, "metas"),
    c("livre_dividas", "Livre de dívidas", "Quitou uma dívida cadastrada", "check-circle", f.dividasQuitadas, 1),
    c("faxina", "Faxina financeira", "Quitou 3 dívidas cadastradas", "party-horn", f.dividasQuitadas, 3, "dívidas"),
    c("planejador", "Planejador", "Criou um limite de orçamento", "chart-pie", f.orcamentos, 1),
    c("detalhista", "Detalhista", "Usou 5 categorias diferentes nos lançamentos", "box", f.categoriasUsadas, 5, "categorias"),
    c("conectado", "Banco conectado", "Sincronizou seus bancos pelo Meu Pluggy", "bank", f.sincronizouBanco ? 1 : 0, 1),
  ];
}

/** Maior sequência de dias seguidos numa lista de datas AAAA-MM-DD (sem ordem nem repetição garantidas). */
export function maiorSequenciaDias(datas: string[]): number {
  const dias = [...new Set(datas)].map((d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5).sort((a, b) => a - b);
  let max = 0, atual = 0;
  dias.forEach((d, i) => { atual = i > 0 && d - dias[i - 1]! === 1 ? atual + 1 : 1; max = Math.max(max, atual); });
  return max;
}
