import {
  autenticarPluggy, listarContasPluggy, listarTransacoesPluggy, centavosTransacao, centavosSaldo,
  listarInvestimentosPluggy, nomeBancoPluggy, tipoAtivoPluggy, sugerirCategoria, ehPagamentoFatura, faturaDaCompra,
} from "@solis/core";
import type { RegraCategoria } from "@solis/core";
import type { ContaPluggy, TransacaoPluggy, InvestimentoPluggy, Fetch } from "@solis/core";
import type { Banco } from "../vault.js";
import type { CredenciaisPluggy } from "./credenciais.js";
import { lerRegrasCategoria } from "../repositorios/lancamentos.js";
import { obterOuCriarFatura } from "../repositorios/cartoes.js";

const CHAVE_ULTIMA = "pluggy_ultima_sync";
const DIA_MS = 24 * 60 * 60 * 1000;
const DIAS_PRIMEIRA_BUSCA = 90;
// Reolha alguns dias para trás: lançamentos podem aparecer no banco com atraso.
const DIAS_SOBREPOSICAO = 7;

export type ResultadoSync = { pulado: boolean; contas: number; novos: number; investimentos: number };

function uuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function diasAntes(d: Date, dias: number): string {
  return new Date(d.getTime() - dias * DIA_MS).toISOString().slice(0, 10);
}

export async function ultimaSyncPluggy(banco: Banco): Promise<string | null> {
  const rows = await banco.getAllAsync<{ valor: string }>("SELECT valor FROM configuracoes WHERE chave = ?", [CHAVE_ULTIMA]);
  return rows[0]?.valor ?? null;
}

/**
 * Busca contas e transações no Meu Pluggy e grava só no banco local.
 * Sem `forcar`, roda no máximo uma vez a cada 24h (o Meu Pluggy só atualiza nesse ritmo).
 */
/** Ao desconectar: a próxima conexão (talvez outro banco) baixa os 90 dias de novo. */
export async function esquecerSyncPluggy(banco: Banco): Promise<void> {
  await banco.runAsync("DELETE FROM configuracoes WHERE chave = ?", [CHAVE_ULTIMA]);
}

