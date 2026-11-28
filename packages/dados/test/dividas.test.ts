import { describe, it, expect } from "vitest";
import type { Divida, Perfil } from "@solis/core";
import { listarDividas, salvarDivida, apagarDivida, substituirDividas, salvarNoticias, lerNoticias, lerTaxasJuros } from "../src/repositorios/dividas.js";
import { lerPerfil } from "../src/repositorios/perfil.js";
import type { Banco } from "../src/vault.js";

// Banco falso: só o que o repositório de dívidas e as configurações usam.
function criarBanco(): Banco {
  const dividas = new Map<string, Record<string, unknown>>();
  const conf = new Map<string, string>();
  return {
    runAsync: async (sql: string, p: unknown[] = []) => {
      if (sql.includes("INTO dividas")) {
        const [id, tipo, credor, valor_centavos, vencimento, negativada, taxa_manual, criado_em, atualizado_em] = p;
        dividas.set(id as string, { id, tipo, credor, valor_centavos, vencimento, negativada, taxa_manual, criado_em: dividas.get(id as string)?.criado_em ?? criado_em, atualizado_em });
      } else if (sql.startsWith("DELETE FROM dividas WHERE")) dividas.delete(p[0] as string);
      else if (sql.startsWith("DELETE FROM dividas")) dividas.clear();
      else if (sql.includes("INTO configuracoes")) conf.set(p[0] as string, p[1] as string);
    },
    getAllAsync: async () => [...dividas.values()],
    getFirstAsync: async (_s: string, p: unknown[] = []) => (conf.has(p[0] as string) ? { valor: conf.get(p[0] as string) } : null),
    withTransactionAsync: async (f: () => Promise<void>) => f(),
  } as unknown as Banco;
}

const d: Divida = { tipo: "cartao", credor: "Nubank", valorCentavos: 50000, vencimento: "2026-01-10", negativada: "nao_sei" };

describe("dívidas", () => {
  it("salva, atualiza, apaga e substitui", async () => {
    const b = criarBanco();
    const id = await salvarDivida(b, d);
    await salvarDivida(b, { ...d, id, valorCentavos: 70000, taxaManual: 12 });
    expect(await listarDividas(b)).toEqual([{ ...d, id, valorCentavos: 70000, taxaManual: 12 }]);
    await apagarDivida(b, id);
    expect(await listarDividas(b)).toEqual([]);
    await salvarDivida(b, d);
    await substituirDividas(b, [d, d]);
    expect(await listarDividas(b)).toHaveLength(2);
  });

  it("cache de notícias e juros", async () => {
    const b = criarBanco();
    expect(await lerNoticias(b)).toBeNull();
    expect(await lerTaxasJuros(b)).toBeNull();
    await salvarNoticias(b, [{ titulo: "t", link: "l", data: "2026-11-01" }]);
    const r = await lerNoticias(b);
    expect(r?.noticias).toHaveLength(1);
    expect(r?.atualizadoEm).toMatch(/^\d{4}-/);
  });

  it("migra perfil antigo (trabalho em texto, campos novos ausentes)", async () => {
    const b = criarBanco();
    await b.runAsync("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)", ["perfil_v1", JSON.stringify({ apelido: "Ana", pronomes: "ela", trabalho: "CLT" })]);
    const p = (await lerPerfil(b)) as Perfil;
    expect(p.apelido).toBe("Ana");
    expect(p.pronomes).toEqual(["ela"]);
    expect(p.trabalho).toEqual(["CLT"]);
    expect(Array.isArray(p.beneficios)).toBe(true);
  });
});
