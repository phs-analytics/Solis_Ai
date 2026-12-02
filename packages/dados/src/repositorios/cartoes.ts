import { dividirParcelas, faturaDaCompra, somarMeses, vencimentoDaFatura } from "@solis/core";
import type { Banco } from "../vault.js";

export type Cartao = {
  id: string;
  nome: string;
  limiteCentavos: number;
  diaVencimento: number;
  diaFechamento: number;
  ativo: boolean;
  criadoEm: string;
  externoId?: string | null;
};

export type Fatura = {
  id: string;
  cartaoId: string;
  mes: number;
  ano: number;
  pago: boolean;
  pagoEm: string | null;
};

export type LancamentoCartao = {
  id: string;
  faturaId: string;
  descricao: string;
  valorCentavos: number;
  data: string;
  categoriaId: string | null;
  parcelaAtual: number | null;
  parcelasTotal: number | null;
};

function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function agora(): string { return new Date().toISOString(); }

function mapCartao(r: Record<string, unknown>): Cartao {
  return { id: r.id as string, nome: r.nome as string, limiteCentavos: r.limite_centavos as number, diaVencimento: r.dia_vencimento as number, diaFechamento: r.dia_fechamento as number, ativo: (r.ativo as number) === 1, criadoEm: r.criado_em as string, externoId: (r.externo_id as string | null) ?? null };
}

function mapFatura(r: Record<string, unknown>): Fatura {
  return { id: r.id as string, cartaoId: r.cartao_id as string, mes: r.mes as number, ano: r.ano as number, pago: (r.pago as number) === 1, pagoEm: r.pago_em as string | null };
}

function mapLanc(r: Record<string, unknown>): LancamentoCartao {
  return { id: r.id as string, faturaId: r.fatura_id as string, descricao: r.descricao as string, valorCentavos: r.valor_centavos as number, data: r.data as string, categoriaId: r.categoria_id as string | null, parcelaAtual: r.parcela_atual as number | null, parcelasTotal: r.parcelas_total as number | null };
}

export async function listarCartoes(banco: Banco): Promise<Cartao[]> {
  const rows = await banco.getAllAsync<Record<string, unknown>>("SELECT * FROM cartoes WHERE ativo = 1 ORDER BY nome");
  return rows.map(mapCartao);
}

export async function criarCartao(banco: Banco, dados: Omit<Cartao, "id" | "ativo" | "criadoEm">): Promise<Cartao> {
  const cartao: Cartao = { id: uuid(), ...dados, ativo: true, criadoEm: agora() };
  await banco.runAsync("INSERT INTO cartoes (id, nome, limite_centavos, dia_vencimento, dia_fechamento, ativo, criado_em) VALUES (?, ?, ?, ?, ?, 1, ?)",
    [cartao.id, cartao.nome, cartao.limiteCentavos, cartao.diaVencimento, cartao.diaFechamento, cartao.criadoEm]);
  return cartao;
}

export async function obterOuCriarFatura(banco: Banco, cartaoId: string, mes: number, ano: number): Promise<Fatura> {
  const rows = await banco.getAllAsync<Record<string, unknown>>("SELECT * FROM faturas WHERE cartao_id = ? AND mes = ? AND ano = ?", [cartaoId, mes, ano]);
  if (rows[0]) return mapFatura(rows[0]);
  const fatura: Fatura = { id: uuid(), cartaoId, mes, ano, pago: false, pagoEm: null };
  await banco.runAsync("INSERT INTO faturas (id, cartao_id, mes, ano, pago, pago_em) VALUES (?, ?, ?, ?, 0, NULL)", [fatura.id, fatura.cartaoId, fatura.mes, fatura.ano]);
  return fatura;
}

