/**
 * Cofre SQLCipher: abre o banco cifrado com AES-256.
 * A senha é a chave lida do Keystore (nunca a senha digitada pelo usuário diretamente).
 */

import * as SQLite from "expo-sqlite";
import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";

const NOME_BANCO = "solis.db";
const MAX_TENTATIVAS = 5;
const CHAVE_TENTATIVAS = "tentativas_senha_errada";

export type Banco = SQLite.SQLiteDatabase;

let _banco: Banco | null = null;

// Registro do KDF que o SQLCipher 4 aplica à senha (fixado por cipher_compatibility = 4).
export type KdfParams = { iterations: number; hash: string };
export const KDF_DEFAULTS: KdfParams = { iterations: 256_000, hash: "PBKDF2-HMAC-SHA512" };

/** Gera um salt aleatório de 32 bytes em hex (o Hermes não tem crypto.getRandomValues). */
export function gerarSalt(): string {
  return bufferToHex(Crypto.getRandomBytes(32));
}

/** Aplica a senha ao SQLCipher, que deriva a chave AES-256 nativamente com o salt do próprio arquivo. */
export async function aplicarSenha(banco: Banco, senha: string): Promise<void> {
  await banco.execAsync(`PRAGMA key = '${senha.replace(/'/g, "''")}'`);
  await banco.execAsync("PRAGMA cipher_compatibility = 4");
}

function bufferToHex(buf: Uint8Array): string {
  return Array.from(buf).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Abre (ou reabre) o banco com a senha. Lança erro se a senha estiver errada. */
export async function abrirBanco(senha: string): Promise<Banco> {
  if (_banco) return _banco;

  const banco = await SQLite.openDatabaseAsync(NOME_BANCO, {
    // expo-sqlite usa SQLCipher quando passamos a chave via pragma
    enableChangeListener: false,
  });

  try {
    await aplicarSenha(banco, senha);
    // Testa acesso real (lança se a chave estiver incorreta)
    await banco.execAsync("SELECT count(*) FROM sqlite_master");
  } catch (e) {
    await banco.closeAsync();
    throw e;
  }

  _banco = banco;
  return banco;
}

/** Confere a senha numa segunda conexão, sem mexer no banco que está aberto. */
export async function senhaConfere(senha: string): Promise<boolean> {
  const outra = await SQLite.openDatabaseAsync(NOME_BANCO, { enableChangeListener: false });
  try {
    await aplicarSenha(outra, senha);
    await outra.execAsync("SELECT count(*) FROM sqlite_master");
    return true;
  } catch {
    return false;
  } finally {
    await outra.closeAsync().catch(() => {});
  }
}

/**
 * Troca a senha do cofre: confere a atual, recifra o banco aberto (PRAGMA rekey) e confere a nova.
 * Se a nova não abrir o banco, volta para a atual e lança erro.
 * Erros de senha atual têm contagem própria (não apagam o banco como o desbloqueio): 5 seguidos pedem espera que dobra a cada erro.
 * shortcut: backups .solis antigos continuam com a senha antiga; a tela avisa para exportar de novo.
 */
export async function trocarSenha(atual: string, nova: string): Promise<void> {
  await conferirSenhaComLimite(atual);
  const banco = bancoCorrente();
  const aspas = (s: string) => s.replace(/'/g, "''");
  await banco.execAsync(`PRAGMA rekey = '${aspas(nova)}'`);
  if (!(await senhaConfere(nova))) {
    await banco.execAsync(`PRAGMA rekey = '${aspas(atual)}'`);
    throw new Error("Não deu para trocar a senha. A senha antiga continua valendo.");
  }
}

/** Fecha a conexão atual (ex: ao bloquear o app por inatividade). */
export async function fecharBanco(): Promise<void> {
  if (_banco) {
    await _banco.closeAsync();
    _banco = null;
  }
}

/** Retorna o banco aberto ou lança se ainda não foi aberto. */
export function bancoCorrente(): Banco {
  if (!_banco) throw new Error("Banco não está aberto. Desbloqueie o app primeiro.");
  return _banco;
}

// ── Bloqueio por tentativas ────────────────────────────────────────────────

// shortcut: AsyncStorage importado aqui para evitar dependência circular — mover para camada de serviço quando o app crescer
import AsyncStorage from "@react-native-async-storage/async-storage";

const CHAVE_ESPERA = "desbloqueio_bloqueado_ate";
/** Espera depois do 3º e do 4º erro, para ninguém chegar ao 5º (que apaga tudo) em segundos. */
const ESPERA_DESBLOQUEIO_MS: Record<number, number> = { 3: 60_000, 4: 5 * 60_000 };

export async function registrarTentativaErrada(): Promise<number> {
  const atual = Number((await AsyncStorage.getItem(CHAVE_TENTATIVAS)) ?? "0");
  const novas = atual + 1;
  await AsyncStorage.setItem(CHAVE_TENTATIVAS, String(novas));
  const espera = ESPERA_DESBLOQUEIO_MS[novas];
  if (espera) await AsyncStorage.setItem(CHAVE_ESPERA, String(Date.now() + espera));
  return novas;
}

/** Milissegundos que faltam para poder tentar a senha de novo (0 = pode agora). */
export async function esperaDesbloqueio(): Promise<number> {
  const ate = Number((await AsyncStorage.getItem(CHAVE_ESPERA)) ?? "0") || 0;
  return Math.max(0, ate - Date.now());
}

export async function resetarTentativas(): Promise<void> {
  await Promise.all([AsyncStorage.removeItem(CHAVE_TENTATIVAS), AsyncStorage.removeItem(CHAVE_ESPERA)]);
}

// ── Erros na troca de senha (não apaga nada; a tela exige digital ou rosto a partir do 5º erro) ──
const MAX_ERROS_TROCA = 5;
const CHAVE_TROCA = "tentativas_troca_senha";
const ESPERA_BASE_MS = 60_000;
const ESPERA_MAX_MS = 24 * 60 * 60_000;

export type EstadoTroca = { erros: number; bloqueadoAte: number };

export async function estadoTrocaSenha(): Promise<EstadoTroca> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_TROCA);
    if (!bruto) return { erros: 0, bloqueadoAte: 0 };
    const e = JSON.parse(bruto) as Partial<EstadoTroca>;
    return { erros: Number(e.erros) || 0, bloqueadoAte: Number(e.bloqueadoAte) || 0 };
  } catch {
    return { erros: 0, bloqueadoAte: 0 };
  }
}

