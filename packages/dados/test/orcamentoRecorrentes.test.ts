import { describe, expect, it, vi, afterEach } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { inicializarSchema } from "../src/schema.js";
import { garantirCategoriasPadrao } from "../src/repositorios/categorias.js";
import { criarConta } from "../src/repositorios/contas.js";
import { criarLancamento } from "../src/repositorios/lancamentos.js";
import { criarCartao, registrarCompraCartao } from "../src/repositorios/cartoes.js";
import { definirOrcamento, removerOrcamento, resumoOrcamentos } from "../src/repositorios/orcamento.js";
import { atualizarRecorrente, criarRecorrente, listarRecorrentes, previsaoProximos30, removerRecorrente } from "../src/repositorios/recorrentes.js";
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
  const conta = await criarConta(b, { nome: "Caixa", tipo: "corrente", saldoInicialCentavos: 0, moeda: "BRL" });
  return { b, conta };
}

afterEach(() => { vi.useRealTimers(); });

describe("orçamento", () => {
  it("repete o mês anterior, soma conta e cartão, e tirar o limite vale só para o mês", async () => {
    const { b, conta } = await novo();
    await definirOrcamento(b, { categoriaId: "cat_alimentacao", limiteCentavos: 50000, mes: 11, ano: 2026 });
    await criarLancamento(b, { contaId: conta.id, valorCentavos: -12000, descricao: "Mercado", categoriaId: "cat_alimentacao", data: "2026-12-03", tipo: "despesa", recorrente: false });
    const ct = await criarCartao(b, { nome: "Nubank", limiteCentavos: 0, diaVencimento: 10, diaFechamento: 3 });
    await registrarCompraCartao(b, { cartaoId: ct.id, descricao: "iFood", totalCentavos: 8000, data: "2026-12-05", categoriaId: "cat_alimentacao", parcelas: 1 });

    const [dez] = await resumoOrcamentos(b, 12, 2026);
    expect(dez).toMatchObject({ categoriaId: "cat_alimentacao", limiteCentavos: 50000, gastosCentavos: 20000, restanteCentavos: 30000 });

    await removerOrcamento(b, "cat_alimentacao", 12, 2026);
    expect(await resumoOrcamentos(b, 12, 2026)).toEqual([]);
    expect(await resumoOrcamentos(b, 1, 2027)).toEqual([]);
    expect(await resumoOrcamentos(b, 11, 2026)).toHaveLength(1);
  });
});

describe("recorrentes", () => {
  it("prevê pela data local, dia 31 cai no último dia do mês, e editar ou remover muda a previsão", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 1, 20, 23, 30)); // 20/02/2027 às 23h30, horário local
    const { b, conta } = await novo();
    const r = await criarRecorrente(b, { descricao: "Aluguel", valorCentavos: 90000, tipo: "despesa", categoriaId: null, contaId: conta.id, diaMes: 31 });
    expect((await previsaoProximos30(b))[0]).toEqual({ data: "2027-02-28", descricao: "Aluguel", valorCentavos: -90000 });

    await atualizarRecorrente(b, r.id, { descricao: "Aluguel", valorCentavos: 95000, tipo: "despesa", categoriaId: null, contaId: conta.id, diaMes: 5 });
    expect((await previsaoProximos30(b))[0]).toEqual({ data: "2027-03-05", descricao: "Aluguel", valorCentavos: -95000 });

    await removerRecorrente(b, r.id);
    expect(await listarRecorrentes(b)).toEqual([]);
    expect(await previsaoProximos30(b)).toEqual([]);
  });
});
