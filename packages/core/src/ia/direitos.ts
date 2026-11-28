/**
 * Base de direitos de quem tem dívida, usada pela Solis AI (fonte: docs/direitos-e-dividas.md, pesquisa de 28/11/2026).
 * Só entra aqui o que tem fonte. O que ainda não foi confirmado fica de fora das respostas.
 * Informação geral, não é aconselhamento jurídico.
 */
export type Fonte = { titulo: string; url: string };
export type TemaDireito = { id: string; titulo: string; texto: string; fontes: Fonte[] };

export const AVISO_JURIDICO = "Informação geral, não é aconselhamento jurídico. Num caso concreto, procure o Procon ou a Defensoria Pública.";

export const DIREITOS: Record<"nome_sujo" | "direitos" | "desenrola", TemaDireito> = {
  nome_sujo: {
    id: "nome_sujo",
    titulo: "Pagou e o nome continua sujo?",
    texto:
      "Depois que o pagamento cai, **quem cobrou tem 5 dias úteis para tirar seu nome** (Súmula 548 do STJ). Passou disso, pode caber indenização.\n" +
      "1. Guarde o comprovante e peça a carta de quitação.\n" +
      "2. Confira no app da Serasa depois de 5 dias úteis.\n" +
      "3. Não saiu? Reclame no SAC e na ouvidoria, anotando o protocolo.\n" +
      "4. Sem solução: consumidor.gov.br, Procon ou Juizado Especial (até 20 salários mínimos sem advogado).",
    fontes: [
      { titulo: "Súmula 548 do STJ (TJDFT)", url: "https://www.tjdft.jus.br/consultas/jurisprudencia/jurisprudencia-em-temas/cdc-na-visao-do-tjdft-1/inscricao-do-nome-do-devedor-em-cadastro-de-inadimplentes-1/comunicacao-sobre-o-adimplemento-da-divida" },
      { titulo: "consumidor.gov.br", url: "https://www.consumidor.gov.br" },
    ],
  },
  direitos: {
    id: "direitos",
    titulo: "Seus direitos com dívidas",
    texto:
      "**Aviso antes:** o nome só pode ser negativado depois de você ser avisado.\n" +
      "**5 anos no máximo:** o nome não fica sujo mais de 5 anos depois do vencimento.\n" +
      "**Cartão:** juros do rotativo não passam do valor da dívida (Lei 14.690/2023). **Cheque especial:** no máximo 8% ao mês.\n" +
      "**Pagar antes** dá desconto proporcional nos juros.\n" +
      "**Cobrança** não pode humilhar nem ameaçar. Cobrou errado e você pagou? Volta em dobro.\n" +
      "**Superendividamento:** dá para renegociar tudo junto, e **R$ 600 por mês** ficam protegidos para você viver.\n" +
      "**Luz:** só cortam com aviso de 15 dias e nunca na sexta, no fim de semana ou em feriado.",
    fontes: [
      { titulo: "Súmula 323 do STJ (5 anos)", url: "https://www.stj.jus.br/docs_internet/revista/eletronica/stj-revista-sumulas-2011_26_capSumula323.pdf" },
      { titulo: "Mínimo existencial (Agência Brasil)", url: "https://agenciabrasil.ebc.com.br/justica/noticia/2026-04/stf-determina-atualizacao-anual-do-valor-do-minimo-existencial" },
      { titulo: "Corte de luz (Proteste)", url: "https://www.proteste.org.br/momento-proteste/noticias/noticia/corte-de-energia" },
    ],
  },
  desenrola: {
    id: "desenrola",
    titulo: "Desenrola Brasil",
    texto:
      "**Desenrola 3.0** (MP 1.393/2026): dívidas de pessoa física abaixo de R$ 10 mil, atrasadas de 720 a 1.645 dias em 25/09/2026. A renegociação **ainda não abriu** para o público.\n" +
      "**Novo Desenrola** (renda até 5 salários mínimos): **encerrou em 31/08/2026** para as famílias.\n" +
      "**Desenrola Fies**: descontos de até 99%. **Desenrola Rural**: até 20/12/2026.",
    fontes: [
      { titulo: "Novo Desenrola (Ministério da Fazenda)", url: "https://www.gov.br/fazenda/pt-br/acesso-a-informacao/acoes-e-programas/novo-desenrola-brasil" },
      { titulo: "Desenrola 3.0 (Hora Brasil, não oficial)", url: "https://www.horabrasil.com.br/2026/11/07/desenrola-brasil-renegociacao-dividas" },
      { titulo: "Novo Desenrola na Caixa", url: "https://www.caixa.gov.br/desenrola/Paginas/default.aspx" },
    ],
  },
};

export const AVISO_GOLPE = 'Acordo e pagamento só pelo canal oficial do credor ou da Serasa. Desconfie de quem cobra "taxa para limpar o nome".';
