import { describe, expect, it } from "vitest";
import {
  alternarOpcao, OPCAO_EXCLUSIVA, valorDividaEm, taxaDaDivida, elegivelDesenrola3, ordemDePagamento, resumirDividas,
  montarTaxas, buscarTaxasJuros, filtrarNoticias, buscarNoticiasDividas, detectarIntencao, responder, PERGUNTAS_PRONTAS,
  type Divida, type ContextoFinanceiro,
} from "../src/index.js";

const hoje = new Date(2026, 10, 28); // 28/11/2026
const cartao: Divida = { tipo: "cartao", credor: "Nubank", valorCentavos: 100_000, vencimento: "2026-09-28", negativada: "sim" };

describe("valor da dívida no tempo", () => {
  it("rotativo do Nubank: juros compostos + multa 2% + mora 1% ao mês", () => {
    // 61 dias a 12,84% ao mês: 1000 * (1,1284^(61/30) - 1) + 20 + 20,33
    expect(valorDividaEm(cartao, 0, hoje)).toBe(131_876);
  });
  it("cartão: juros e encargos não passam do valor original (Lei 14.690/2023)", () => {
    expect(valorDividaEm(cartao, 365, hoje)).toBe(200_000);
  });
  it("cheque especial: usa no máximo 8% ao mês mesmo se a média do banco for maior", () => {
    const t = taxaDaDivida({ tipo: "cheque", credor: "Itaú", valorCentavos: 1, vencimento: null, negativada: "nao" });
    expect(t.taxaMes).toBe(8);
    expect(t.descricao).toContain("teto legal");
  });
  it("banco sem a modalidade usa a média do mercado", () => {
    expect(taxaDaDivida({ tipo: "cartao", credor: "Itaú", valorCentavos: 1, vencimento: null, negativada: "nao" }).origem).toBe("mercado");
  });
  it("conta de luz: só multa de 2% e mora de 1% ao mês", () => {
    expect(valorDividaEm({ tipo: "contas", credor: "Enel", valorCentavos: 10_000, vencimento: "2026-10-29", negativada: "nao" }, 0, hoje)).toBe(10_300);
  });
  it("em dia e dívida com pessoa conhecida não crescem", () => {
    expect(valorDividaEm({ ...cartao, vencimento: null }, 90, hoje)).toBe(100_000);
    expect(valorDividaEm({ tipo: "pessoa", credor: "Tia", valorCentavos: 50_000, vencimento: "2026-01-01", negativada: "nao" }, 90, hoje)).toBe(50_000);
  });
  it("taxa do contrato informada pela pessoa vale mais que a média", () => {
    expect(taxaDaDivida({ ...cartao, taxaManual: 5 }).taxaMes).toBe(5);
  });
});

describe("Desenrola 3.0 e ordem de pagamento", () => {
  it("abaixo de R$ 10 mil e atrasada de 720 a 1.645 dias em 25/09/2026", () => {
    expect(elegivelDesenrola3({ tipo: "crediario", credor: "Loja", valorCentavos: 50_000, vencimento: "2024-03-01", negativada: "sim" })).toBe(true);
    expect(elegivelDesenrola3(cartao)).toBe(false); // atraso recente
    expect(elegivelDesenrola3({ tipo: "crediario", credor: "Loja", valorCentavos: 1_000_000, vencimento: "2024-03-01", negativada: "sim" })).toBe(false);
  });
  it("maiores juros primeiro", () => {
    const loja: Divida = { tipo: "crediario", credor: "Loja", valorCentavos: 20_000, vencimento: "2026-10-01", negativada: "nao" };
    expect(ordemDePagamento([loja, cartao], hoje)[0]).toBe(cartao);
    expect(resumirDividas([loja, cartao], hoje)[0]!.rotulo).toBe("Cartão atrasado");
  });
});

describe("taxas do Banco Central", () => {
  const linha = (inst: string, mod: string, taxa: number, seg = "PESSOA FÍSICA") => ({ Segmento: seg, Modalidade: mod, InstituicaoFinanceira: inst, TaxaJurosAoMes: taxa, InicioPeriodo: "2026-11-06", FimPeriodo: "2026-11-12" });
  it("monta a tabela só com pessoa física, por banco e mediana do mercado", () => {
    const t = montarTaxas([
      linha("NU FINANCEIRA S.A. CFI", "Cartão de crédito - rotativo total - Prefixado", 12.84),
      linha("BCO XYZ", "Cartão de crédito - rotativo total - Prefixado", 20),
      linha("BCO ABC", "Cartão de crédito - rotativo total - Prefixado", 10),
      linha("NU FINANCEIRA S.A. CFI", "Cheque especial - Prefixado", 1, "PESSOA JURÍDICA"),
    ]);
    expect(t.bancos["Nubank"]).toEqual({ rotativo: 12.84 });
    expect(t.mercado.rotativo).toBe(12.84);
    expect(t.periodo).toEqual(["2026-11-06", "2026-11-12"]);
  });
  it("busca o período mais recente com espaços como %20 (o + quebra o OData)", async () => {
    const urls: string[] = [];
    const f = async (url: string) => {
      urls.push(url);
      const corpo = url.includes("ConsultaDatas") ? { value: [{ inicioPeriodo: "2026-11-06" }] } : { value: [linha("BCO C6 S.A.", "Cheque especial - Prefixado", 8.27)] };
      return { ok: true, status: 200, json: async () => corpo };
    };
    const t = await buscarTaxasJuros(f);
    expect(t.bancos["C6 Bank"]?.cheque).toBe(8.27);
    expect(urls.every((u) => !u.includes("+") && !u.includes(" "))).toBe(true);
    expect(urls[1]).toContain("InicioPeriodo%20eq%20'2026-11-06'");
  });
});

