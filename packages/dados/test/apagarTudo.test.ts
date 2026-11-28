import { describe, it, expect, vi } from "vitest";

const arquivos = new Set<string>();
const seguro = new Map<string, string>();
const simples = new Map<string, string>();

vi.mock("expo-sqlite", () => ({ openDatabaseAsync: vi.fn() }));
vi.mock("expo-file-system/legacy", () => ({
  EncodingType: { Base64: "base64" },
  documentDirectory: "file:///doc/",
  cacheDirectory: "file:///cache/",
  getInfoAsync: vi.fn(async () => ({ exists: true, isDirectory: true })),
  readDirectoryAsync: vi.fn(async (dir: string) => [...arquivos].filter((a) => a.startsWith(dir)).map((a) => a.slice(dir.length).split("/")[0]!).filter((v, i, l) => l.indexOf(v) === i)),
  deleteAsync: vi.fn(async (caminho: string) => { for (const a of [...arquivos]) if (a === caminho || a.startsWith(`${caminho}/`)) arquivos.delete(a); }),
}));
vi.mock("expo-secure-store", () => ({
  setItemAsync: vi.fn(), getItemAsync: vi.fn(async (k: string) => seguro.get(k) ?? null),
  deleteItemAsync: vi.fn(async (k: string) => { seguro.delete(k); }),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "x",
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn(async () => { simples.clear(); }) },
}));

import { apagarTudo } from "../src/backup.js";

describe("apagarTudo", () => {
  it("apaga banco, foto, modelo, backups, chaves e preferências, e não deixa restos", async () => {
    ["file:///doc/SQLite/solis.db", "file:///doc/SQLite/solis.db-wal", "file:///doc/SQLite/solis.db-journal", "file:///doc/perfil-1.jpg", "file:///doc/solis-ai.gguf", "file:///cache/solis_backup_1.solis", "file:///cache/picker/extrato.ofx"]
      .forEach((a) => arquivos.add(a));
    ["solis_salt_v1", "solis_salt_bio_v1", "solis_prefs_v1", "solis_tema_v1", "solis_privacidade_v1", "solis_brapi_v1", "solis_cor_destaque_v1", "solis_idioma_v1", "solis_pluggy_v1", "solis_cotacoes_online_v1"]
      .forEach((k) => seguro.set(k, "x"));
    simples.set("tentativas_senha_errada", "3");

    const restos = await apagarTudo();

    expect(restos).toEqual([]);
    expect([...arquivos]).toEqual([]);
    expect([...seguro.keys()]).toEqual([]);
    expect([...simples.keys()]).toEqual([]);
  });
});
