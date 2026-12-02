import type { Banco } from "../vault.js";

export type Orcamento = {
  id: string;
  categoriaId: string;
  limiteCentavos: number;
  mes: number;
  ano: number;
};

export type ResumoOrcamento = Orcamento & {
  gastosCentavos: number;
  restanteCentavos: number;
  podeGastarHoje: number;
};

function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function mapear(r: Record<string, unknown>): Orcamento {
  return { id: r.id as string, categoriaId: r.categoria_id as string, limiteCentavos: r.limite_centavos as number, mes: r.mes as number, ano: r.ano as number };
}

export async function definirOrcamento(banco: Banco, dados: Omit<Orcamento, "id">): Promise<Orcamento> {
  const rows = await banco.getAllAsync<Record<string, unknown>>("SELECT id FROM orcamentos WHERE categoria_id = ? AND mes = ? AND ano = ?", [dados.categoriaId, dados.mes, dados.ano]);
  if (rows[0]) {
    await banco.runAsync("UPDATE orcamentos SET limite_centavos = ? WHERE id = ?", [dados.limiteCentavos, rows[0].id as string]);
    return { id: rows[0].id as string, ...dados };
  }
  const id = uuid();
  await banco.runAsync("INSERT INTO orcamentos (id, categoria_id, limite_centavos, mes, ano) VALUES (?, ?, ?, ?, ?)", [id, dados.categoriaId, dados.limiteCentavos, dados.mes, dados.ano]);
  return { id, ...dados };
}

/**
 * Tira o limite de uma categoria a partir do mês: grava limite 0 ("sem limite"), que os meses seguintes copiam.
 * Apagar a linha não serviria: o mês ficaria vazio e copiaria de novo o limite do mês anterior.
 */
export async function removerOrcamento(banco: Banco, categoriaId: string, mes: number, ano: number): Promise<void> {
  await definirOrcamento(banco, { categoriaId, limiteCentavos: 0, mes, ano });
}

/**
 * O orçamento repete todo mês: mês sem nenhuma linha copia as do último mês anterior que tinha (inclusive os "sem limite").
 */
export async function garantirOrcamentoDoMes(banco: Banco, mes: number, ano: number): Promise<void> {
  const [ja] = await banco.getAllAsync<{ n: number }>("SELECT COUNT(*) AS n FROM orcamentos WHERE mes = ? AND ano = ?", [mes, ano]);
  if ((ja?.n ?? 0) > 0) return;
  const [ultimo] = await banco.getAllAsync<{ mes: number; ano: number }>(
    "SELECT mes, ano FROM orcamentos WHERE ano * 12 + mes < ? ORDER BY ano DESC, mes DESC LIMIT 1", [ano * 12 + mes]);
  if (!ultimo) return;
  const base = await banco.getAllAsync<{ categoria_id: string; limite_centavos: number }>(
    "SELECT categoria_id, limite_centavos FROM orcamentos WHERE mes = ? AND ano = ?", [ultimo.mes, ultimo.ano]);
  await banco.withTransactionAsync(async () => {
    for (const o of base) {
      await banco.runAsync("INSERT OR IGNORE INTO orcamentos (id, categoria_id, limite_centavos, mes, ano) VALUES (?, ?, ?, ?, ?)",
        [uuid(), o.categoria_id, o.limite_centavos, mes, ano]);
    }
  });
}

export async function resumoOrcamentos(banco: Banco, mes: number, ano: number): Promise<ResumoOrcamento[]> {
  await garantirOrcamentoDoMes(banco, mes, ano);
  const orc = await banco.getAllAsync<Record<string, unknown>>("SELECT * FROM orcamentos WHERE mes = ? AND ano = ? AND limite_centavos > 0", [mes, ano]);
  const hoje = new Date();
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const diaAtual = hoje.getMonth() + 1 === mes && hoje.getFullYear() === ano ? hoje.getDate() : diasNoMes;
  const diasRestantes = Math.max(1, diasNoMes - diaAtual + 1);

  const result: ResumoOrcamento[] = [];
  for (const o of orc) {
    const orcamento = mapear(o);
    const de = `${ano}-${String(mes).padStart(2, "0")}-01`;
    const ate = `${ano}-${String(mes).padStart(2, "0")}-31`;
    const gastos = await banco.getAllAsync<{ total: number }>(
      "SELECT COALESCE(SUM(ABS(valor_centavos)), 0) AS total FROM movimentos WHERE categoria_id = ? AND tipo = 'despesa' AND data BETWEEN ? AND ?",
      [orcamento.categoriaId, de, ate]
    );
    const gastosCentavos = gastos[0]?.total ?? 0;
    const restanteCentavos = Math.max(0, orcamento.limiteCentavos - gastosCentavos);
    result.push({ ...orcamento, gastosCentavos, restanteCentavos, podeGastarHoje: Math.floor(restanteCentavos / diasRestantes) });
  }
  return result;
}
