import { maiorSequenciaDias, type Divida, type FatosConquistas, type Noticia, type TaxasJuros } from "@solis/core";
import type { Banco } from "../vault.js";
import { hojeLocal } from "../home.js";

function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

type Linha = {
  id: string; tipo: Divida["tipo"]; credor: string; valor_centavos: number;
  vencimento: string | null; negativada: Divida["negativada"]; taxa_manual: number | null;
  pago_centavos: number; quitada_em: string | null;
};

export async function listarDividas(banco: Banco): Promise<Divida[]> {
  const rows = await banco.getAllAsync<Linha>(
    "SELECT id, tipo, credor, valor_centavos, vencimento, negativada, taxa_manual, pago_centavos, quitada_em FROM dividas ORDER BY criado_em, id"
  );
  return rows.map((r) => ({
    id: r.id, tipo: r.tipo, credor: r.credor, valorCentavos: r.valor_centavos,
    vencimento: r.vencimento, negativada: r.negativada,
    ...(r.taxa_manual !== null && { taxaManual: r.taxa_manual }),
    ...(r.pago_centavos > 0 && { pagoCentavos: r.pago_centavos }),
    ...(r.quitada_em !== null && { quitadaEm: r.quitada_em }),
  }));
}

export async function salvarDivida(banco: Banco, d: Divida): Promise<string> {
  const id = d.id ?? uuid();
  const agora = new Date().toISOString();
  await banco.runAsync(
    `INSERT INTO dividas (id, tipo, credor, valor_centavos, vencimento, negativada, taxa_manual, pago_centavos, quitada_em, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET tipo = excluded.tipo, credor = excluded.credor, valor_centavos = excluded.valor_centavos,
       vencimento = excluded.vencimento, negativada = excluded.negativada, taxa_manual = excluded.taxa_manual,
       pago_centavos = excluded.pago_centavos, quitada_em = excluded.quitada_em, atualizado_em = excluded.atualizado_em`,
    [id, d.tipo, d.credor, d.valorCentavos, d.vencimento, d.negativada, d.taxaManual ?? null, d.pagoCentavos ?? 0, d.quitadaEm ?? null, agora, agora]
  );
  return id;
}

const hojeIso = () => hojeLocal();

export async function quitarDivida(banco: Banco, id: string): Promise<void> {
  await banco.runAsync("UPDATE dividas SET quitada_em = ?, atualizado_em = ? WHERE id = ?", [hojeIso(), new Date().toISOString(), id]);
}

/** Desfaz a quitação (toque errado). */
export async function reabrirDivida(banco: Banco, id: string): Promise<void> {
  await banco.runAsync("UPDATE dividas SET quitada_em = NULL, atualizado_em = ? WHERE id = ?", [new Date().toISOString(), id]);
}

export async function apagarDivida(banco: Banco, id: string): Promise<void> {
  await banco.runAsync("DELETE FROM dividas WHERE id = ?", [id]);
}

export async function substituirDividas(banco: Banco, ds: Divida[]): Promise<void> {
  await banco.withTransactionAsync(async () => {
    await banco.runAsync("DELETE FROM dividas");
    for (const d of ds) await salvarDivida(banco, d);
  });
}

// ── Caches na tabela configuracoes ──

export const CHAVE_JUROS = "juros_bcb_v1";
export const CHAVE_NOTICIAS = "noticias_dividas_v1";

async function lerCache<T>(banco: Banco, chave: string): Promise<({ atualizadoEm: string } & T) | null> {
  const row = await banco.getFirstAsync<{ valor: string }>("SELECT valor FROM configuracoes WHERE chave = ?", [chave]);
  if (!row) return null;
  try { return JSON.parse(row.valor) as { atualizadoEm: string } & T; } catch { return null; }
}

async function salvarCache(banco: Banco, chave: string, dados: object): Promise<void> {
  await banco.runAsync("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)", [chave, JSON.stringify({ ...dados, atualizadoEm: new Date().toISOString() })]);
}

export const salvarTaxasJuros = (banco: Banco, taxas: TaxasJuros) => salvarCache(banco, CHAVE_JUROS, { taxas });
export const lerTaxasJuros = (banco: Banco) => lerCache<{ taxas: TaxasJuros }>(banco, CHAVE_JUROS);
export const salvarNoticias = (banco: Banco, ns: Noticia[]) => salvarCache(banco, CHAVE_NOTICIAS, { noticias: ns });
export const lerNoticias = (banco: Banco) => lerCache<{ noticias: Noticia[] }>(banco, CHAVE_NOTICIAS);

// ── Fatos para as conquistas do Perfil ──

export async function lerFatosConquistas(banco: Banco): Promise<FatosConquistas> {
  const n = async (sql: string) => (await banco.getFirstAsync<{ n: number }>(sql))?.n ?? 0;
  const [contas, lancamentos, guardadoCentavos, dividasQuitadas, metasConcluidas, orcamentos, categoriasUsadas, sync, datas, meses, movs] = await Promise.all([
    n("SELECT COUNT(*) AS n FROM contas"),
    n("SELECT COUNT(*) AS n FROM lancamentos"),
    n("SELECT COALESCE(SUM(atual_centavos), 0) AS n FROM metas"),
    n("SELECT COUNT(*) AS n FROM dividas WHERE quitada_em IS NOT NULL"),
    n("SELECT COUNT(*) AS n FROM metas WHERE concluida = 1"),
    n("SELECT COUNT(*) AS n FROM orcamentos WHERE limite_centavos > 0"),
    n("SELECT COUNT(DISTINCT categoria_id) AS n FROM lancamentos WHERE categoria_id IS NOT NULL"),
    n("SELECT COUNT(*) AS n FROM configuracoes WHERE chave = 'pluggy_ultima_sync'"),
    banco.getAllAsync<{ data: string }>("SELECT DISTINCT substr(data, 1, 10) AS data FROM lancamentos WHERE tipo = 'despesa'"),
    // Só meses fechados contam para "mês no azul".
    banco.getAllAsync<{ rec: number; des: number }>(
    `SELECT SUM(CASE WHEN tipo = 'receita' THEN ABS(valor_centavos) ELSE 0 END) AS rec,
            SUM(CASE WHEN tipo = 'despesa' THEN ABS(valor_centavos) ELSE 0 END) AS des
     FROM lancamentos WHERE substr(data, 1, 7) < strftime('%Y-%m', 'now', 'localtime') GROUP BY substr(data, 1, 7)`
    ),
    banco.getAllAsync<{ meta_id: string; valor_centavos: number }>("SELECT meta_id, valor_centavos FROM metas_movimentos ORDER BY meta_id, criado_em"),
  ]);
  let depositosSeguidosMax = 0, seq = 0, metaAnt = "";
  for (const m of movs) {
    seq = m.meta_id !== metaAnt ? 0 : seq;
    metaAnt = m.meta_id;
    seq = m.valor_centavos > 0 ? seq + 1 : 0;
    depositosSeguidosMax = Math.max(depositosSeguidosMax, seq);
  }
  return {
    contas, lancamentos,
    diasSeguidosMax: maiorSequenciaDias(datas.map((x) => x.data)),
    mesesNoAzul: meses.filter((x) => x.rec > x.des).length,
    depositosSeguidosMax,
    guardadoCentavos, dividasQuitadas, metasConcluidas, orcamentos, categoriasUsadas, sincronizouBanco: sync > 0,
  };
}
