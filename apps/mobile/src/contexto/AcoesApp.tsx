import { createContext, useContext } from "react";

/** Ações que mexem no app inteiro. `apagouTudo` volta ao cadastro, como se o app tivesse acabado de ser instalado. */
type Acoes = { apagouTudo: () => void };

const AcoesCtx = createContext<Acoes>({ apagouTudo: () => {} });

export const AcoesAppProvider = AcoesCtx.Provider;
export const useAcoesApp = () => useContext(AcoesCtx);
