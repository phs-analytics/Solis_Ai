import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { lerTamanhoFonte, salvarTamanhoFonte } from "@solis/dados";

/** Multiplicador aplicado a todo texto do app (componente Texto), por cima da escala do Android. */
export const ESCALAS_FONTE = { sm: 0.9, md: 1, lg: 1.12, xl: 1.25 } as const;
export type IdFonte = keyof typeof ESCALAS_FONTE;

const ehId = (v: string): v is IdFonte => v in ESCALAS_FONTE;

type Valor = { id: IdFonte; escala: number; definir: (id: IdFonte) => void };
const Ctx = createContext<Valor>({ id: "md", escala: 1, definir: () => {} });

export function EscalaFonteProvider({ children }: { children: React.ReactNode }) {
  const [id, setId] = useState<IdFonte>("md");
  useEffect(() => { lerTamanhoFonte().then((v) => { if (ehId(v)) setId(v); }).catch(() => {}); }, []);
  const definir = useCallback((novo: IdFonte) => { setId(novo); salvarTamanhoFonte(novo).catch(() => {}); }, []);
  const valor = useMemo(() => ({ id, escala: ESCALAS_FONTE[id], definir }), [id, definir]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export const useEscalaFonte = () => useContext(Ctx);