export async function adicionarLancamentoCartao(banco: Banco, dados: Omit<LancamentoCartao, "id">): Promise<LancamentoCartao> {
  const l: LancamentoCartao = { id: uuid(), ...dados };
  await banco.runAsync("INSERT INTO lancamentos_cartao (id, fatura_id, descricao, valor_centavos, data, categoria_id, parcela_atual, parcelas_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [l.id, l.faturaId, l.descricao, l.valorCentavos, l.data, l.categoriaId, l.parcelaAtual, l.parcelasTotal]);
  return l;
}

export async function listarLancamentosCartao(banco: Banco, faturaId: string): Promise<LancamentoCartao[]> {
  const rows = await banco.getAllAsync<Record<string, unknown>>("SELECT * FROM lancamentos_cartao WHERE fatura_id = ? ORDER BY data DESC", [faturaId]);
  return rows.map(mapLanc);
}

export async function totalFatura(banco: Banco, faturaId: string): Promise<number> {
  const rows = await banco.getAllAsync<{ total: number }>("SELECT COALESCE(SUM(valor_centavos), 0) AS total FROM lancamentos_cartao WHERE fatura_id = ?", [faturaId]);
  return rows[0]?.total ?? 0;
}

export type CompraCartao = {
  id: string; cartaoId: string; descricao: string; valorCentavos: number; data: string;
  categoriaId: string | null; categoriaNome: string | null; parcela: string | null;
};

/** Compras de todos os cartões a partir de `desde` (AAAA-MM-DD), mais recentes primeiro. Valor sempre positivo. */
export async function listarComprasCartoes(banco: Banco, desde: string): Promise<CompraCartao[]> {
  const rows = await banco.getAllAsync<Record<string, unknown>>(
    `SELECT l.id, f.cartao_id, l.descricao, l.valor_centavos, l.data, l.categoria_id, c.nome AS categoria_nome, l.parcela_atual, l.parcelas_total
     FROM lancamentos_cartao l JOIN faturas f ON f.id = l.fatura_id LEFT JOIN categorias c ON c.id = l.categoria_id
     WHERE l.data >= ? ORDER BY l.data DESC, l.id`, [desde]);
  return rows.map((r) => ({
    id: r.id as string, cartaoId: r.cartao_id as string, descricao: (r.descricao as string) || "Compra",
    valorCentavos: Math.abs(r.valor_centavos as number), data: r.data as string,
    categoriaId: (r.categoria_id as string | null) ?? null, categoriaNome: (r.categoria_nome as string | null) ?? null,
    parcela: r.parcelas_total && (r.parcelas_total as number) > 1 ? `${r.parcela_atual as number}/${r.parcelas_total as number}` : null,
  }));
}

export async function marcarFaturaPaga(banco: Banco, faturaId: string): Promise<void> {
  await banco.runAsync("UPDATE faturas SET pago = 1, pago_em = ? WHERE id = ?", [agora(), faturaId]);
}

/**
 * Compra no cartão: cai na fatura pelo dia de fechamento e, parcelada, uma parcela em cada fatura seguinte.
 * Todas as parcelas guardam a data da compra (o gasto conta no dia da compra).
 */
export async function registrarCompraCartao(
  banco: Banco,
  dados: { cartaoId: string; descricao: string; totalCentavos: number; data: string; categoriaId: string | null; parcelas: number }
): Promise<void> {
  const [ct] = await banco.getAllAsync<{ dia_fechamento: number }>("SELECT dia_fechamento FROM cartoes WHERE id = ?", [dados.cartaoId]);
  if (!ct) throw new Error("Cartão não encontrado.");
  if (dados.totalCentavos <= 0) throw new Error("Digite um valor maior que zero.");
  const valores = dividirParcelas(Math.abs(dados.totalCentavos), dados.parcelas);
  const primeira = faturaDaCompra(dados.data, ct.dia_fechamento);
  await banco.withTransactionAsync(async () => {
    for (let i = 0; i < valores.length; i++) {
      const { mes, ano } = somarMeses(primeira, i);
      const f = await obterOuCriarFatura(banco, dados.cartaoId, mes, ano);
      await adicionarLancamentoCartao(banco, {
        faturaId: f.id, descricao: dados.descricao, valorCentavos: valores[i]!, data: dados.data, categoriaId: dados.categoriaId,
        parcelaAtual: valores.length > 1 ? i + 1 : null, parcelasTotal: valores.length > 1 ? valores.length : null,
      });
    }
  });
}

export type FaturaAberta = { faturaId: string; mes: number; ano: number; totalCentavos: number; vencimento: string };

/** Faturas com valor a pagar, da mais antiga para a mais nova. */
export async function faturasEmAberto(banco: Banco, cartaoId: string): Promise<FaturaAberta[]> {
  const [ct] = await banco.getAllAsync<{ dia_fechamento: number; dia_vencimento: number }>("SELECT dia_fechamento, dia_vencimento FROM cartoes WHERE id = ?", [cartaoId]);
  if (!ct) return [];
  const rows = await banco.getAllAsync<{ id: string; mes: number; ano: number; total: number }>(
    `SELECT f.id, f.mes, f.ano, COALESCE(SUM(l.valor_centavos), 0) AS total
     FROM faturas f LEFT JOIN lancamentos_cartao l ON l.fatura_id = f.id
     WHERE f.cartao_id = ? AND f.pago = 0 GROUP BY f.id HAVING total > 0 ORDER BY f.ano, f.mes`, [cartaoId]);
  return rows.map((r) => ({ faturaId: r.id, mes: r.mes, ano: r.ano, totalCentavos: r.total, vencimento: vencimentoDaFatura(r, ct.dia_fechamento, ct.dia_vencimento) }));
}

/**
 * Paga a fatura com o dinheiro de uma conta: sai da conta como transferência (o gasto já contou em cada compra)
 * e a fatura fica marcada como paga.
 */
export async function pagarFatura(banco: Banco, faturaId: string, contaId: string, data: string): Promise<number> {
  const [f] = await banco.getAllAsync<{ mes: number; ano: number; pago: number; nome: string }>(
    "SELECT f.mes, f.ano, f.pago, c.nome FROM faturas f JOIN cartoes c ON c.id = f.cartao_id WHERE f.id = ?", [faturaId]);
  if (!f) throw new Error("Fatura não encontrada.");
  if (f.pago) throw new Error("Esta fatura já está paga.");
  const total = await totalFatura(banco, faturaId);
  if (total <= 0) throw new Error("Esta fatura não tem valor a pagar.");
  const ts = agora();
  await banco.withTransactionAsync(async () => {
    await banco.runAsync(
      `INSERT INTO lancamentos (id, conta_id, valor_centavos, descricao, categoria_id, data, tipo, recorrente, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, 'cat_transferencia', ?, 'transferencia', 0, ?, ?)`,
      [uuid(), contaId, -total, `Fatura ${f.nome} ${String(f.mes).padStart(2, "0")}/${f.ano}`, data, ts, ts]);
    await banco.runAsync("UPDATE faturas SET pago = 1, pago_em = ? WHERE id = ?", [ts, faturaId]);
  });
  return total;
}
