import { describe, expect, it } from "vitest";
import { contarNaoVistas, notificacoesRecentes, quandoRelativo, type EntradaNotificacoes } from "../src/index.js";

const agora = new Date(2026, 10, 28, 15, 0, 0); // 28/11/2026 15:00 local
const h = (horasAtras: number) => new Date(agora.getTime() - horasAtras * 3_600_000).toISOString();
const base: EntradaNotificacoes = { agora, lancamentos: [], vencimentos: [], orcamentos: [], depositosMetas: [], ultimaSync: null };

describe("notificações da última semana", () => {
  it("lançamento grande dentro da janela aparece; fora, pequeno ou transferência não", () => {
    const l = (id: string, valorCentavos: number, criadoEm: string, data: string, tipo = "despesa") => ({ id, descricao: "Mercado", valorCentavos, tipo, data, criadoEm });
    const r = notificacoesRecentes({ ...base, lancamentos: [
      l("a", -25_000, h(3), "2026-11-28"), l("b", -25_000, h(200), "2026-11-20"), l("c", -5_000, h(2), "2026-11-28"),
      l("d", -25_000, h(1), "2026-11-28", "transferencia"), l("e", 90_000, h(30), "2026-11-27", "receita"),
      l("f", -25_000, h(1), "2026-09-01"), // importação antiga: criado agora, mas a data é velha
    ] });
    expect(r.map((n) => n.id)).toEqual(["l-a", "l-e"]);
    expect(r[1]!.titulo).toBe("Dinheiro entrou");
  });
  it("vence hoje, amanhã e em 2 dias; depois ou já passado não", () => {
    const v = (data: string) => ({ data, descricao: "Luz", valorCentavos: -15_000 });
    const r = notificacoesRecentes({ ...base, vencimentos: [v("2026-11-28"), v("2026-11-29"), v("2026-11-30"), v("2026-12-01"), v("2026-11-27")] });
    expect(r.map((n) => n.texto.split(":")[0]).sort()).toEqual(["Luz vence amanhã", "Luz vence em 2 dias", "Luz vence hoje"]);
    expect(r).toHaveLength(3);
  });
  it("orçamento estourado e perto do limite", () => {
    const r = notificacoesRecentes({ ...base, orcamentos: [
      { nome: "Lazer", limiteCentavos: 10_000, gastosCentavos: 12_000 }, { nome: "Comida", limiteCentavos: 10_000, gastosCentavos: 9_500 }, { nome: "Casa", limiteCentavos: 10_000, gastosCentavos: 5_000 },
    ] });
    expect(r.map((n) => n.titulo).sort()).toEqual(["Orçamento estourado", "Perto do limite"]);
  });
  it("depósito em meta e sincronização só dentro da janela, do mais novo ao mais antigo", () => {
    const r = notificacoesRecentes({ ...base, ultimaSync: h(5), depositosMetas: [{ id: "1", nome: "Viagem", valorCentavos: 5_000, criadoEm: h(1) }, { id: "2", nome: "Moto", valorCentavos: 5_000, criadoEm: h(200) }] });
    expect(r.map((n) => n.tipo)).toEqual(["meta", "sincronizacao"]);
    expect(notificacoesRecentes({ ...base, ultimaSync: h(170) })).toEqual([]);
  });
  it("não vistas e horário relativo", () => {
    const r = notificacoesRecentes({ ...base, ultimaSync: h(5), depositosMetas: [{ id: "1", nome: "Viagem", valorCentavos: 5_000, criadoEm: h(1) }] });
    expect(contarNaoVistas(r, null)).toBe(2);
    expect(contarNaoVistas(r, h(2))).toBe(1);
    expect(contarNaoVistas(r, h(0))).toBe(0);
    expect(quandoRelativo(h(3), agora)).toBe("há 3 h");
    expect(quandoRelativo(h(30), agora)).toBe("ontem");
    expect(quandoRelativo(h(80), agora)).toBe("há 3 dias");
    expect(quandoRelativo(h(0.01), agora)).toBe("agora");
  });
});
