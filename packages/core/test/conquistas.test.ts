import { describe, expect, it } from "vitest";
import { calcularConquistas, maiorSequenciaDias, resumirDividas, valorDividaEm, aplicarPagamento, type Divida, type FatosConquistas } from "../src/index.js";

const VAZIO: FatosConquistas = { contas: 0, lancamentos: 0, diasSeguidosMax: 0, mesesNoAzul: 0, depositosSeguidosMax: 0, guardadoCentavos: 0, dividasQuitadas: 0, metasConcluidas: 0, orcamentos: 0, categoriasUsadas: 0, sincronizouBanco: false };

describe("conquistas", () => {
  it("maior sequência de dias seguidos, com repetição e fora de ordem", () => {
    expect(maiorSequenciaDias(["2026-11-03", "2026-11-01", "2026-11-02", "2026-11-02", "2026-11-05"])).toBe(3);
    expect(maiorSequenciaDias(["2026-02-28", "2026-03-01"])).toBe(2);
    expect(maiorSequenciaDias([])).toBe(0);
  });
  it("sem dados, nada conquistado e progresso zero", () => {
    expect(calcularConquistas(VAZIO).every((q) => !q.feita && q.progresso === 0)).toBe(true);
  });
  it("cada conquista acende no seu limite", () => {
    const q = Object.fromEntries(calcularConquistas({ ...VAZIO, contas: 1, depositosSeguidosMax: 3, mesesNoAzul: 1, guardadoCentavos: 50_000, dividasQuitadas: 1, diasSeguidosMax: 6 }).map((x) => [x.id, x]));
    expect([q.primeiro_passo!.feita, q.guardiao!.feita, q.mes_azul!.feita, q.reserva!.feita, q.livre_dividas!.feita]).toEqual([true, true, true, true, true]);
    expect(q.semana!.feita).toBe(false);
    expect(q.semana!.progresso).toBe(6);
  });
  it("são 20 conquistas, com ids únicos", () => {
    const l = calcularConquistas(VAZIO);
    expect(l).toHaveLength(20);
    expect(new Set(l.map((q) => q.id)).size).toBe(20);
  });
  it("as novas acendem no limite e não antes", () => {
    const f = { ...VAZIO, lancamentos: 100, diasSeguidosMax: 30, mesesNoAzul: 3, depositosSeguidosMax: 10, guardadoCentavos: 500_000, metasConcluidas: 3, dividasQuitadas: 3, orcamentos: 1, categoriasUsadas: 5, sincronizouBanco: true };
    expect(calcularConquistas(f).every((q) => q.feita)).toBe(true);
    const q = Object.fromEntries(calcularConquistas({ ...f, lancamentos: 99, diasSeguidosMax: 14, guardadoCentavos: 499_999, categoriasUsadas: 4, sincronizouBanco: false }).map((x) => [x.id, x]));
    expect([q.caderno_cheio!.feita, q.quinzena!.feita, q.cinco_mil!.feita, q.detalhista!.feita, q.conectado!.feita]).toEqual([false, false, false, false, false]);
    expect([q.anotador!.feita, q.semana!.feita, q.mil_guardado!.feita, q.planejador!.feita]).toEqual([true, true, true, true]);
  });
});

describe("dívida paga", () => {
  const d: Divida = { tipo: "contas", credor: "Enel", valorCentavos: 10_000, vencimento: null, negativada: "nao" };
  it("pagamento parcial abate o total de hoje, com juros", () => {
    const hoje = new Date(2026, 10, 28);
    const cartao: Divida = { tipo: "cartao", credor: "Nubank", valorCentavos: 100_000, vencimento: "2026-09-28", negativada: "sim" };
    const antes = valorDividaEm(cartao, 0, hoje); // 131.876
    const depois = aplicarPagamento(cartao, 50_000, hoje);
    expect(valorDividaEm(depois, 0, hoje)).toBe(antes - 50_000);
    expect(depois.pagoCentavos).toBe(50_000);
    expect(depois.quitadaEm).toBeUndefined();
  });
  it("pagar o total (ou mais) quita", () => {
    const hoje = new Date(2026, 10, 28);
    const r = aplicarPagamento({ ...d, valorCentavos: 10_000 }, 999_999, hoje);
    expect(r.quitadaEm).toBe("2026-11-28");
    expect(r.pagoCentavos).toBe(10_000);
  });
  it("quitada vale zero e sai do resumo da Solis AI", () => {
    expect(valorDividaEm({ ...d, quitadaEm: "2026-11-28" }, 90)).toBe(0);
    expect(resumirDividas([{ ...d, quitadaEm: "2026-11-28" }])).toEqual([]);
  });
});
