/**
 * Contexto global da cor de destaque escolhida pelo usuário.
 * Padrão: Burning Flame (#FFB162 escuro / #EF6C00 claro) — identidade Solis.
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useColorScheme } from "react-native";
import { lerCorDestaque, salvarCorDestaque, lerIdioma, salvarIdioma } from "@solis/dados";

export type CorDestaqueId = "solis" | "lima" | "ciano" | "celeste" | "rosa" | "laranja" | "violeta";

export type InfoCor = {
  id: CorDestaqueId;
  nome: string;
  hex: string;      // cor principal (escuro / vibrante)
  hexClaro: string; // variante para tema claro (mais escura para contraste)
  sobre: string;    // cor do texto sobre a cor de destaque
};

function luminancia(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
export const sobreCor = (hex: string) => (luminancia(hex) > 0.35 ? "#1B2632" : "#FFFFFF");

export const CORES_DESTAQUE: InfoCor[] = [
  { id: "solis",    nome: "Amarelo Solis", hex: "#FFB162", hexClaro: "#EF6C00", sobre: "#1B2632" },
  { id: "lima",     nome: "Verde Lima",    hex: "#8CD83B", hexClaro: "#3E9B2F", sobre: "#1B2632" },
  { id: "ciano",    nome: "Azul Ciano",    hex: "#29C5D6", hexClaro: "#0E9AAE", sobre: "#FFFFFF" },
  { id: "celeste",  nome: "Azul Celeste",  hex: "#4B8DF8", hexClaro: "#2F6BEB", sobre: "#FFFFFF" },
  { id: "rosa",     nome: "Rosa Choque",   hex: "#F46B9B", hexClaro: "#E5386F", sobre: "#FFFFFF" },
  { id: "laranja",  nome: "Laranja Fogo",  hex: "#F25C2A", hexClaro: "#E8420F", sobre: "#FFFFFF" },
  { id: "violeta",  nome: "Roxo Violeta",  hex: "#7C5DFA", hexClaro: "#6D4CF2", sobre: "#FFFFFF" },
];

type AccentCtx = {
  corId: CorDestaqueId;
  corInfo: InfoCor;
  /** cor primária adaptada ao tema atual */
  primario: string;
  sobrePrimario: string;
  idioma: string;
  setCorId: (id: CorDestaqueId) => void;
  setIdioma: (idioma: string) => void;
};

const ctx = createContext<AccentCtx>({
  corId: "solis",
  corInfo: CORES_DESTAQUE[0]!,
  primario: "#EF6C00",
  sobrePrimario: "#FFFFFF",
  idioma: "pt-BR",
  setCorId: () => {},
  setIdioma: () => {},
});

export const useAccent = () => useContext(ctx);

export function AccentProvider({ children }: { children: React.ReactNode }) {
  const [corId, setCorIdState] = useState<CorDestaqueId>("solis");
  const [idioma, setIdiomaState] = useState("pt-BR");
  const esquema = useColorScheme();

  useEffect(() => {
    lerCorDestaque().then((id) => setCorIdState(id as CorDestaqueId)).catch(() => {});
    lerIdioma().then(setIdiomaState).catch(() => {});
  }, []);

  const setCorId = useCallback((id: CorDestaqueId) => {
    setCorIdState(id);
    salvarCorDestaque(id).catch(() => {});
  }, []);

  const setIdioma = useCallback((lang: string) => {
    setIdiomaState(lang);
    salvarIdioma(lang).catch(() => {});
  }, []);

  const corInfo = CORES_DESTAQUE.find((c) => c.id === corId) ?? CORES_DESTAQUE[0]!;
  const primario = esquema === "dark" ? corInfo.hex : corInfo.hexClaro;
  const sobrePrimario = sobreCor(primario);

  return (
    <ctx.Provider value={{ corId, corInfo, primario, sobrePrimario, idioma, setCorId, setIdioma }}>
      {children}
    </ctx.Provider>
  );
}
