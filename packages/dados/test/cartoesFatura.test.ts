import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { inicializarSchema } from "../src/schema.js";
import { criarCartao, faturasEmAberto, listarCartoes, pagarFatura, registrarCompraCartao } from "../src/repositorios/cartoes.js";
import { criarConta, listarContas, saldoConta } from "../src/repositorios/contas.js";
import { resumoMes } from "../src/repositorios/lancamentos.js";
import { garantirCategoriasPadrao } from "../src/repositorios/categorias.js";
import { sincronizarPluggy } from "../src/pluggy/sincronizar.js";
import type { Banco } from "../src/vault.js";

type Param = string | number | null;
function bancoReal(): Banco {
  const db = new DatabaseSync(":memory:");
  return {
    execAsync: async (sql: string) => { db.exec(sql); },
    runAsync: async (sql: string, params: Param[] = []) => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    getAllAsync: async (sql: string, params: Param[] = []) => db.prepare(sql).all(...params),
    getFirstAsync: async (sql: string, params: Param[] = []) => db.prepare(sql).get(...params) ?? null,
    withTransactionAsync: async (fn: () => Promise<void>) => { db.exec("BEGIN"); try { await fn(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } },
  } as unknown as Banco;
}

async function novo() {
  const b = bancoReal();
  await inicializarSchema(b);
  await garantirCategoriasPadrao(b);
  return b;
}

describe("cartão manual", () => {
  it("compra parcelada cai uma parcela em cada fatura e conta como gasto no mês da compra", async () => {
    const b = await novo();
    const ct = await criarCartao(b, { nome: "Nubank", limiteCentavos: 500000, diaVencimento: 10, diaFechamento: 3 });
    await registrarCompraCartao(b, { cartaoId: ct.id, descricao: "Geladeira", totalCentavos: 100000, data: "2026-11-20", categoriaId: null, parcelas: 3 });
    const abertas = await faturasEmAberto(b, ct.id);
    expect(abertas.map((f) => [f.mes, f.ano, f.totalCentavos])).toEqual([[12, 2026, 33334], [1, 2027, 33333], [2, 2027, 33333]]);
    expect(abertas[0]!.vencimento).toBe("2026-12-10");
    // Opção A: o gasto inteiro conta no dia da compra.
    expect((await resumoMes(b, 2026, 11)).despesas).toBe(100000);
  });

  it("pagar a fatura tira da conta como transferência, sem contar gasto de novo", async () => {
    const b = await novo();
    const conta = await criarConta(b, { nome: "Caixa", tipo: "corrente", saldoInicialCentavos: 200000, moeda: "BRL" });
    const ct = await criarCartao(b, { nome: "Inter", limiteCentavos: 300000, diaVencimento: 15, diaFechamento: 8 });
    await registrarCompraCartao(b, { cartaoId: ct.id, descricao: "Mercado", totalCentavos: 25000, data: "2026-11-02", categoriaId: null, parcelas: 1 });
    const [f] = await faturasEmAberto(b, ct.id);
    expect(await pagarFatura(b, f!.faturaId, conta.id, "2026-11-15")).toBe(25000);
    expect(await saldoConta(b, conta.id)).toBe(175000);
    expect((await resumoMes(b, 2026, 11)).despesas).toBe(25000);
    expect(await faturasEmAberto(b, ct.id)).toEqual([]);
    await expect(pagarFatura(b, f!.faturaId, conta.id, "2026-11-15")).rejects.toThrow("já está paga");
  });
});

describe("cartão do Meu Pluggy", () => {
  const BANCO = { id: "pb", type: "BANK", name: "Conta", balance: 1000, currencyCode: "BRL", itemId: "i" };
  const CARTAO = { id: "pc", type: "CREDIT", name: "Ultravioleta", balance: 300, currencyCode: "BRL", itemId: "i",
    creditData: { creditLimit: 5000, balanceCloseDate: "2026-11-05T00:00:00Z", balanceDueDate: "2026-11-12T00:00:00Z" } };
  const TX: Record<string, object[]> = {
    pb: [{ id: "b1", date: "2026-11-12T00:00:00Z", description: "PAGAMENTO FATURA", amount: -450, type: "DEBIT", status: "POSTED", accountId: "pb" }],
    pc: [
      { id: "c1", date: "2026-11-10T00:00:00Z", description: "IFOOD", amount: 80, type: "DEBIT", status: "POSTED", accountId: "pc" },
      { id: "c2", date: "2026-11-11T00:00:00Z", description: "Loja", amount: 300, type: "DEBIT", status: "POSTED", accountId: "pc", creditCardMetadata: { installmentNumber: 1, totalInstallments: 3 } },
      { id: "c3", date: "2026-11-12T00:00:00Z", description: "Pagamento recebido", amount: 450, type: "CREDIT", status: "POSTED", accountId: "pc" },
    ],
  };
  const api = (async (url: string) => {
    const corpo = url.endsWith("/auth") ? { apiKey: "k" }
      : url.includes("/accounts") ? { results: [BANCO, CARTAO], totalPages: 1 }
      : url.includes("/investments") ? { results: [], totalPages: 1 }
      : url.includes("/v2/transactions") ? { results: TX[new URL(url).searchParams.get("accountId")!] ?? [], next: null }
      : {};
    return new Response(JSON.stringify(corpo), { status: 200 });
  }) as unknown as typeof fetch;

  it("o cartão vira cartão, compras viram gasto e o pagamento da fatura vira transferência", async () => {
    const b = await novo();
    await sincronizarPluggy(b, { clientId: "a", clientSecret: "b", itemIds: ["i"] }, { fetch: api, agora: new Date("2026-11-18T10:00:00Z") });

    const cartoes = await listarCartoes(b);
    expect(cartoes.map((c) => [c.nome, c.limiteCentavos, c.diaFechamento, c.diaVencimento])).toEqual([["Ultravioleta", 500000, 5, 12]]);
    expect((await listarContas(b)).map((c) => c.nome)).toEqual(["Conta"]);
    const compras = await b.getAllAsync<{ descricao: string; valor_centavos: number; parcela_atual: number | null }>(
      "SELECT descricao, valor_centavos, parcela_atual FROM lancamentos_cartao ORDER BY descricao");
    expect(compras).toEqual([{ descricao: "IFOOD", valor_centavos: 8000, parcela_atual: null }, { descricao: "Loja", valor_centavos: 30000, parcela_atual: 1 }]);
    const [pg] = await b.getAllAsync<{ tipo: string }>("SELECT tipo FROM lancamentos WHERE externo_id = 'b1'");
    expect(pg!.tipo).toBe("transferencia");
    expect((await resumoMes(b, 2026, 11)).despesas).toBe(38000);
  });

  it("a conta 'Cartão X' das versões antigas é arquivada e as compras vão para o cartão, sem duplicar", async () => {
    const b = await novo();
    await b.runAsync("INSERT INTO contas (id, nome, tipo, saldo_inicial_centavos, moeda, ativo, criado_em, externo_id) VALUES ('velha', 'Cartão Ultravioleta', 'outro', 0, 'BRL', 1, 't', 'pc')");
    await b.runAsync("INSERT INTO lancamentos (id, conta_id, valor_centavos, descricao, categoria_id, data, tipo, recorrente, criado_em, atualizado_em, externo_id) VALUES ('l1', 'velha', -8000, 'IFOOD', NULL, '2026-11-10', 'despesa', 0, 't', 't', 'c1')");
    await sincronizarPluggy(b, { clientId: "a", clientSecret: "b", itemIds: ["i"] }, { fetch: api, agora: new Date("2026-11-18T10:00:00Z") });
    expect(await b.getAllAsync("SELECT id FROM lancamentos WHERE conta_id = 'velha'")).toEqual([]);
    const [velha] = await b.getAllAsync<{ ativo: number }>("SELECT ativo FROM contas WHERE id = 'velha'");
    expect(velha!.ativo).toBe(0);
    const [{ n }] = await b.getAllAsync<{ n: number }>("SELECT COUNT(*) AS n FROM lancamentos_cartao WHERE externo_id = 'c1'") as [{ n: number }];
    expect(n).toBe(1);
  });
});
