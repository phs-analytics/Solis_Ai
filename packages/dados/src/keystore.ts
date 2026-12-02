/**
 * Acesso ao salt e à chave cifrada no Android Keystore via expo-secure-store.
 *
 * Modelo de segurança:
 * - A chave do banco (AES-256) é DERIVADA da senha do usuário via PBKDF2.
 * - O salt de derivação é armazenado no Keystore (protegido pelo chip).
 * - A chave derivada NUNCA é persistida: é recalculada a cada desbloqueio.
 * - Com biometria: o salt fica num slot com requireAuthentication=true,
 *   vinculando o acesso ao chip biométrico do Android Keystore.
 * - Sem biometria: o salt fica num slot acessível só com aparelho desbloqueado.
 */

import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const SALT_ID = "solis_salt_v1";
const SALT_ID_BIO = "solis_salt_bio_v1";
const PREFS_ID = "solis_prefs_v1";
const COTACOES_ID = "solis_cotacoes_online_v1";

export type PreferenciaTema = "sistema" | "claro" | "escuro";
const TEMA_ID = "solis_tema_v1";

/** Fora do cofre: o tema precisa valer antes do desbloqueio. Padrão: seguir o celular. */
export async function lerTema(): Promise<PreferenciaTema> {
  const v = await SecureStore.getItemAsync(TEMA_ID);
  return v === "claro" || v === "escuro" ? v : "sistema";
}

export async function salvarTema(tema: PreferenciaTema): Promise<void> {
  if (tema === "sistema") await SecureStore.deleteItemAsync(TEMA_ID);
  else await SecureStore.setItemAsync(TEMA_ID, tema);
}

const PRIVACIDADE_ID = "solis_privacidade_v1";

/** Modo privacidade da tela inicial (valores escondidos). Fora do cofre, só um liga/desliga. */
export async function lerPrivacidade(): Promise<boolean> {
  return (await SecureStore.getItemAsync(PRIVACIDADE_ID)) === "1";
}

export async function salvarPrivacidade(ativo: boolean): Promise<void> {
  if (ativo) await SecureStore.setItemAsync(PRIVACIDADE_ID, "1");
  else await SecureStore.deleteItemAsync(PRIVACIDADE_ID);
}

/** Cotações online (envia só códigos de ativos à brapi.dev). Ligado por padrão (decisão de 26/11/2026); desligar em Mais. */
export async function lerConsentimentoCotacoes(): Promise<boolean> {
  return (await SecureStore.getItemAsync(COTACOES_ID)) !== "0";
}

export async function salvarConsentimentoCotacoes(ativo: boolean): Promise<void> {
  await SecureStore.setItemAsync(COTACOES_ID, ativo ? "1" : "0");
}

const BRAPI_ID = "solis_brapi_v1";

/** Chave pessoal (grátis) da brapi.dev, para histórico de qualquer ativo. Fica só no SecureStore. */
export async function lerChaveBrapi(): Promise<string | null> {
  return (await SecureStore.getItemAsync(BRAPI_ID)) || null;
}

