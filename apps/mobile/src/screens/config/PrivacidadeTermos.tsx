/**
 * Política de privacidade e termos de uso, lidos de PRIVACY.md e TERMS.md (via @solis/core), sem internet.
 */
import React, { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { PRIVACIDADE, TERMOS } from "@solis/core";
import { SafeScreen } from "../../components/SafeScreen";
import { Texto as Text } from "../../components/Texto";
import { Tocavel } from "../../components/Tocavel";
import { tipo, useTema } from "../../theme";
import { Cabecalho } from "./kit";

type Bloco =
  | { t: "h2" | "h3" | "p" | "item" | "citacao"; texto: string }
  | { t: "linha"; chave: string; valor: string };

/** Tira a marcação de linha: **negrito**, `código` e [texto](link) viram texto simples. */
const limpar = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();

/** Markdown simples dos dois arquivos: títulos, listas, citações, tabelas de 2+ colunas e parágrafos. */
function blocos(md: string): Bloco[] {
  const saida: Bloco[] = [];
  let paragrafo: string[] = [];
  const fechar = () => { if (paragrafo.length) saida.push({ t: "p", texto: limpar(paragrafo.join(" ")) }); paragrafo = []; };
  for (const bruta of md.split("\n")) {
    const l = bruta.trim();
    if (!l || l.startsWith("# ") || /^\|?\s*:?-{3,}/.test(l)) { fechar(); continue; }
    if (l.startsWith("### ")) { fechar(); saida.push({ t: "h3", texto: limpar(l.slice(4)) }); }
    else if (l.startsWith("## ")) { fechar(); saida.push({ t: "h2", texto: limpar(l.slice(3)) }); }
    else if (/^[-*] /.test(l)) { fechar(); saida.push({ t: "item", texto: limpar(l.slice(2)) }); }
    else if (l.startsWith(">")) { fechar(); saida.push({ t: "citacao", texto: limpar(l.replace(/^>\s?/, "")) }); }
    else if (l.startsWith("|")) {
      fechar();
      const [chave = "", ...resto] = l.split("|").slice(1, -1).map(limpar);
      saida.push({ t: "linha", chave, valor: resto.join(" · ") });
    } else paragrafo.push(l);
  }
  fechar();
  return saida;
}

export function PrivacidadeTermos() {
  const c = useTema().cores;
  const [aba, setAba] = useState<"privacidade" | "termos">("privacidade");
  const conteudo = useMemo(() => blocos(aba === "privacidade" ? PRIVACIDADE : TERMOS), [aba]);

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <Cabecalho titulo="Privacidade e termos" sub="Seus dados ficam neste celular. Aqui estão as regras completas, sem precisar de internet." />

        <View style={{ flexDirection: "row", gap: 8, marginTop: 16, marginBottom: 8 }} accessibilityRole="tablist">
          {(["privacidade", "termos"] as const).map((id) => {
            const on = aba === id;
            return (
              <Tocavel key={id} onPress={() => setAba(id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ flex: 1, minHeight: 44, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center",
                  borderColor: on ? c.primario : c.borda, backgroundColor: on ? c.primario : c.superficie }}>
                <Text style={{ ...tipo.corpo(14, "semibold"), color: on ? c.sobrePrimario : c.texto }}>{id === "privacidade" ? "Privacidade" : "Termos de uso"}</Text>
              </Tocavel>
            );
          })}
        </View>

        {conteudo.map((b, i) => {
          switch (b.t) {
            case "h2": return <Text key={i} style={{ ...tipo.display(18), color: c.texto, marginTop: 22 }} accessibilityRole="header">{b.texto}</Text>;
            case "h3": return <Text key={i} style={{ ...tipo.corpo(15, "semibold"), color: c.texto, marginTop: 14 }} accessibilityRole="header">{b.texto}</Text>;
            case "item": return (
              <View key={i} style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                <Text style={{ ...tipo.corpo(14), color: c.primario }}>•</Text>
                <Text style={{ ...tipo.corpo(14), color: c.texto, flex: 1 }}>{b.texto}</Text>
              </View>
            );
            case "citacao": return <Text key={i} style={{ ...tipo.corpo(14), color: c.textoSuave, marginTop: 8, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: c.primario }}>{b.texto}</Text>;
            case "linha": return (
              <View key={i} style={{ marginTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: c.borda }}>
                <Text style={{ ...tipo.corpo(14, "semibold"), color: c.texto }}>{b.chave}</Text>
                {!!b.valor && <Text style={{ ...tipo.corpo(13), color: c.textoSuave, marginTop: 2 }}>{b.valor}</Text>}
              </View>
            );
            default: return <Text key={i} style={{ ...tipo.corpo(14), color: c.texto, marginTop: 10, lineHeight: 21 }}>{b.texto}</Text>;
          }
        })}
      </ScrollView>
    </SafeScreen>
  );
}