export async function sincronizarPluggy(
  banco: Banco,
  cred: CredenciaisPluggy,
  opc: { forcar?: boolean; agora?: Date; fetch?: Fetch } = {}
): Promise<ResultadoSync> {
  const agora = opc.agora ?? new Date();
  const ultima = await ultimaSyncPluggy(banco);
  if (!opc.forcar && ultima && agora.getTime() - Date.parse(ultima) < DIA_MS) {
    return { pulado: true, contas: 0, novos: 0, investimentos: 0 };
  }
  const dataDe = ultima ? diasAntes(new Date(ultima), DIAS_SOBREPOSICAO) : diasAntes(agora, DIAS_PRIMEIRA_BUSCA);

  // Rede primeiro; o banco só é tocado com tudo em mãos.
  const apiKey = await autenticarPluggy(cred.clientId, cred.clientSecret, opc.fetch);
  const lotes: { conta: ContaPluggy; transacoes: TransacaoPluggy[] }[] = [];
  const invest: { banco: string; itens: InvestimentoPluggy[] }[] = [];
  for (const itemId of cred.itemIds) {
    for (const conta of await listarContasPluggy(apiKey, itemId, opc.fetch)) {
      lotes.push({ conta, transacoes: await listarTransacoesPluggy(apiKey, conta.id, dataDe, opc.fetch) });
    }
    // Investimentos são opcionais: banco sem esse produto não derruba a sincronização das contas.
    try {
      const itens = await listarInvestimentosPluggy(apiKey, itemId, opc.fetch);
      if (itens.length) invest.push({ banco: (await nomeBancoPluggy(apiKey, itemId, opc.fetch)) ?? "Meu Pluggy", itens });
    } catch { /* segue sem investimentos deste item */ }
  }

  let novos = 0;
  // Categorias que a pessoa já ensinou valem para o que chega do banco.
  const regras = await lerRegrasCategoria(banco);
  await banco.withTransactionAsync(async () => {
    for (const { conta, transacoes } of lotes) {
      if (conta.type === "CREDIT") { novos += await gravarCartao(banco, conta, transacoes, regras, agora); continue; }
      const contaId = await garantirConta(banco, conta, agora);
      for (const t of transacoes) {
        if (t.status === "PENDING") continue;
        const valor = centavosTransacao(t);
        const ts = agora.toISOString();
        const r = await banco.runAsync(
          `INSERT OR IGNORE INTO lancamentos
             (id, conta_id, valor_centavos, descricao, categoria_id, data, tipo, recorrente, criado_em, atualizado_em, externo_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          [uuid(), contaId, valor, t.description ?? "", sugerirCategoria(t.description ?? "", regras), t.date.slice(0, 10), tipoNoBanco(valor, t.description ?? ""), ts, ts, t.id]
        );
        novos += r.changes;
      }
      // Saldo do Solis = saldo inicial + lançamentos; ajusta o inicial para bater com o banco hoje.
      const soma = await banco.getAllAsync<{ total: number }>(
        "SELECT COALESCE(SUM(valor_centavos), 0) AS total FROM lancamentos WHERE conta_id = ?", [contaId]
      );
      await banco.runAsync("UPDATE contas SET saldo_inicial_centavos = ? WHERE id = ?",
        [centavosSaldo(conta) - (soma[0]?.total ?? 0), contaId]);
    }
    // Pagamentos de fatura já gravados como despesa (versões antigas) passam a transferência.
    const antigas = await banco.getAllAsync<{ id: string; descricao: string }>(
      "SELECT id, descricao FROM lancamentos WHERE externo_id IS NOT NULL AND tipo = 'despesa'");
    for (const l of antigas) {
      if (ehPagamentoFatura(l.descricao)) await banco.runAsync("UPDATE lancamentos SET tipo = 'transferencia' WHERE id = ?", [l.id]);
    }
    for (const { banco: nomeBanco, itens } of invest) {
      for (const i of itens) await gravarInvestimento(banco, i, nomeBanco, agora);
    }
    await banco.runAsync("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)", [CHAVE_ULTIMA, agora.toISOString()]);
  });

  return { pulado: false, contas: lotes.length, novos, investimentos: invest.reduce((n, x) => n + x.itens.length, 0) };
}

/** Na conta do banco, pagar a fatura é transferência: o gasto já contou no dia de cada compra do cartão. */
function tipoNoBanco(valor: number, descricao: string): "receita" | "despesa" | "transferencia" {
  if (valor >= 0) return "receita";
  return ehPagamentoFatura(descricao) ? "transferencia" : "despesa";
}

const diaDe = (iso: string | null | undefined, padrao: number) => {
  const d = iso ? Number(iso.slice(8, 10)) : NaN;
  return d >= 1 && d <= 31 ? d : padrao;
};

/**
 * Cartão do Meu Pluggy vira cartão do Solis: compras (DEBIT) entram como gasto, estornos como valor negativo,
 * e o "pagamento recebido" fica de fora (já saiu da conta do banco como transferência).
 * A conta "Cartão X" das versões até a 0.9.8 tem as compras movidas para o cartão e é arquivada.
 * shortcut: usa a data da transação para achar a fatura; a doc da Pluggy não diz se é a da compra ou a do lançamento na fatura.
 */
async function gravarCartao(banco: Banco, c: ContaPluggy, transacoes: TransacaoPluggy[], regras: RegraCategoria[], agora: Date): Promise<number> {
  const fechamento = diaDe(c.creditData?.balanceCloseDate, 1);
  const vencimento = diaDe(c.creditData?.balanceDueDate, 10);
  const limite = Math.round((c.creditData?.creditLimit ?? 0) * 100);
  const [existe] = await banco.getAllAsync<{ id: string }>("SELECT id FROM cartoes WHERE externo_id = ?", [c.id]);
  let cartaoId = existe?.id;
  if (cartaoId) {
    await banco.runAsync("UPDATE cartoes SET dia_fechamento = ?, dia_vencimento = ?, limite_centavos = CASE WHEN ? > 0 THEN ? ELSE limite_centavos END WHERE id = ?",
      [fechamento, vencimento, limite, limite, cartaoId]);
  } else {
    cartaoId = uuid();
    await banco.runAsync(
      "INSERT INTO cartoes (id, nome, limite_centavos, dia_vencimento, dia_fechamento, ativo, criado_em, externo_id) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
      [cartaoId, c.marketingName ?? c.name, limite, vencimento, fechamento, agora.toISOString(), c.id]);
  }

  const gravar = async (x: { externoId: string; descricao: string; centavos: number; data: string; categoriaId: string | null; parcela: number | null; total: number | null }) => {
    const { mes, ano } = faturaDaCompra(x.data, fechamento);
    const f = await obterOuCriarFatura(banco, cartaoId!, mes, ano);
    const r = await banco.runAsync(
      `INSERT OR IGNORE INTO lancamentos_cartao (id, fatura_id, descricao, valor_centavos, data, categoria_id, parcela_atual, parcelas_total, externo_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid(), f.id, x.descricao, x.centavos, x.data, x.categoriaId, x.parcela, x.total, x.externoId]);
    return r.changes;
  };

  const [antiga] = await banco.getAllAsync<{ id: string }>("SELECT id FROM contas WHERE externo_id = ?", [c.id]);
  if (antiga) {
    const ls = await banco.getAllAsync<{ externo_id: string; descricao: string; valor_centavos: number; data: string; categoria_id: string | null }>(
      "SELECT externo_id, descricao, valor_centavos, data, categoria_id FROM lancamentos WHERE conta_id = ? AND externo_id IS NOT NULL", [antiga.id]);
    for (const l of ls) {
      if (l.valor_centavos > 0 && ehPagamentoFatura(l.descricao)) continue;
      await gravar({ externoId: l.externo_id, descricao: l.descricao, centavos: -l.valor_centavos, data: l.data, categoriaId: l.categoria_id, parcela: null, total: null });
    }
    await banco.runAsync("DELETE FROM lancamentos WHERE conta_id = ? AND externo_id IS NOT NULL", [antiga.id]);
    await banco.runAsync("UPDATE contas SET ativo = 0, externo_id = NULL WHERE id = ?", [antiga.id]);
  }

  let novos = 0;
  for (const t of transacoes) {
    if (t.status === "PENDING") continue;
    const valor = centavosTransacao(t);
    const descricao = t.description ?? "";
    if (valor > 0 && ehPagamentoFatura(descricao)) continue;
    const total = t.creditCardMetadata?.totalInstallments ?? null;
    novos += await gravar({
      externoId: t.id, descricao, centavos: -valor, data: t.date.slice(0, 10), categoriaId: sugerirCategoria(descricao, regras),
      parcela: total && total > 1 ? (t.creditCardMetadata?.installmentNumber ?? null) : null, total: total && total > 1 ? total : null,
    });
  }
  return novos;
}

async function garantirConta(banco: Banco, c: ContaPluggy, agora: Date): Promise<string> {
  const rows = await banco.getAllAsync<{ id: string }>("SELECT id FROM contas WHERE externo_id = ?", [c.id]);
  if (rows[0]) return rows[0].id;
  const id = uuid();
  const nome = c.type === "CREDIT" ? `Cartão ${c.marketingName ?? c.name}` : (c.marketingName ?? c.name);
  const tipo = c.type === "CREDIT" ? "outro" : c.subtype === "SAVINGS_ACCOUNT" ? "poupanca" : "corrente";
  await banco.runAsync(
    `INSERT INTO contas (id, nome, tipo, saldo_inicial_centavos, moeda, ativo, criado_em, externo_id)
     VALUES (?, ?, ?, 0, ?, 1, ?, ?)`,
    [id, nome, tipo, c.currencyCode || "BRL", agora.toISOString(), c.id]
  );
  return id;
}

/** Grava ou atualiza um investimento pelo id da Pluggy. Resgatado por completo some da carteira (ativo = 0). */
async function gravarInvestimento(banco: Banco, i: InvestimentoPluggy, nomeBanco: string, agora: Date): Promise<void> {
  const qtd = i.quantity && i.quantity > 0 ? i.quantity : 1;
  const aplicado = i.amountOriginal ?? i.amount;
  const pm = Math.round((aplicado * 100) / qtd);
  const atual = Math.round(i.balance * 100);
  const ticker = (i.code && !/^\d/.test(i.code) ? i.code : i.name).slice(0, 40);
  const ativo = i.status === "TOTAL_WITHDRAWAL" ? 0 : 1;
  const ts = agora.toISOString();
  const data = (i.issueDate ?? i.date ?? null)?.slice(0, 10) ?? null;
  const r = await banco.runAsync(
    `UPDATE ativos SET ticker = ?, nome = ?, tipo = ?, quantidade = ?, preco_medio_centavos = ?, valor_atual_centavos = ?,
       banco_nome = ?, data_aplicacao = ?, ativo = ?, atualizado_em = ? WHERE externo_id = ?`,
    [ticker, i.name, tipoAtivoPluggy(i), qtd, pm, atual, nomeBanco, data, ativo, ts, i.id]
  );
  if (r.changes > 0) return;
  await banco.runAsync(
    `INSERT INTO ativos (id, ticker, nome, tipo, quantidade, preco_medio_centavos, moeda, ativo, criado_em, atualizado_em,
       externo_id, banco_nome, valor_atual_centavos, data_aplicacao)
     VALUES (?, ?, ?, ?, ?, ?, 'BRL', ?, ?, ?, ?, ?, ?, ?)`,
    [uuid(), ticker, i.name, tipoAtivoPluggy(i), qtd, pm, ativo, ts, ts, i.id, nomeBanco, atual, data]
  );
}