export async function salvarChaveBrapi(chave: string | null): Promise<void> {
  const v = chave?.trim();
  if (v) await SecureStore.setItemAsync(BRAPI_ID, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  else await SecureStore.deleteItemAsync(BRAPI_ID);
}

const COR_DESTAQUE_ID = "solis_cor_destaque_v1";
const IDIOMA_ID = "solis_idioma_v1";

/** Cor de destaque personalizada (id da paleta). Padrão: "solis" (Burning Flame). */
export async function lerCorDestaque(): Promise<string> {
  return (await SecureStore.getItemAsync(COR_DESTAQUE_ID)) || "solis";
}
export async function salvarCorDestaque(id: string): Promise<void> {
  await SecureStore.setItemAsync(COR_DESTAQUE_ID, id);
}

/** Idioma do app. Padrão: "pt-BR". */
export async function lerIdioma(): Promise<string> {
  return (await SecureStore.getItemAsync(IDIOMA_ID)) || "pt-BR";
}
export async function salvarIdioma(idioma: string): Promise<void> {
  await SecureStore.setItemAsync(IDIOMA_ID, idioma);
}

const FONTE_ID = "solis_fonte_v1";
/** Tamanho do texto escolhido em Aparência ("sm", "md", "lg" ou "xl"). Padrão: "md". */
export async function lerTamanhoFonte(): Promise<string> {
  return (await SecureStore.getItemAsync(FONTE_ID)) || "md";
}
export async function salvarTamanhoFonte(id: string): Promise<void> {
  await SecureStore.setItemAsync(FONTE_ID, id);
}

import type { KdfParams } from "./vault.js";
import { KDF_DEFAULTS } from "./vault.js";

export type Prefs = { biometriaAtiva: boolean; kdf: KdfParams };

/** Salva o salt no Keystore. Com biometria, exige autenticação biométrica para ler. */
export async function salvarSalt(salt: string, biometria: boolean, kdf: KdfParams = KDF_DEFAULTS): Promise<void> {
  if (biometria) {
    await SecureStore.setItemAsync(SALT_ID_BIO, salt, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      requireAuthentication: true,
      authenticationPrompt: "Desbloquear Solis",
    });
  } else {
    await SecureStore.setItemAsync(SALT_ID, salt, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  await SecureStore.setItemAsync(PREFS_ID, JSON.stringify({ biometriaAtiva: biometria, kdf }), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

/** Lê o salt do Keystore (aciona biometria se necessário). Retorna null se não configurado. */
export async function lerSalt(): Promise<string | null> {
  const prefs = await lerPrefs();
  const id = prefs?.biometriaAtiva ? SALT_ID_BIO : SALT_ID;
  return SecureStore.getItemAsync(id, {
    authenticationPrompt: "Desbloquear Solis",
  });
}

export async function lerPrefs(): Promise<Prefs | null> {
  const raw = await SecureStore.getItemAsync(PREFS_ID);
  if (!raw) return null;
  return JSON.parse(raw) as Prefs;
}

export async function biometriaAtiva(): Promise<boolean> {
  return !!(await lerPrefs())?.biometriaAtiva;
}

/** Liga ou desliga a biometria movendo o salt de slot. Se a pessoa cancelar a digital, nada muda. */
export async function definirBiometria(ativo: boolean): Promise<void> {
  const prefs = await lerPrefs();
  if (!!prefs?.biometriaAtiva === ativo) return;
  const salt = await lerSalt();
  if (!salt) throw new Error("Acesso ainda não configurado.");
  await salvarSalt(salt, ativo, prefs?.kdf);
  await SecureStore.deleteItemAsync(ativo ? SALT_ID : SALT_ID_BIO);
}

/** Tudo que o app guarda no cofre do Android e no armazenamento simples: chaves, preferências, tema, cor, idioma, Pluggy e brapi. */
export async function removerTudoLocal(): Promise<void> {
  await Promise.all([
    ...[SALT_ID, SALT_ID_BIO, PREFS_ID, COTACOES_ID, TEMA_ID, "solis_privacidade_v1", "solis_brapi_v1", "solis_cor_destaque_v1", "solis_idioma_v1", "solis_pluggy_v1", FONTE_ID]
      .map((id) => SecureStore.deleteItemAsync(id)),
    AsyncStorage.clear(),
  ]);
}

/** Remove salt e prefs (apagar tudo / redefinir senha). */
export async function removerChave(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(SALT_ID),
    SecureStore.deleteItemAsync(SALT_ID_BIO),
    SecureStore.deleteItemAsync(PREFS_ID),
    SecureStore.deleteItemAsync(COTACOES_ID),
    SecureStore.deleteItemAsync("solis_pluggy_v1"),
  ]);
}
