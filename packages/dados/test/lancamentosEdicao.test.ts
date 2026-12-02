import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { inicializarSchema } from "../src/schema.js";
import { criarConta, saldoConta } from "../src/repositorios/contas.js";
import {
  aprenderCategoria, atualizarLancamento, buscarLancamento, criarLancamento, criarTransferencia, excluirLancamento, lerRegrasCategoria,
} from "../src/repositorios/lancamentos.js";
import { excluirMeta, criarMeta, depositar } from "../src/repositorios/metas.js";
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

async function preparar() {
  const b = bancoReal();
  await inicializarSchema(b);
  await b.runAsync("INSERT OR IGNORE INTO categorias (id, nome, icone, pai_id, tipo) VALUES ('cat_alimentacao', 'Alimentação', NULL, NULL, 'despesa')");
  const a = await criarConta(b, { nome: "Nubank", tipo: "corrente", saldoInicialCentavos: 100000, moeda: "BRL" });
  const c = await criarConta(b, { nome: "Caixa", tipo: "poupanca", saldoInicialCentavos: 0, moeda: "BRL" });
  return { b, a, c };
}

describe("transferência, edição e exclusão", () => {
  it("transferência move o dinheiro sem mudar o total, e editar ou excluir uma ponta leva a outra junto", async () => {
    const { b, a, c } = await preparar();
    await criarTransferencia(b, { de: { contaId: a.id, descricao: "Para Caixa" }, para: { contaId: c.id, descricao: "De Nubank" }, centavos: 30000, data: "2026-12-01", categoriaId: null });
    expect(await saldoConta(b, a.id)).toBe(70000);
    expect(await saldoConta(b, c.id)).toBe(30000);

    const [saida] = await b.getAllAsync<{ id: string }>("SELECT id FROM lancamentos WHERE conta_id = ?", [a.id]);
    await atualizarLancamento(b, saida!.id, { valorCentavos: -45000, data: "2026-12-02" });
    expect(await saldoConta(b, a.id)).toBe(55000);
    expect(await saldoConta(b, c.id)).toBe(45000);
    await expect(atualizarLancamento(b, saida!.id, { tipo: "despesa" })).rejects.toThrow("não pode virar outro tipo");

    await excluirLancamento(b, saida!.id);
    expect(await saldoConta(b, a.id)).toBe(100000);
    expect(await saldoConta(b, c.id)).toBe(0);
  });

  it("lançamento do banco só aceita categoria e descrição, e não pode ser excluído", async () => {
    const { b, a } = await preparar();
    await b.runAsync(
      "INSERT INTO lancamentos (id, conta_id, valor_centavos, descricao, categoria_id, data, tipo, recorrente, criado_em, atualizado_em, externo_id) VALUES ('x1', ?, -2000, 'PADARIA DO ZE', NULL, '2026-12-01', 'despesa', 0, 't', 't', 'pluggy-1')",
      [a.id]
    );
    await atualizarLancamento(b, "x1", { categoriaId: "cat_alimentacao", descricao: "Padaria" });
    expect((await buscarLancamento(b, "x1"))!.categoriaId).toBe("cat_alimentacao");
    await expect(atualizarLancamento(b, "x1", { valorCentavos: -1 })).rejects.toThrow("veio do banco");
    await expect(excluirLancamento(b, "x1")).rejects.toThrow("veio do banco");
  });

  it("aprender a categoria aplica nos parecidos sem categoria e fica guardado", async () => {
    const { b, a } = await preparar();
    const base = { contaId: a.id, categoriaId: null, data: "2026-12-01", tipo: "despesa" as const, recorrente: false };
    await criarLancamento(b, { ...base, valorCentavos: -1500, descricao: "Padaria Pão Quente" });
    await criarLancamento(b, { ...base, valorCentavos: -900, descricao: "PADARIA PAO QUENTE LTDA" });
    await criarLancamento(b, { ...base, valorCentavos: -5000, descricao: "Farmácia" });
    expect(await aprenderCategoria(b, "Padaria Pão Quente", "cat_alimentacao")).toBe(2);
    const semCat = await b.getAllAsync<{ descricao: string }>("SELECT descricao FROM lancamentos WHERE categoria_id IS NULL");
    expect(semCat.map((l) => l.descricao)).toEqual(["Farmácia"]);
    expect((await lerRegrasCategoria(b))[0]).toEqual({ padrao: "padaria pao", categoriaId: "cat_alimentacao" });
  });

  it("excluir meta leva junto o histórico de depósitos", async () => {
    const { b } = await preparar();
    const m = await criarMeta(b, { nome: "Viagem", icone: null, cor: null, bancNome: null, descricao: null, alvoCentavos: 100000, prazo: null });
    await depositar(b, m.id, 5000);
    await excluirMeta(b, m.id);
    expect(await b.getAllAsync("SELECT * FROM metas_movimentos")).toEqual([]);
  });
});
