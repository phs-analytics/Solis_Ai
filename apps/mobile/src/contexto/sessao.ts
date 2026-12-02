import {
  abrirBanco, fecharBanco, garantirCategoriasPadrao, gerarSalt, inicializarSchema, lerPrefs, lerSalt, salvarSalt,
} from "@solis/dados";
import type { Banco } from "@solis/dados";

/** Só este erro conta como tentativa errada (e pode levar ao apagamento). */
export class SenhaErrada extends Error {}

/** Deriva a chave da senha, abre o cofre e garante schema e categorias. */
export async function entrar(senha: string, pedirBiometria = true): Promise<Banco> {
  // Com biometria ativa, ler o salt é o que pede a digital/rosto (cancelar lança erro).
  // null = o Android invalidou a chave (digital nova cadastrada) ou o salt sumiu. O salt não entra na cifra
  // (o SQLCipher usa a senha e o salt do próprio arquivo), então a senha abre o cofre e um salt novo é gravado.
  const saltPerdido = pedirBiometria && !(await lerSalt());

  let banco: Banco;
  try {
    banco = await abrirBanco(senha);
  } catch {
    throw new SenhaErrada("Senha errada.");
  }
  try {
    await inicializarSchema(banco);
    await garantirCategoriasPadrao(banco);
  } catch (e) {
    // Sem fechar, o handle em cache deixaria a próxima tentativa entrar com qualquer senha.
    await fecharBanco();
    throw e;
  }
  // Sem a chave biométrica, volta para "só senha"; a pessoa liga de novo em Segurança do cofre.
  if (saltPerdido) await salvarSalt(gerarSalt(), false, (await lerPrefs())?.kdf);
  return banco;
}
