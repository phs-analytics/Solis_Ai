import React, { createContext, useContext, useState } from "react";

/** Olho de esconder valores: o mesmo estado vale para a Início e o Perfil. */
const ctx = createContext<{ oculto: boolean; setOculto: React.Dispatch<React.SetStateAction<boolean>> }>({ oculto: false, setOculto: () => {} });

export function OcultoProvider({ children }: { children: React.ReactNode }) {
  const [oculto, setOculto] = useState(false);
  return <ctx.Provider value={{ oculto, setOculto }}>{children}</ctx.Provider>;
}

export const useOculto = () => useContext(ctx);
