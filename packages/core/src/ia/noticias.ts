/**
 * Notícias oficiais sobre dívidas e renegociação, lidas do RSS do gov.br (1x por dia).
 * O pedido não leva nada da pessoa. Só aceita links do gov.br, para uma notícia não levar a site falso.
 * Endereços dos feeds: https://www.gov.br/pt-br/rss/o-que-e
 */
export type Noticia = { titulo: string; link: string; data: string };

export const FEEDS_NOTICIAS = [
  "https://www.gov.br/pt-br/noticias/financas-impostos-e-gestao-publica/RSS",
  "https://www.gov.br/pt-br/noticias/ultimas-noticias/ultimas-noticias/RSS",
];
const ASSUNTO = /desenrola|d[ií]vida|renegocia|superendivid|inadimpl|nome sujo|negativa/i;

const tirarCdata = (s: string) => s.replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim();
const entidades = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const tag = (item: string, nome: string) => {
  const m = new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`, "i").exec(item);
  return m ? entidades(tirarCdata(m[1]!)) : "";
};

/** Lê um RSS e devolve só as notícias sobre dívidas, com link do gov.br (exportada para teste). */
export function filtrarNoticias(xml: string): Noticia[] {
  const itens = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  return itens
    .map((it) => ({ titulo: tag(it, "title").replace(/\s+/g, " "), link: tag(it, "link"), data: tag(it, "pubDate") || tag(it, "dc:date") }))
    .filter((n) => n.titulo && /^https:\/\/(www\.)?gov\.br\//.test(n.link) && ASSUNTO.test(n.titulo));
}

type FetchTexto = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/** Junta os feeds, tira repetidas e devolve as mais recentes primeiro (até `max`). Feed fora do ar é ignorado. */
export async function buscarNoticiasDividas(fetcher: FetchTexto = fetch as unknown as FetchTexto, max = 8, timeoutMs = 10000): Promise<Noticia[]> {
  const todas: Noticia[] = [];
  for (const url of FEEDS_NOTICIAS) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetcher(url, { signal: ctrl.signal });
      if (r.ok) todas.push(...filtrarNoticias(await r.text()));
    } catch {
      // sem internet ou feed fora do ar: segue com o que der
    } finally {
      clearTimeout(t);
    }
  }
  const vistas = new Set<string>();
  return todas
    .filter((n) => !vistas.has(n.link) && vistas.add(n.link))
    .sort((a, b) => (Date.parse(b.data) || 0) - (Date.parse(a.data) || 0))
    .slice(0, max);
}
