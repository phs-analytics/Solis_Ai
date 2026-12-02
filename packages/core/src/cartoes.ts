/**
 * Regras de cartão de crédito, sem banco: em qual fatura cai uma compra e como dividir as parcelas.
 * A fatura "mês M" é a que fecha no dia de fechamento do mês M.
 */

export type MesAno = { mes: number; ano: number };

const diasNoMes = (mes: number, ano: number) => new Date(ano, mes, 0).getDate();

/** Soma `n` meses a um mês/ano (mês de 1 a 12). */
export function somarMeses({ mes, ano }: MesAno, n: number): MesAno {
  const total = ano * 12 + (mes - 1) + n;
  return { mes: (total % 12) + 1, ano: Math.floor(total / 12) };
}

/**
 * Fatura de uma compra feita em `data` (AAAA-MM-DD). Compra no dia do fechamento ou depois vai para a fatura do mês seguinte
 * (é o "melhor dia de compra"). Fechamento 31 em mês curto vale como o último dia do mês.
 */
export function faturaDaCompra(data: string, diaFechamento: number): MesAno {
  const ano = Number(data.slice(0, 4)), mes = Number(data.slice(5, 7)), dia = Number(data.slice(8, 10));
  const fechamento = Math.min(diaFechamento, diasNoMes(mes, ano));
  return dia < fechamento ? { mes, ano } : somarMeses({ mes, ano }, 1);
}

/** Divide o total em `n` parcelas inteiras em centavos; os centavos que sobram vão para a primeira. */
export function dividirParcelas(totalCentavos: number, n: number): number[] {
  const qtd = Math.max(1, Math.floor(n));
  const base = Math.trunc(totalCentavos / qtd);
  const resto = totalCentavos - base * qtd;
  return Array.from({ length: qtd }, (_, i) => (i === 0 ? base + resto : base));
}

/** Data de vencimento (AAAA-MM-DD) da fatura do mês: no mês seguinte ao fechamento quando o vencimento é antes do fechamento. */
export function vencimentoDaFatura(f: MesAno, diaFechamento: number, diaVencimento: number): string {
  const alvo = diaVencimento <= diaFechamento ? somarMeses(f, 1) : f;
  const dia = Math.min(diaVencimento, diasNoMes(alvo.mes, alvo.ano));
  return `${alvo.ano}-${String(alvo.mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/**
 * Pagamento de fatura no extrato do banco ("PAGAMENTO FATURA", "PAG FATURA CARTAO", "Pagamento recebido" no cartão).
 * Conta como transferência: o gasto já entrou no dia de cada compra.
 * shortcut: reconhece pela descrição; banco que escreva diferente passa como despesa. Ampliar a lista quando aparecer.
 */
export function ehPagamentoFatura(descricao: string): boolean {
  const d = descricao.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return /\bpag(amento|to|\.)?\s*(de\s+|da\s+)?fatura\b/.test(d) || /\bfatura\s+(do\s+)?cartao\b/.test(d) || /\bpagamento\s+recebido\b/.test(d);
}
