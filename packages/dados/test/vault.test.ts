/**
 * Autoteste do cofre: verifica que o banco abre com a senha certa
 * e rejeita a senha errada.
 *
 * Roda no CI com emulador Android (expo-sqlite precisa do ambiente nativo).
 * Em ambiente Node puro os mocks abaixo evitam erro de importação.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks das dependências nativas ──────────────────────────────────────────
vi.mock("expo-sqlite", () => ({
  openDatabaseAsync: vi.fn(),
}));
vi.mock("expo-file-system", () => ({
  documentDirectory: "/data/",
  cacheDirectory: "/cache/",
  deleteAsync: vi.fn(),
  copyAsync: vi.fn(),
}));
vi.mock("expo-secure-store", () => ({
  setItemAsync: vi.fn(),
  getItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WHEN_UNLOCKED_THIS_DEVICE_ONLY",
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));

import * as SQLite from "expo-sqlite";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { abrirBanco, conferirSenhaComLimite, esperaDesbloqueio, estadoTrocaSenha, fecharBanco, registrarTentativaErrada, resetarTentativas, trocarSenha } from "../src/vault.js";

describe("vault", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("abre o banco com senha correta", async () => {
    const execAsync = vi.fn().mockResolvedValue(undefined);
    const closeAsync = vi.fn().mockResolvedValue(undefined);
    const getAllAsync = vi.fn().mockResolvedValue({ rows: [] });

    vi.mocked(SQLite.openDatabaseAsync).mockResolvedValue({
      execAsync,
      closeAsync,
      getAllAsync,
    } as unknown as SQLite.SQLiteDatabase);

    const banco = await abrirBanco("senha_certa_12345");
    expect(banco).toBeDefined();
    // Deve ter aplicado o PRAGMA key
    expect(execAsync).toHaveBeenCalledWith(expect.stringContaining("PRAGMA key"));
    await fecharBanco();
  });

  it("lança erro quando SELECT falha (senha errada simulada)", async () => {
    const execAsync = vi
      .fn()
      .mockResolvedValueOnce(undefined) // PRAGMA key ok
      .mockRejectedValueOnce(new Error("file is not a database")); // banco rejeita

    vi.mocked(SQLite.openDatabaseAsync).mockResolvedValue({
      execAsync,
      closeAsync: vi.fn(),
      getAllAsync: vi.fn(),
    } as unknown as SQLite.SQLiteDatabase);

    await expect(abrirBanco("senha_errada")).rejects.toThrow("file is not a database");
    await fecharBanco();
  });

  describe("trocarSenha", () => {
    /** Banco de mentira: cada conexão guarda a chave que recebeu; o SELECT só passa com a chave real. */
    function bancoFalso(chaveReal: { v: string }, rekeys: string[]) {
      vi.mocked(SQLite.openDatabaseAsync).mockImplementation(async () => {
        let chave = "";
        return {
          execAsync: vi.fn(async (sql: string) => {
            const key = /PRAGMA key = '(.*)'/.exec(sql); if (key) chave = key[1]!;
            const re = /PRAGMA rekey = '(.*)'/.exec(sql); if (re) { chaveReal.v = re[1]!; rekeys.push(re[1]!); }
            if (sql.startsWith("SELECT") && chave !== chaveReal.v) throw new Error("file is not a database");
          }),
          closeAsync: vi.fn().mockResolvedValue(undefined),
        } as unknown as SQLite.SQLiteDatabase;
      });
    }

    it("recifra com a nova senha quando a atual confere", async () => {
      const real = { v: "Antiga#2026abc" }, rekeys: string[] = [];
      bancoFalso(real, rekeys);
      await abrirBanco("Antiga#2026abc");
      await trocarSenha("Antiga#2026abc", "Nova!Senha2027x");
      expect(real.v).toBe("Nova!Senha2027x");
      expect(rekeys).toEqual(["Nova!Senha2027x"]);
      await fecharBanco();
    });

    it("com a senha atual errada, lança erro e não recifra nada", async () => {
      const real = { v: "Antiga#2026abc" }, rekeys: string[] = [];
      bancoFalso(real, rekeys);
      await abrirBanco("Antiga#2026abc");
      await expect(trocarSenha("errada", "Nova!Senha2027x")).rejects.toThrow("não confere");
      expect(rekeys).toEqual([]);
      expect(real.v).toBe("Antiga#2026abc");
      await fecharBanco();
    });

    it("aspas na senha são escapadas", async () => {
      const real = { v: "Antiga#2026abc" }, rekeys: string[] = [];
      bancoFalso(real, rekeys);
      await abrirBanco("Antiga#2026abc");
      await trocarSenha("Antiga#2026abc", "Nova'Senha2027x");
      expect(rekeys).toEqual(["Nova''Senha2027x"]);
      await fecharBanco();
    });

    describe("erros na senha atual", () => {
      let store: Map<string, string>;
      beforeEach(() => {
        store = new Map();
        vi.mocked(AsyncStorage.getItem).mockImplementation(async (k: string) => store.get(k) ?? null);
        vi.mocked(AsyncStorage.setItem).mockImplementation(async (k: string, v: string) => { store.set(k, v); });
        vi.mocked(AsyncStorage.removeItem).mockImplementation(async (k: string) => { store.delete(k); });
      });

      it("5 erros seguidos bloqueiam a troca, mesmo com a senha certa, e não recifram nada", async () => {
        const real = { v: "Antiga#2026abc" }, rekeys: string[] = [];
        bancoFalso(real, rekeys);
        await abrirBanco("Antiga#2026abc");
        for (let i = 1; i <= 5; i++) {
          await expect(trocarSenha("errada", "Nova!Senha2027x")).rejects.toThrow("não confere");
        }
        expect((await estadoTrocaSenha()).erros).toBe(5);
        await expect(trocarSenha("Antiga#2026abc", "Nova!Senha2027x")).rejects.toThrow("Tente de novo em 1 min");
        expect(rekeys).toEqual([]);
        expect(real.v).toBe("Antiga#2026abc");
        await fecharBanco();
      });

      it("uma senha certa zera os erros anteriores", async () => {
        const real = { v: "Antiga#2026abc" }, rekeys: string[] = [];
        bancoFalso(real, rekeys);
        await abrirBanco("Antiga#2026abc");
        await expect(trocarSenha("errada", "Nova!Senha2027x")).rejects.toThrow("não confere");
        await trocarSenha("Antiga#2026abc", "Nova!Senha2027x");
        expect((await estadoTrocaSenha()).erros).toBe(0);
        await fecharBanco();
      });
    });
  });
});