/** Do 5º erro em diante a espera dobra: 1, 2, 4... minutos (máximo de 24 h). */
async function registrarErroTroca(): Promise<EstadoTroca> {
  const novos = (await estadoTrocaSenha()).erros + 1;
  const espera = novos < MAX_ERROS_TROCA ? 0 : Math.min(ESPERA_BASE_MS * 2 ** (novos - MAX_ERROS_TROCA), ESPERA_MAX_MS);
  const estado = { erros: novos, bloqueadoAte: espera ? Date.now() + espera : 0 };
  await AsyncStorage.setItem(CHAVE_TROCA, JSON.stringify(estado));
  return estado;
}

async function zerarErrosTroca(): Promise<void> {
  await AsyncStorage.removeItem(CHAVE_TROCA);
}

/**
 * Confere a senha com o app já aberto (trocar senha, apagar tudo, exportar backup).
 * Lança erro se estiver em espera ou se a senha não conferir; erros seguidos aumentam a espera.
 */
export async function conferirSenhaComLimite(senha: string): Promise<void> {
  const estado = await estadoTrocaSenha();
  const agora = Date.now();
  if (estado.bloqueadoAte > agora) {
    const min = Math.ceil((estado.bloqueadoAte - agora) / 60_000);
    throw new Error(`Muitas tentativas erradas. Tente de novo em ${min} min.`);
  }
  if (!(await senhaConfere(senha))) {
    const { erros } = await registrarErroTroca();
    throw new Error(`A senha não confere. Erros seguidos: ${erros}.`);
  }
  await zerarErrosTroca();
}

/** Retorna true e apaga o banco se o limite de tentativas foi atingido. */
export async function verificarBloqueio(): Promise<boolean> {
  const tentativas = Number((await AsyncStorage.getItem(CHAVE_TENTATIVAS)) ?? "0");
  if (tentativas >= MAX_TENTATIVAS) {
    await apagarBanco();
    return true;
  }
  return false;
}

export async function apagarBanco(): Promise<void> {
  await fecharBanco();
  const caminho = `${FileSystem.documentDirectory}SQLite/${NOME_BANCO}`;
  await FileSystem.deleteAsync(caminho, { idempotent: true });
}
