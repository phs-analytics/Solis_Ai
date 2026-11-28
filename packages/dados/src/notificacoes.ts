import { notificacoesRecentes, JANELA_NOTIFICACOES_H, contarNaoVistas, type Notificacao } from "@solis/core";
import type { Banco } from "./vault.js";
import { listarLancamentos, listarCategorias, resumoOrcamentos, previsaoProximos30 } from "./repositorios/index.js";
import { ultimaSyncPluggy } from "./pluggy/sincronizar.js";
import { hojeLocal } from "./home.js";

const CHAVE_VISTO = "notificacoes_visto_v1";
const DIA_MS = 86_400_000;

export async function lerNotificacoesVistoEm(banco: Banco): Promise<string | null> {
  const row = await banco.getFirstAsync<{ valor: string }>("SELECT valor FROM configuracoes WHERE chave = ?", [CHAVE_VISTO]);
  return row?.valor ?? null;
}

export async function marcarNotificacoesVistas(banco: Banco, agora = new Date()): Promise<void> {
  await banco.runAsync("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)", [CHAVE_VISTO, agora.toISOString()]);
}

/** Notificações da última semana e quantas ainda não foram vistas. */
export async function montarNotificacoes(banco: Banco, agora = new Date()): Promise<{ lista: Notificacao[]; naoVistas: number }> {
  const de = hojeLocal(new Date(agora.getTime() - (JANELA_NOTIFICACOES_H / 24 + 1) * DIA_MS));
  const [lancs, categorias, orcs, vencimentos, ultimaSync, visto, mov] = await Promise.all([
    listarLancamentos(banco, { periodo: { de, ate: hojeLocal(agora) } }),
    listarCategorias(banco),
    resumoOrcamentos(banco, agora.getMonth() + 1, agora.getFullYear()),
    previsaoProximos30(banco),
    ultimaSyncPluggy(banco),
    lerNotificacoesVistoEm(banco),
    banco.getAllAsync<{ id: string; nome: string; valor_centavos: number; criado_em: string }>(
      "SELECT mm.id, m.nome, mm.valor_centavos, mm.criado_em FROM metas_movimentos mm JOIN metas m ON m.id = mm.meta_id WHERE mm.criado_em >= ?",
      [new Date(agora.getTime() - JANELA_NOTIFICACOES_H * 3_600_000).toISOString()],
    ),
  ]);
  const nomeCat = new Map(categorias.map((c) => [c.id, c.nome]));
  const lista = notificacoesRecentes({
    agora,
    lancamentos: lancs.map((l) => ({ id: l.id, descricao: l.descricao, valorCentavos: l.valorCentavos, tipo: l.tipo, data: l.data.slice(0, 10), criadoEm: l.criadoEm })),
    vencimentos,
    orcamentos: orcs.map((o) => ({ nome: nomeCat.get(o.categoriaId) ?? "Categoria", limiteCentavos: o.limiteCentavos, gastosCentavos: o.gastosCentavos })),
    depositosMetas: mov.map((x) => ({ id: x.id, nome: x.nome, valorCentavos: x.valor_centavos, criadoEm: x.criado_em })),
    ultimaSync,
  });
  return { lista, naoVistas: contarNaoVistas(lista, visto) };
}
