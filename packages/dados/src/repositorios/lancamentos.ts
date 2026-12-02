import { aprenderCorrecao, sugerirCategoria, type RegraCategoria } from "@solis/core";
import type { Banco } from "../vault.js";

export type TipoLancamento = "receita" | "despesa" | "transferencia";

export type Lancamento = {
  id: string;
  contaId: string;
  valorCentavos: number;
  descricao: string;
  categoriaId: string | null;
  data: string;
  tipo: TipoLancamento;
  recorrente: boolean;
  criadoEm: string;
  atualizadoEm: string;
  /** Veio do Meu Pluggy: só a categoria e a descrição podem mudar (a próxima sincronização traria o resto de volta). */
  externoId?: string | null;
  /** As duas pontas de uma transferência têm o mesmo parId. */
  parId?: string | null;
};

export type FiltroLancamentos = {
  contaId?: string;
  tipo?: TipoLancamento;
  categoriaId?: string;
  busca?: string;
  /** "7d" | "30d" | "60d" | {de: string; ate: string} */
  periodo?: "7d" | "30d" | "60d" | { de: string; ate: string };
};

function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function agora(): string {
  return new Date().toISOString();
}

function mapear(r: Record<string, unknown>): Lancamento {
  return {
    id: r.id as string,
    contaId: r.conta_id as string,
    valorCentavos: r.valor_centavos as number,
    descricao: r.descricao as string,
    categoriaId: r.categoria_id as string | null,
    data: r.data as string,
    tipo: r.tipo as TipoLancamento,
    recorrente: (r.recorrente as number) === 1,
    criadoEm: r.criado_em as string,
    atualizadoEm: r.atualizado_em as string,
    externoId: (r.externo_id as string | null) ?? null,
    parId: (r.par_id as string | null) ?? null,
  };
}

function periodoParaDatas(periodo: FiltroLancamentos["periodo"]): { de: string; ate: string } {
  const ate = new Date();
  const de = new Date();
  if (periodo === "7d") de.setDate(de.getDate() - 7);
  else if (periodo === "30d") de.setDate(de.getDate() - 30);
  else if (periodo === "60d") de.setDate(de.getDate() - 60);
  else if (periodo && typeof periodo === "object") return periodo;
  return { de: de.toISOString().slice(0, 10), ate: ate.toISOString().slice(0, 10) };
}

export async function listarLancamentos(
  banco: Banco,
  filtro: FiltroLancamentos = {}
): Promise<Lancamento[]> {
  const condicoes: string[] = [];
  const params: (string | number | null)[] = [];

  if (filtro.contaId) { condicoes.push("conta_id = ?"); params.push(filtro.contaId); }
  if (filtro.tipo) { condicoes.push("tipo = ?"); params.push(filtro.tipo); }
  if (filtro.categoriaId) { condicoes.push("categoria_id = ?"); params.push(filtro.categoriaId); }
  if (filtro.busca) { condicoes.push("descricao LIKE ?"); params.push(`%${filtro.busca}%`); }
  if (filtro.periodo) {
    const { de, ate } = periodoParaDatas(filtro.periodo);
    condicoes.push("data BETWEEN ? AND ?");
    params.push(de, ate);
  }

  const where = condicoes.length ? `WHERE ${condicoes.join(" AND ")}` : "";
  const rows = await banco.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM lancamentos ${where} ORDER BY data DESC, criado_em DESC`,
    params
  );
  return rows.map(mapear);
}

export async function criarLancamento(
  banco: Banco,
  dados: Pick<Lancamento, "contaId" | "valorCentavos" | "descricao" | "categoriaId" | "data" | "tipo" | "recorrente">
): Promise<Lancamento> {
  const ts = agora();
  const lancamento: Lancamento = { id: uuid(), ...dados, criadoEm: ts, atualizadoEm: ts };
  await banco.runAsync(
    `INSERT INTO lancamentos
       (id, conta_id, valor_centavos, descricao, categoria_id, data, tipo, recorrente, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      lancamento.id, lancamento.contaId, lancamento.valorCentavos,
      lancamento.descricao, lancamento.categoriaId, lancamento.data,
      lancamento.tipo, lancamento.recorrente ? 1 : 0,
      lancamento.criadoEm, lancamento.atualizadoEm,
    ]
  );
  return lancamento;
}

