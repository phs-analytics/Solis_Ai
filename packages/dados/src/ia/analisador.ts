/**
 * Monta o contexto financeiro do usuário a partir do cofre (SQLCipher).
 * É a única fonte de fatos da Solis AI: regras e modelo local só falam do que está aqui.
 */

import { resumirDividas, TAXAS_JUROS_RETRATO, type CartaoResposta, type ContextoFinanceiro } from "@solis/core";
import type { Banco } from "../vault.js";
import { listarMovimentosGasto, resumoMes } from "../repositorios/lancamentos.js";
import { resumoOrcamentos } from "../repositorios/orcamento.js";
import { listarMetas } from "../repositorios/metas.js";
import { previsaoProximos30 } from "../repositorios/recorrentes.js";
import { lerPerfil } from "../repositorios/perfil.js";
import { listarDividas, lerTaxasJuros, lerNoticias } from "../repositorios/dividas.js";
import { listarCategorias } from "../repositorios/categorias.js";
import { listarAtivosPluggy } from "../repositorios/investimentos.js";
import { montarPainel } from "../painel.js";
import { hojeLocal } from "../home.js";

export type { ContextoFinanceiro };

const DIA_MS = 86_400_000;

export async function montarContexto(banco: Banco, agora = new Date()): Promise<ContextoFinanceiro> {
  const mes = agora.getMonth() + 1;
  const ano = agora.getFullYear();
  const hoje = hojeLocal(agora);
  const ha7 = hojeLocal(new Date(agora.getTime() - 6 * DIA_MS));
  const ha14 = hojeLocal(new Date(agora.getTime() - 13 * DIA_MS));

  const [resumo, lancamentos, orcamentosRaw, metasRaw, recorrentes, perfil, categorias, ativos, painel] = await Promise.all([
    resumoMes(banco, ano, mes),
    listarMovimentosGasto(banco, hojeLocal(new Date(agora.getTime() - 30 * DIA_MS)), hoje),
    resumoOrcamentos(banco, mes, ano),
    listarMetas(banco),
    previsaoProximos30(banco),
    lerPerfil(banco),
    listarCategorias(banco),
    listarAtivosPluggy(banco),
    montarPainel(banco, agora),
  ]);
  const nomeCat = new Map(categorias.map((c) => [c.id, c.nome]));

  const porCategoria: Record<string, number> = {};
  let gastoHoje = 0, gastoSemana = 0, gastoSemanaAnt = 0;
  for (const l of lancamentos) {
    if (l.tipo !== "despesa") continue;
    const v = Math.abs(l.valorCentavos), d = l.data.slice(0, 10);
    if (l.categoriaId) porCategoria[l.categoriaId] = (porCategoria[l.categoriaId] ?? 0) + v;
    if (d === hoje) gastoHoje += v;
    if (d >= ha7 && d <= hoje) gastoSemana += v;
    else if (d >= ha14 && d < ha7) gastoSemanaAnt += v;
  }
  const topCategorias = Object.entries(porCategoria)
    .map(([categoriaId, totalCentavos]) => ({ categoriaId, nome: nomeCat.get(categoriaId), totalCentavos }))
    .sort((a, b) => b.totalCentavos - a.totalCentavos)
    .slice(0, 5);

  const dividas = await listarDividas(banco);
  const taxas = await lerTaxasJuros(banco);
  const noticias = await lerNoticias(banco);

  return {
    mes, ano, hoje,
    totalReceitas: resumo.receitas,
    totalDespesas: resumo.despesas,
    saldoMes: resumo.saldo,
    topCategorias,
    orcamentos: orcamentosRaw.map((o) => ({
      categoriaId: o.categoriaId,
      nome: nomeCat.get(o.categoriaId),
      limiteCentavos: o.limiteCentavos,
      gastosCentavos: o.gastosCentavos,
      restanteCentavos: o.restanteCentavos,
    })),
    metas: metasRaw.map((m) => ({
      nome: m.nome,
      alvoCentavos: m.alvoCentavos,
      atualCentavos: m.atualCentavos,
      pct: m.alvoCentavos > 0 ? m.atualCentavos / m.alvoCentavos : 0,
      prazo: m.prazo,
    })),
    recorrentesProximos: recorrentes,
    gastoHojeCentavos: gastoHoje,
    gastoSemanaCentavos: gastoSemana,
    gastoSemanaAnteriorCentavos: gastoSemanaAnt,
    contas: painel.contas.map((c) => ({ nome: c.nome, saldoCentavos: c.saldoCentavos })),
    cartoes: painel.cartoes.map((c) => ({ nome: c.nome, faturaCentavos: c.faturaCentavos })),
    investimentos: ativos.map((a) => {
      const aplicado = Math.round(a.quantidade * a.precoMedioCentavos);
      return { nome: a.nome || a.ticker, valorCentavos: a.valorAtualCentavos ?? aplicado, aplicadoCentavos: aplicado };
    }),
    ...(dividas.length > 0 && { dividas: resumirDividas(dividas, agora, taxas?.taxas ?? TAXAS_JUROS_RETRATO) }),
    ...(noticias && noticias.noticias.length > 0 && { noticias: noticias.noticias }),
    ...(perfil && { pessoa: { apelido: perfil.apelido.trim(), pronomes: perfil.pronomes } }),
  };
}

// ── Histórico do chat (memória da Solis AI, dentro do cofre cifrado) ───────

export type MensagemChat = { de: "eu" | "ia"; texto: string; tipo?: "info" | "alerta" | "elogio" | "dica"; aviso?: string; cartao?: CartaoResposta; fontes?: { titulo: string; url: string }[]; em: string };
export const CHAVE_CHAT = "solis_chat_historico";
const MAX_MENSAGENS = 200;

export async function lerHistoricoChat(banco: Banco): Promise<MensagemChat[]> {
  const [row] = await banco.getAllAsync<{ valor: string }>("SELECT valor FROM configuracoes WHERE chave = ?", [CHAVE_CHAT]);
  if (!row) return [];
  try { return JSON.parse(row.valor) as MensagemChat[]; } catch { return []; }
}

export async function salvarHistoricoChat(banco: Banco, msgs: MensagemChat[]): Promise<void> {
  await banco.runAsync("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)", [CHAVE_CHAT, JSON.stringify(msgs.slice(-MAX_MENSAGENS))]);
}

export async function limparHistoricoChat(banco: Banco): Promise<void> {
  await banco.runAsync("DELETE FROM configuracoes WHERE chave = ?", [CHAVE_CHAT]);
}