describe("esperas e conferência de senha com o app aberto", () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.mocked(AsyncStorage.getItem).mockImplementation(async (k: string) => store.get(k) ?? null);
    vi.mocked(AsyncStorage.setItem).mockImplementation(async (k: string, v: string) => { store.set(k, v); });
    vi.mocked(AsyncStorage.removeItem).mockImplementation(async (k: string) => { store.delete(k); });
  });

  it("desbloqueio: sem espera até o 2º erro, 1 min no 3º, 5 min no 4º, e zerar limpa tudo", async () => {
    await registrarTentativaErrada(); await registrarTentativaErrada();
    expect(await esperaDesbloqueio()).toBe(0);
    await registrarTentativaErrada();
    const tres = await esperaDesbloqueio();
    expect(tres).toBeGreaterThan(55_000); expect(tres).toBeLessThanOrEqual(60_000);
    await registrarTentativaErrada();
    expect(await esperaDesbloqueio()).toBeGreaterThan(4 * 60_000);
    await resetarTentativas();
    expect(await esperaDesbloqueio()).toBe(0);
    expect(store.size).toBe(0);
  });

  it("apagar tudo e exportar usam a mesma contagem da troca de senha", async () => {
    vi.mocked(SQLite.openDatabaseAsync).mockImplementation(async () => {
      let chave = "";
      return {
        execAsync: vi.fn(async (sql: string) => {
          const key = /PRAGMA key = '(.*)'/.exec(sql); if (key) chave = key[1]!;
          if (sql.startsWith("SELECT") && chave !== "Certa#2026abcd") throw new Error("file is not a database");
        }),
        closeAsync: vi.fn().mockResolvedValue(undefined),
      } as unknown as SQLite.SQLiteDatabase;
    });
    for (let i = 0; i < 5; i++) await expect(conferirSenhaComLimite("errada")).rejects.toThrow("não confere");
    await expect(conferirSenhaComLimite("Certa#2026abcd")).rejects.toThrow("Tente de novo em 1 min");
    store.clear();
    await expect(conferirSenhaComLimite("Certa#2026abcd")).resolves.toBeUndefined();
  });
});