export async function buscarLancamento(banco: Banco, id: string): Promise<Lancamento | null> {
  const r = await banco.getFirstAsync<Record<string, unknown>>("SELECT * FROM lancamentos WHERE id = ?", [id]);
  return r ? mapear(r) : null;
}

/** Transferência: sai de uma conta e entra na outra, numa transação só, com o mesmo par_id. */
export async function criarTransferencia(
  banco: Banco,
  dados: { de: { contaId: string; descricao: string }; para: { contaId: string; descricao: string }; centavos: number; data: string; categoriaId: string | null }
): Promise<string> {
  if (dados.de.contaId === dados.para.contaId) throw new Error("Escolha duas contas diferentes.");
  const par = uuid(), ts = agora(), v = Math.abs(dados.centavos);
  const sql = `INSERT INTO lancamentos
     (id, conta_id, valor_centavos, descricao, categoria_id, data, tipo, recorrente, criado_em, atualizado_em, par_id)
     VALUES (?, ?, ?, ?, ?, ?, 'transferencia', 0, ?, ?, ?)`;
  await banco.withTransactionAsync(async () => {
    await banco.runAsync(sql, [uuid(), dados.de.contaId, -v, dados.de.descricao, dados.categoriaId, dados.data, ts, ts, par]);
    await banco.runAsync(sql, [uuid(), dados.para.contaId, v, dados.para.descricao, dados.categoriaId, dados.data, ts, ts, par]);
  });
  return par;
}

/**
 * Edita um lançamento. Na transferência, valor, data e categoria valem para as duas pontas (cada uma com seu sinal).
 * Lançamento do Meu Pluggy só aceita categoria e descrição.
 */
export async function atualizarLancamento(
  banco: Banco,
  id: string,
  dados: Partial<Pick<Lancamento, "valorCentavos" | "descricao" | "categoriaId" | "data" | "tipo">>
): Promise<void> {
  const atual = await buscarLancamento(banco, id);
  if (!atual) throw new Error("Lançamento não encontrado.");
  const mudaValor = dados.valorCentavos !== undefined && dados.valorCentavos !== atual.valorCentavos;
  const mudaData = dados.data !== undefined && dados.data !== atual.data;
  const mudaTipo = dados.tipo !== undefined && dados.tipo !== atual.tipo;
  if (atual.externoId && (mudaValor || mudaData || mudaTipo)) {
    throw new Error("Este lançamento veio do banco: só dá para mudar a categoria e a descrição.");
  }
  if (atual.parId && mudaTipo) throw new Error("Uma transferência não pode virar outro tipo. Exclua e lance de novo.");

  const campos: string[] = ["atualizado_em = ?"];
  const valores: (string | number | null)[] = [agora()];
  if (dados.valorCentavos !== undefined) { campos.push("valor_centavos = ?"); valores.push(dados.valorCentavos); }
  if (dados.descricao !== undefined) { campos.push("descricao = ?"); valores.push(dados.descricao); }
  if (dados.categoriaId !== undefined) { campos.push("categoria_id = ?"); valores.push(dados.categoriaId); }
  if (dados.data !== undefined) { campos.push("data = ?"); valores.push(dados.data); }
  if (dados.tipo !== undefined) { campos.push("tipo = ?"); valores.push(dados.tipo); }
  valores.push(id);

  await banco.withTransactionAsync(async () => {
    await banco.runAsync(`UPDATE lancamentos SET ${campos.join(", ")} WHERE id = ?`, valores);
    if (!atual.parId) return;
    // A outra ponta recebe o mesmo valor com o sinal trocado, a mesma data e a mesma categoria.
    const outra: string[] = ["atualizado_em = ?"];
    const vals: (string | number | null)[] = [agora()];
    if (dados.valorCentavos !== undefined) { outra.push("valor_centavos = ?"); vals.push(-dados.valorCentavos); }
    if (dados.categoriaId !== undefined) { outra.push("categoria_id = ?"); vals.push(dados.categoriaId); }
    if (dados.data !== undefined) { outra.push("data = ?"); vals.push(dados.data); }
    vals.push(atual.parId, id);
    await banco.runAsync(`UPDATE lancamentos SET ${outra.join(", ")} WHERE par_id = ? AND id <> ?`, vals);
  });
}

