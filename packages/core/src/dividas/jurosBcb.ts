/**
 * Taxas de juros por banco, publicadas pelo Banco Central (média de 5 dias úteis).
 * A consulta não leva nenhum dado da pessoa: baixa a tabela inteira e filtra no celular.
 * https://dadosabertos.bcb.gov.br/dataset/taxas-de-juros-de-operacoes-de-credito
 */

export type Modalidade = "rotativo" | "parcelado" | "cheque" | "pessoal" | "consig_inss" | "consig_privado" | "consig_publico" | "veiculo" | "bens";
/** % ao mês por modalidade */
export type TaxasModalidade = Partial<Record<Modalidade, number>>;
export type TaxasJuros = { periodo: [string, string]; bancos: Record<string, TaxasModalidade>; mercado: TaxasModalidade };

const OLINDA = "https://olinda.bcb.gov.br/olinda/servico/taxaJuros/versao/v2/odata";

const MODALIDADES: Record<string, Modalidade> = {
  "Cartão de crédito - rotativo total - Prefixado": "rotativo",
  "Cartão de crédito - parcelado - Prefixado": "parcelado",
  "Cheque especial - Prefixado": "cheque",
  "Crédito pessoal não consignado - Prefixado": "pessoal",
  "Crédito pessoal consignado INSS - Prefixado": "consig_inss",
  "Crédito pessoal consignado privado - Prefixado": "consig_privado",
  "Crédito pessoal consignado público - Prefixado": "consig_publico",
  "Aquisição de veículos - Prefixado": "veiculo",
  "Aquisição de outros bens - Prefixado": "bens",
};

/** Nome mostrado no app -> trecho do nome da instituição no Banco Central. */
export const BANCOS_BCB: [string, string][] = [
  ["Nubank", "NU FINANCEIRA"], ["Itaú", "ITAÚ UNIBANCO S.A."], ["Bradesco", "BCO BRADESCO S.A."], ["Caixa", "CAIXA ECONOMICA FEDERAL"],
  ["Banco do Brasil", "BCO DO BRASIL S.A."], ["Santander", "BCO SANTANDER (BRASIL) S.A."], ["Inter", "BANCO INTER"], ["C6 Bank", "BCO C6 S.A."],
  ["Mercado Pago", "MERCADO"], ["PicPay", "PICPAY"], ["Sicoob", "SICOOB"], ["Sicredi", "SICREDI"],
];

type LinhaBcb = { Segmento: string; Modalidade: string; InstituicaoFinanceira: string; TaxaJurosAoMes: number; InicioPeriodo: string; FimPeriodo: string };

function mediana(v: number[]): number {
  const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round(((s[m - 1]! + s[m]!) / 2) * 100) / 100;
}

