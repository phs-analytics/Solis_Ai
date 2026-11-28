import type { Banco } from "@solis/dados";
import { lerConsentimentoCotacoes, lerNoticias, lerTaxasJuros, salvarNoticias, salvarTaxasJuros } from "@solis/dados";
import { buscarNoticiasDividas, buscarTaxasJuros } from "@solis/core";

const DIA_MS = 24 * 60 * 60 * 1000;
const velho = (c: { atualizadoEm: string } | null) => !c || Date.now() - new Date(c.atualizadoEm).getTime() > DIA_MS;

/** Baixa taxas de juros do Banco Central e notícias do gov.br, no máximo 1x/24h e só com "Buscar cotações online" ligado. Nada pessoal é enviado; falhas são silenciosas. */
export async function atualizarDadosPublicos(banco: Banco): Promise<void> {
  if (!(await lerConsentimentoCotacoes())) return;
  const [t, n] = await Promise.all([lerTaxasJuros(banco), lerNoticias(banco)]);
  await Promise.all([
    velho(t) ? buscarTaxasJuros().then((x) => salvarTaxasJuros(banco, x)).catch(() => {}) : null,
    velho(n) ? buscarNoticiasDividas().then((x) => salvarNoticias(banco, x)).catch(() => {}) : null,
  ]);
}