/** Exclui o lançamento (e a outra ponta, se for transferência). Lançamento do Meu Pluggy não sai: voltaria na próxima sincronização. */
export async function excluirLancamento(banco: Banco, id: string): Promise<void> {
  const atual = await buscarLancamento(banco, id);
  if (!atual) return;
  if (atual.externoId) throw new Error("Este lançamento veio do banco e voltaria na próxima sincronização. Dá para mudar a categoria ou a descrição.");
  if (atual.parId) await banco.runAsync("DELETE FROM lancamentos WHERE par_id = ?", [atual.parId]);
  else await banco.runAsync("DELETE FROM lancamentos WHERE id = ?", [id]);
}

// ── Categoria que aprende com as correções ──

const CHAVE_REGRAS = "regras_categoria";

export async function lerRegrasCategoria(banco: Banco): Promise<RegraCategoria[]> {
  const [r] = await banco.getAllAsync<{ valor: string }>("SELECT valor FROM configuracoes WHERE chave = ?", [CHAVE_REGRAS]);
  try { return r ? (JSON.parse(r.valor) as RegraCategoria[]) : []; } catch { return []; }
}

/**
 * Guarda a regra "descrição parecida → categoria" e aplica nos lançamentos parecidos que ainda estão sem categoria.
 * Devolve quantos outros lançamentos ganharam a categoria.
 */
export async function aprenderCategoria(banco: Banco, descricao: string, categoriaId: string): Promise<number> {
  const regra = aprenderCorrecao(descricao, categoriaId);
  if (!regra.padrao) return 0;
  const regras = [regra, ...(await lerRegrasCategoria(banco)).filter((r) => r.padrao !== regra.padrao)];
  const semCategoria = await banco.getAllAsync<{ id: string; descricao: string }>(
    "SELECT id, descricao FROM lancamentos WHERE categoria_id IS NULL AND tipo <> 'transferencia'"
  );
  const alvos = semCategoria.filter((l) => sugerirCategoria(l.descricao, [regra]) === categoriaId);
  await banco.withTransactionAsync(async () => {
    await banco.runAsync("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)", [CHAVE_REGRAS, JSON.stringify(regras)]);
    for (const l of alvos) await banco.runAsync("UPDATE lancamentos SET categoria_id = ?, atualizado_em = ? WHERE id = ?", [categoriaId, agora(), l.id]);
  });
  return alvos.length;
}

export type Movimento = { id: string; contaId: string; valorCentavos: number; descricao: string; categoriaId: string | null; data: string; tipo: TipoLancamento };

/**
 * Para os gastos: lançamentos das contas e compras dos cartões (contaId "cartao:<id>"), de `de` até `ate`.
 * Não serve para saldo de conta: compra no cartão não sai da conta.
 */
export async function listarMovimentosGasto(banco: Banco, de: string, ate: string, soCartao = false): Promise<Movimento[]> {
  const rows = await banco.getAllAsync<Record<string, unknown>>(
    `SELECT * FROM movimentos WHERE data BETWEEN ? AND ?${soCartao ? " AND conta_id LIKE 'cartao:%'" : ""} ORDER BY data DESC`, [de, ate]);
  return rows.map((r) => ({
    id: r.id as string, contaId: r.conta_id as string, valorCentavos: r.valor_centavos as number, descricao: (r.descricao as string) ?? "",
    categoriaId: (r.categoria_id as string | null) ?? null, data: r.data as string, tipo: r.tipo as TipoLancamento,
  }));
}

/** Resumo do mês: total de receitas, despesas e saldo do período */
export async function resumoMes(
  banco: Banco,
  ano: number,
  mes: number
): Promise<{ receitas: number; despesas: number; saldo: number }> {
  const de = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const ate = `${ano}-${String(mes).padStart(2, "0")}-31`;
  const rows = await banco.getAllAsync<{ tipo: string; total: number }>(
    `SELECT tipo, COALESCE(SUM(valor_centavos), 0) AS total
     FROM movimentos WHERE data BETWEEN ? AND ? GROUP BY tipo`,
    [de, ate]
  );
  const rec = rows.find((r) => r.tipo === "receita")?.total ?? 0;
  const desp = rows.find((r) => r.tipo === "despesa")?.total ?? 0;
  return { receitas: rec, despesas: Math.abs(desp), saldo: rec + desp };
}
