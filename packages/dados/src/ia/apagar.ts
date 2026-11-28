import type { Banco } from "../vault.js";
import { CHAVE_CHAT } from "./analisador.js";
import { CHAVE_MEMORIA, CHAVE_RELATORIO } from "../painel.js";
import { CHAVE_JUROS, CHAVE_NOTICIAS } from "../repositorios/dividas.js";

/**
 * Apaga do banco tudo que é da Solis AI: histórico do chat, a análise da semana, a marca da "memória" e os caches
 * de juros e notícias que ela usa. Não toca nos dados financeiros, no perfil nem nas dívidas da pessoa.
 */
export async function apagarDadosSolisAI(banco: Banco): Promise<void> {
  const chaves = [CHAVE_CHAT, CHAVE_RELATORIO, CHAVE_MEMORIA, CHAVE_JUROS, CHAVE_NOTICIAS];
  await banco.runAsync(`DELETE FROM configuracoes WHERE chave IN (${chaves.map(() => "?").join(", ")})`, chaves);
}
