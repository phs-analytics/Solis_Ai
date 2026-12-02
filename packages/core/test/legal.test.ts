import { describe, expect, it } from "vitest";
import privacidadeMd from "../../../PRIVACY.md?raw";
import termosMd from "../../../TERMS.md?raw";
import { PRIVACIDADE, TERMOS } from "../src/legal.js";

const normalizar = (s: string) => s.replace(/\r\n/g, "\n");

describe("textos legais no app", () => {
  it("são iguais a PRIVACY.md e TERMS.md (se falhar: pnpm --filter @solis/core legal)", () => {
    expect(PRIVACIDADE).toBe(normalizar(privacidadeMd));
    expect(TERMOS).toBe(normalizar(termosMd));
  });
});
