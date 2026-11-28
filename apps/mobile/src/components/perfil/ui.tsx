import React from "react";
import { StyleSheet, View, type KeyboardTypeOptions } from "react-native";
import { Texto as Text, Entrada as TextInput } from "../Texto";
import { Tocavel } from "../Tocavel";
import { tipo, useTema } from "../../theme";
import type { Opcao } from "../../perfil/opcoes";

/** Título de seção com ação opcional à direita (ex.: "+ Adicionar"). */
export function Secao({ titulo, acao, children }: { titulo: string; acao?: { texto: string; onPress: () => void }; children: React.ReactNode }) {
  const c = useTema().cores;
  return (
    <View style={{ marginTop: 28 }}>
      <View style={s.secaoCab}>
        <Text style={{ ...tipo.display(19), color: c.texto }} accessibilityRole="header">{titulo}</Text>
        {acao && (
          <Tocavel onPress={acao.onPress} style={s.secaoAcao} accessibilityRole="button" accessibilityLabel={acao.texto}>
            <Text style={{ ...tipo.corpo(13, "semibold"), color: c.primario }}>{acao.texto}</Text>
          </Tocavel>
        )}
      </View>
      {children}
    </View>
  );
}

export function Chips({ opcoes, sel, aoTocar, unico }: { opcoes: Opcao[]; sel: string[]; aoTocar: (v: string) => void; unico?: boolean }) {
  const c = useTema().cores;
  return (
    <View style={s.chips} accessibilityRole={unico ? "radiogroup" : undefined}>
      {opcoes.map((o) => {
        const on = sel.includes(o.v);
        return (
          <Tocavel key={o.v} onPress={() => aoTocar(o.v)} accessibilityRole={unico ? "radio" : "checkbox"} accessibilityState={{ checked: on }}
            style={[s.chip, { backgroundColor: on ? c.primarioSuave : c.superficie, borderColor: on ? c.primario : c.borda }]}>
            <Text style={{ ...tipo.corpo(14, on ? "semibold" : "medium"), color: on ? c.primario : c.texto }}>{o.t}</Text>
          </Tocavel>
        );
      })}
    </View>
  );
}

export function Campo({ rotulo, valor, aoMudar, dica, teclado, erro, autoCapitalize, maxLength }: {
  rotulo: string; valor: string; aoMudar: (t: string) => void; dica?: string; teclado?: KeyboardTypeOptions; erro?: string;
  autoCapitalize?: "none" | "words" | "sentences"; maxLength?: number;
}) {
  const c = useTema().cores;
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ ...tipo.corpo(13, "semibold"), color: c.textoSuave, marginBottom: 6 }}>{rotulo}</Text>
      <TextInput value={valor} onChangeText={aoMudar} placeholder={dica} placeholderTextColor={c.textoSuave} keyboardType={teclado}
        autoCapitalize={autoCapitalize} maxLength={maxLength} accessibilityLabel={rotulo}
        style={[s.campo, { color: c.texto, backgroundColor: c.fundo, borderColor: erro ? c.erro : c.borda }]} />
      {erro ? <Text style={{ ...tipo.corpo(12), color: c.erro, marginTop: 6 }} accessibilityLiveRegion="polite">{erro}</Text> : null}
    </View>
  );
}

export function Pergunta({ texto, ajuda }: { texto: string; ajuda?: string }) {
  const c = useTema().cores;
  return (
    <View style={{ marginTop: 20, marginBottom: 10 }}>
      <Text style={{ ...tipo.corpo(15, "semibold"), color: c.texto }}>{texto}</Text>
      {ajuda ? <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 2 }}>{ajuda}</Text> : null}
    </View>
  );
}

/** Botão secundário em pílula (contorno). `perigo` usa a cor de erro. */
export function BotaoLinha({ texto, onPress, perigo, desativado }: { texto: string; onPress: () => void; perigo?: boolean; desativado?: boolean }) {
  const c = useTema().cores, cor = perigo ? c.erro : c.texto;
  return (
    <Tocavel onPress={onPress} disabled={desativado} accessibilityRole="button" accessibilityState={{ disabled: !!desativado }}
      style={[s.linha, { borderColor: perigo ? c.erro : c.borda, opacity: desativado ? 0.45 : 1 }]}>
      <Text style={{ ...tipo.corpo(14, "semibold"), color: cor }}>{texto}</Text>
    </Tocavel>
  );
}

const s = StyleSheet.create({
  secaoCab: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12, minHeight: 32 },
  secaoAcao: { minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, justifyContent: "center" },
  campo: { minHeight: 50, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 14, fontSize: 16 },
  linha: { minHeight: 48, borderRadius: 999, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
});
