import { describe, expect, it } from "vitest";
import { dividirParcelas, ehPagamentoFatura, faturaDaCompra, somarMeses, vencimentoDaFatura } from "../src/cartoes.js";

describe("cartões", () => {
  it("compra antes do fechamento fica na fatura do mês; no dia ou depois, vai para a seguinte", () => {
    expect(faturaDaCompra("2026-11-02", 3)).toEqual({ mes: 11, ano: 2026 });
    expect(faturaDaCompra("2026-11-03", 3)).toEqual({ mes: 12, ano: 2026 });
    expect(faturaDaCompra("2026-12-20", 3)).toEqual({ mes: 1, ano: 2027 });
  });

  it("fechamento 31 em fevereiro vale como o último dia do mês", () => {
    expect(faturaDaCompra("2027-02-27", 31)).toEqual({ mes: 2, ano: 2027 });
    expect(faturaDaCompra("2027-02-28", 31)).toEqual({ mes: 3, ano: 2027 });
  });

  it("soma meses atravessando o ano", () => {
    expect(somarMeses({ mes: 11, ano: 2026 }, 3)).toEqual({ mes: 2, ano: 2027 });
    expect(somarMeses({ mes: 1, ano: 2027 }, -1)).toEqual({ mes: 12, ano: 2026 });
  });

  it("divide parcelas sem perder centavo", () => {
    expect(dividirParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(dividirParcelas(10000, 3).reduce((a, b) => a + b, 0)).toBe(10000);
    expect(dividirParcelas(500, 1)).toEqual([500]);
    expect(dividirParcelas(500, 0)).toEqual([500]);
  });

  it("vencimento antes do fechamento cai no mês seguinte", () => {
    expect(vencimentoDaFatura({ mes: 11, ano: 2026 }, 3, 10)).toBe("2026-11-10");
    expect(vencimentoDaFatura({ mes: 12, ano: 2026 }, 25, 5)).toBe("2027-01-05");
  });

  it("reconhece pagamento de fatura pela descrição, sem pegar compra comum", () => {
    for (const d of ["PAGAMENTO FATURA", "Pag Fatura Nubank", "PAGTO DE FATURA", "Fatura do cartão", "Pagamento recebido", "PAG. FATURA CARTAO"]) {
      expect(ehPagamentoFatura(d), d).toBe(true);
    }
    for (const d of ["Mercado Fatura Express", "Padaria", "Pagamento boleto luz", "IFOOD"]) {
      expect(ehPagamentoFatura(d), d).toBe(false);
    }
  });
});
