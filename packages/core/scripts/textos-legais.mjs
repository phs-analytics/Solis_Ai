// Copia PRIVACY.md e TERMS.md da raiz para src/legal.ts, para o app mostrar os textos sem internet.
// Rodar depois de mudar qualquer um dos dois: `pnpm --filter @solis/core legal`. O teste legal.test.ts acusa se esquecer.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const raiz = (f) => fileURLToPath(new URL(`../../../${f}`, import.meta.url));
const ler = (f) => readFileSync(raiz(f), "utf8").replace(/\r\n/g, "\n");

const saida = `// Gerado por scripts/textos-legais.mjs a partir de PRIVACY.md e TERMS.md. Não editar à mão.
export const PRIVACIDADE = ${JSON.stringify(ler("PRIVACY.md"))};
export const TERMOS = ${JSON.stringify(ler("TERMS.md"))};
`;
writeFileSync(fileURLToPath(new URL("../src/legal.ts", import.meta.url)), saida);
