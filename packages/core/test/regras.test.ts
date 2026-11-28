import { describe, it, expect } from "vitest";
import {
  responder, detectarIntencao, PERGUNTAS_PRONTAS, fatosParaModelo, dinheiroLivreMes, mesesAtePrazo, AVISO_INVESTIMENTO,
  type ContextoFinanceiro, type Intencao,
} from "../src/ia/regras.js";

const CTX: ContextoFinanceiro = {
  mes: 11, ano: 2026, hoje: "2026-11-21", // sábado; faltam 10 dias no mês
  totalReceitas: 300000, totalDespesas: 200000, saldoMes: 100000,
  topCategorias: [{ categoriaId: "c1", nome: "Alimentação", totalCentavos: 80000 }, { categoriaId: "c2", nome: "Transporte", totalCentavos: 30000 }],
  orcamentos: [{ categoriaId: "c1", nome: "Alimentação", limiteCentavos: 70000, gastosCentavos: 80000, restanteCentavos: -10000 }],
  metas: [{ nome: "Viagem", alvoCentavos: 500000, atualCentavos: 200000, pct: 0.4, prazo: "2027-04" }],
  recorrentesProximos: [{ data: "2026-11-25", descricao: "Internet", valorCentavos: -10000 }, { data: "2026-12-05", descricao: "Aluguel", valorCentavos: -120000 }],
  gastoHojeCentavos: 5000, gastoSemanaCentavos: 40000, gastoSemanaAnteriorCentavos: 50000,
  contas: [{ nome: "Nubank", saldoCentavos: 150000 }, { nome: "Itaú", saldoCentavos: 50000 }],
  cartoes: [{ nome: "Nubank", faturaCentavos: 40000 }],
  investimentos: [{ nome: "CDB Banco X", valorCentavos: 110000, aplicadoCentavos: 100000 }],
};
const VAZIO: ContextoFinanceiro = { mes: 11, ano: 2026, hoje: "2026-11-21", totalReceitas: 0, totalDespesas: 0, saldoMes: 0, topCategorias: [], orcamentos: [], metas: [], recorrentesProximos: [] };

const ESPERADO: Record<string, Intencao> = {
  "Quanto posso gastar hoje?": "posso_gastar_hoje",
  "Quanto posso gastar essa semana?": "posso_gastar_semana",
  "Quanto posso gastar esse mês?": "posso_gastar_mes",
  "Quanto já gastei este mês?": "quanto_gastei",
  "Como está minha rotina de gastos?": "rotina",
  "Onde estou gastando mais?": "onde_gasto",
  "Como está meu orçamento?": "orcamento",
  "Resumo da minha semana": "resumo_semana",
  "Qual meu saldo total nas contas?": "saldo_contas",
  "Quanto está a fatura do meu cartão?": "fatura",
  "Quais contas fixas ainda vão vencer?": "recorrentes",
  "Quanto falta para alcançar minhas metas?": "metas",
  "Quanto preciso guardar por mês para bater minha meta?": "guardar_meta",
  "Como estão meus investimentos hoje?": "investimentos",
  "Como saio das minhas dívidas?": "dividas_plano",
  "Quanto minhas dívidas vão crescer?": "dividas_crescer",
  "Posso entrar no Desenrola?": "desenrola",
  "Paguei e meu nome continua sujo": "nome_sujo",
  "Quais são meus direitos com dívidas?": "direitos",
  "Novidades sobre renegociação": "noticias_dividas",
};

describe("perguntas prontas", () => {
  it("cada pergunta pronta cai na intenção certa", () => {
    for (const p of PERGUNTAS_PRONTAS) expect(detectarIntencao(p.texto), p.texto).toBe(ESPERADO[p.texto]);
  });
  it("cada pergunta pronta tem resposta, com e sem dados", () => {
    for (const p of PERGUNTAS_PRONTAS) {
      for (const ctx of [CTX, VAZIO]) {
        const r = responder(p.texto, ctx);
        expect(r.texto.length, p.texto).toBeGreaterThan(10);
        expect(r.texto).not.toContain("NaN");
        expect(r.texto).not.toContain("undefined");
      }
    }
  });
});

describe("cartões das respostas", () => {
  it("perguntas prontas com dados vêm em cartão com valores do contexto", () => {
    for (const p of PERGUNTAS_PRONTAS) {
      const c = responder(p.texto, CTX).cartao;
      expect(c, p.texto).toBeDefined();
      expect(c!.cabecalho.length).toBeGreaterThan(2);
    }
    const c = responder("Onde estou gastando mais?", CTX).cartao!;
    expect(c.itens?.[0]).toMatchObject({ rotulo: "Alimentação", valorCentavos: 80000, pct: 73 });
  });
});

describe("cálculos", () => {
  it("dinheiro livre desconta fixas do mês e faturas", () => {
    // 2000 nas contas − 100 internet (o aluguel é de dezembro) − 400 fatura
    expect(dinheiroLivreMes(CTX).livre).toBe(150000);
  });
  it("posso gastar hoje divide pelos dias que faltam", () => {
    // (1500 + 50 gasto hoje) / 10 dias = 155; menos 50 = 105
    expect(responder("Quanto posso gastar hoje?", CTX).texto.replace(/\s/g, " ")).toContain("R$ 105,00");
  });
  it("meses até o prazo contam o mês atual", () => {
    expect(mesesAtePrazo("2027-04", new Date("2026-11-21T12:00:00"))).toBe(6);
    expect(mesesAtePrazo("2026-10", new Date("2026-11-21T12:00:00"))).toBe(1);
  });
  it("quanto guardar por mês até a meta", () => {
    // faltam 3000 em 6 meses = 500
    expect(responder("Quanto preciso guardar por mês para bater minha meta?", CTX).texto.replace(/\s/g, " ")).toContain("R$ 500,00");
  });
  it("alerta quando não sobra dinheiro livre", () => {
    const r = responder("quanto posso gastar esse mês?", { ...CTX, contas: [{ nome: "Nubank", saldoCentavos: 10000 }] });
    expect(r.tipo).toBe("alerta");
  });
});

describe("honestidade", () => {
  it("sem metas, diz que não há registro e onde criar", () => {
    const r = responder("Quanto falta para alcançar minhas metas?", VAZIO);
    expect(r.texto).toContain("Ainda não há metas");
    expect(r.texto).toContain("Metas");
  });
  it("investimentos sempre levam o aviso", () => {
    expect(responder("Como estão meus investimentos hoje?", CTX).aviso).toBe(AVISO_INVESTIMENTO);
    expect(responder("Como estão meus investimentos hoje?", VAZIO).aviso).toBe(AVISO_INVESTIMENTO);
  });
  it("fatos para o modelo marcam o que não existe", () => {
    const f = fatosParaModelo(VAZIO);
    expect(f).toContain("Metas: nenhuma registrada");
    expect(f).toContain("Investimentos: nenhum registrado");
    expect(fatosParaModelo(CTX)).toContain("Viagem");
  });
});
