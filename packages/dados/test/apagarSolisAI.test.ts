import { describe, it, expect, vi } from "vitest";

vi.mock("expo-sqlite", () => ({ openDatabaseAsync: vi.fn() }));
vi.mock("expo-file-system/legacy", () => ({ documentDirectory: "file:///doc/", cacheDirectory: "file:///cache/", EncodingType: { Base64: "base64" } }));
vi.mock("expo-secure-store", () => ({ setItemAsync: vi.fn(), getItemAsync: vi.fn(), deleteItemAsync: vi.fn(), WHEN_UNLOCKED_THIS_DEVICE_ONLY: "x" }));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() } }));

import { apagarDadosSolisAI } from "../src/ia/apagar.js";

describe("apagarDadosSolisAI", () => {
  it("apaga só as chaves da Solis AI e deixa perfil e o resto", async () => {
    const linhas = new Map([["solis_chat_historico", "x"], ["solis_relatorio_semana", "x"], ["solis_memoria_em", "x"], ["juros_bcb_v1", "x"], ["noticias_dividas_v1", "x"], ["perfil_v1", "x"], ["mercado_favoritos", "x"]]);
    const banco = { runAsync: vi.fn(async (sql: string, params: string[]) => { expect(sql).toMatch(/^DELETE FROM configuracoes WHERE chave IN/); params.forEach((p) => linhas.delete(p)); }) };
    await apagarDadosSolisAI(banco as never);
    expect([...linhas.keys()].sort()).toEqual(["mercado_favoritos", "perfil_v1"]);
  });
});