/** Converte as linhas do Banco Central na tabela compacta do app (exportada para teste). */
export function montarTaxas(linhas: LinhaBcb[]): TaxasJuros {
  const pf = linhas.filter((x) => x.Segmento.toUpperCase().startsWith("PESSOA F"));
  if (!pf.length) throw new Error("BCB: sem linhas de pessoa física");
  const bancos: Record<string, TaxasModalidade> = {};
  for (const [nome, trecho] of BANCOS_BCB) {
    const m: TaxasModalidade = {};
    for (const x of pf) {
      const mod = MODALIDADES[x.Modalidade];
      if (mod && m[mod] === undefined && x.InstituicaoFinanceira.toUpperCase().includes(trecho.toUpperCase())) m[mod] = x.TaxaJurosAoMes;
    }
    if (Object.keys(m).length) bancos[nome] = m;
  }
  const mercado: TaxasModalidade = {};
  for (const [texto, mod] of Object.entries(MODALIDADES)) {
    const v = pf.filter((x) => x.Modalidade === texto).map((x) => x.TaxaJurosAoMes);
    if (v.length) mercado[mod] = mediana(v);
  }
  return { periodo: [pf[0]!.InicioPeriodo, pf[0]!.FimPeriodo], bancos, mercado };
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

async function getJson(fetcher: Fetch, url: string, ms: number): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetcher(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`BCB HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

/** Baixa o período mais recente. Espaços no filtro vão como %20: o "+" quebra o OData do BCB. */
export async function buscarTaxasJuros(fetcher: Fetch = fetch as unknown as Fetch, timeoutMs = 15000): Promise<TaxasJuros> {
  const datas = (await getJson(fetcher, `${OLINDA}/ConsultaDatas?%24format=json&%24filter=tipoModalidade%20eq%20'D'&%24orderby=inicioPeriodo%20desc&%24top=1`, timeoutMs)) as { value: { inicioPeriodo: string }[] };
  const ini = datas.value[0]?.inicioPeriodo;
  if (!ini || !/^\d{4}-\d{2}-\d{2}$/.test(ini)) throw new Error("BCB: período inválido");
  const dados = (await getJson(fetcher, `${OLINDA}/TaxasJurosDiariaPorInicioPeriodo?%24format=json&%24filter=InicioPeriodo%20eq%20'${ini}'`, timeoutMs)) as { value: LinhaBcb[] };
  return montarTaxas(dados.value);
}

/** Retrato de 06 a 12/11/2026, usado até a primeira busca dar certo (ou sem internet). */
export const TAXAS_JUROS_RETRATO: TaxasJuros = {
  periodo: ["2026-11-06", "2026-11-12"],
  bancos: {
    "Nubank": { parcelado: 8.98, rotativo: 12.84, consig_inss: 1.55, consig_privado: 3.8, consig_publico: 1.57, pessoal: 6.45 },
    "Itaú": { cheque: 8.3, consig_inss: 1.79, consig_privado: 3.14, consig_publico: 1.8, pessoal: 4.71 },
    "Bradesco": { bens: 2.79, veiculo: 1.71, parcelado: 8.93, rotativo: 13.74, cheque: 8.26, consig_inss: 1.84, consig_privado: 3.3, consig_publico: 1.74, pessoal: 5.41 },
    "Caixa": { veiculo: 1.01, parcelado: 8.67, rotativo: 12.23, cheque: 8.16, consig_inss: 1.83, consig_privado: 3.13, consig_publico: 1.63, pessoal: 2.94 },
    "Banco do Brasil": { bens: 3.4, veiculo: 1.07, parcelado: 8.64, rotativo: 12.84, cheque: 8.15, consig_inss: 1.81, consig_privado: 2.89, consig_publico: 1.76, pessoal: 3.69 },
    "Santander": { parcelado: 9.39, rotativo: 16.09, cheque: 8.27, consig_inss: 1.86, consig_privado: 2.72, consig_publico: 1.84, pessoal: 3.4 },
    "Inter": { bens: 8.63, veiculo: 1.71, parcelado: 10.65, rotativo: 16.11, cheque: 8.26, consig_inss: 1.72, consig_privado: 3.47, consig_publico: 1.7, pessoal: 1.76 },
    "C6 Bank": { veiculo: 1.99, parcelado: 5.69, rotativo: 16.09, cheque: 8.27, pessoal: 2.78 },
    "Mercado Pago": { bens: 7.56, parcelado: 15.45, rotativo: 18.01, consig_privado: 2.96, pessoal: 8.78 },
    "PicPay": { parcelado: 8.36, rotativo: 19.48, consig_inss: 1.67, consig_privado: 4.17, consig_publico: 1.72, pessoal: 10.18 },
    "Sicoob": { bens: 1.85, parcelado: 7.16, rotativo: 10.14, cheque: 4.5, consig_inss: 1.76, consig_privado: 2.29, consig_publico: 1.77 },
    "Sicredi": { consig_inss: 1.74, consig_publico: 1.49 },
  },
  mercado: { rotativo: 15.39, parcelado: 8.66, cheque: 7.93, pessoal: 5.93, consig_inss: 1.81, consig_privado: 3.33, consig_publico: 1.83, veiculo: 1.76, bens: 2.69 },
};