describe("notícias do gov.br", () => {
  const rss = `<rss><channel>
    <item><title>Desenrola 3.0: renegociação abre em dezembro</title><link>https://www.gov.br/fazenda/x</link><pubDate>Fri, 27 Nov 2026 10:00:00 -0300</pubDate></item>
    <item><title><![CDATA[Vacinação contra gripe]]></title><link>https://www.gov.br/saude/y</link></item>
    <item><title>Dívida com desconto aqui</title><link>https://site-falso.com/z</link></item>
  </channel></rss>`;
  it("só notícias sobre dívidas e só com link do gov.br", () => {
    expect(filtrarNoticias(rss)).toEqual([{ titulo: "Desenrola 3.0: renegociação abre em dezembro", link: "https://www.gov.br/fazenda/x", data: "Fri, 27 Nov 2026 10:00:00 -0300" }]);
  });
  it("feed fora do ar não derruba a busca", async () => {
    let n = 0;
    const f = async () => { if (n++ === 0) throw new Error("sem rede"); return { ok: true, status: 200, text: async () => rss }; };
    expect(await buscarNoticiasDividas(f)).toHaveLength(1);
  });
});

describe("opções exclusivas", () => {
  it("'Nunca investi' não fica junto de 'Poupança'", () => {
    expect(alternarOpcao(["poupanca"], "nenhuma", OPCAO_EXCLUSIVA.experiencia)).toEqual(["nenhuma"]);
    expect(alternarOpcao(["nenhuma"], "poupanca", OPCAO_EXCLUSIVA.experiencia)).toEqual(["poupanca"]);
    expect(alternarOpcao(["poupanca", "acoes"], "acoes", OPCAO_EXCLUSIVA.experiencia)).toEqual(["poupanca"]);
  });
});

describe("Solis AI: dívidas e direitos", () => {
  const ctx: ContextoFinanceiro = { mes: 11, ano: 2026, totalReceitas: 300_000, totalDespesas: 200_000, saldoMes: 100_000, topCategorias: [], orcamentos: [], metas: [], recorrentesProximos: [], hoje: "2026-11-28",
    dividas: resumirDividas([cartao, { tipo: "crediario", credor: "Loja", valorCentavos: 50_000, vencimento: "2024-03-01", negativada: "sim" }], hoje) };
  it("entende as perguntas novas", () => {
    expect(detectarIntencao("Posso entrar no Desenrola?")).toBe("desenrola");
    expect(detectarIntencao("Paguei e meu nome continua sujo")).toBe("nome_sujo");
    expect(detectarIntencao("Quanto minhas dívidas vão crescer?")).toBe("dividas_crescer");
    expect(detectarIntencao("Como saio das minhas dívidas?")).toBe("dividas_plano");
    expect(detectarIntencao("quero renegociar minha dívida")).toBe("dividas_plano");
  });
  it("plano começa pelos maiores juros e traz o aviso", () => {
    const r = responder("Como saio das minhas dívidas?", ctx);
    expect(r.cartao?.itens?.[0]?.rotulo).toContain("Cartão atrasado");
    expect(r.aviso).toContain("aconselhamento jurídico");
  });
  it("Desenrola aponta a dívida que se encaixa e mostra as fontes", () => {
    const r = responder("Posso entrar no Desenrola?", ctx);
    expect(r.cartao?.itens?.map((i) => i.rotulo)).toEqual(["Crediário de loja · Loja"]);
    expect(r.fontes?.length).toBeGreaterThan(0);
  });
  it("direitos sempre vêm com fonte e aviso jurídico", () => {
    const r = responder("Quais são meus direitos com dívidas?", ctx);
    expect(r.fontes?.length).toBeGreaterThan(0);
    expect(r.aviso).toContain("Procon");
  });
  it("toda pergunta pronta de dívidas tem resposta", () => {
    for (const p of PERGUNTAS_PRONTAS.filter((x) => x.grupo === "Dívidas e seus direitos")) expect(detectarIntencao(p.texto)).not.toBe("desconhecida");
  });
});
