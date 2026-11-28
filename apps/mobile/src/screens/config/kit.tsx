/** Peças das telas de Dados e segurança (Importar, Exportar, Segurança do cofre): mesmo visual das outras telas de Mais. */
import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Texto as Text, Entrada } from "../../components/Texto";
import { Icone, type NomeIcone } from "../../components/Icone";
import { Tocavel } from "../../components/Tocavel";
import { tipo, useTema } from "../../theme";

export function Cabecalho({ titulo, sub }: { titulo: string; sub: string }) {
  const c = useTema().cores;
  return (
    <View style={{ paddingTop: 20, paddingBottom: 4 }}>
      <Text style={{ ...tipo.display(22), color: c.texto, marginBottom: 4 }} accessibilityRole="header">{titulo}</Text>
      <Text style={[{ fontSize: 13, lineHeight: 19 }, { color: c.textoSuave }]}>{sub}</Text>
    </View>
  );
}

export function SecaoTitulo({ titulo }: { titulo: string }) {
  const c = useTema().cores;
  return <Text style={{ color: c.textoSuave, fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 8, marginTop: 24 }}>{titulo}</Text>;
}

/** Cartão com divisórias entre os filhos, como os grupos de Mais. */
export function Cartao({ children, realce, semRecuo }: { children: React.ReactNode; realce?: boolean; semRecuo?: boolean }) {
  const c = useTema().cores;
  const filhos = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[k.cartao, { backgroundColor: c.superficie, borderColor: realce ? c.primario : c.borda }]}>
      {filhos.map((f, i) => (
        <View key={i}>
          {f}
          {i < filhos.length - 1 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.borda, marginLeft: semRecuo ? 14 : 62 }} />}
        </View>
      ))}
    </View>
  );
}

export function Linha({ icone, titulo, desc, cor, direita, aoTocar, rotulo }: {
  icone: NomeIcone; titulo: string; desc?: string; cor?: string; direita?: React.ReactNode; aoTocar?: () => void; rotulo?: string;
}) {
  const c = useTema().cores;
  const cc = cor ?? c.primario;
  const corpo = (
    <>
      <View style={[k.icone, { backgroundColor: `${cc}22` }]}><Icone nome={icone} tamanho={18} cor={cc} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ ...tipo.corpo(15, "semibold"), color: c.texto }}>{titulo}</Text>
        {!!desc && <Text style={{ fontSize: 12, lineHeight: 17, color: c.textoSuave, marginTop: 1 }}>{desc}</Text>}
      </View>
      {direita ?? (aoTocar ? <Text style={{ color: c.textoSuave, fontSize: 18 }}>›</Text> : null)}
    </>
  );
  return aoTocar
    ? <Tocavel onPress={aoTocar} style={k.linha} accessibilityRole="button" accessibilityLabel={rotulo ?? titulo}>{corpo}</Tocavel>
    : <View style={k.linha}>{corpo}</View>;
}

export function Aviso({ texto, tom = "aviso" }: { texto: string; tom?: "aviso" | "info" | "erro" | "ok" }) {
  const c = useTema().cores;
  const cor = tom === "erro" ? c.erro : tom === "ok" ? c.sucesso : tom === "info" ? c.primario : c.aviso;
  return (
    <View style={[k.aviso, { backgroundColor: `${cor}18`, borderColor: `${cor}55` }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icone nome={tom === "ok" ? "check-circle" : tom === "info" ? "interrogation" : "triangle-warning"} tamanho={15} cor={cor} />
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 19, color: c.texto }}>{texto}</Text>
    </View>
  );
}

export function BotaoPrincipal({ texto, aoTocar, desativado, carregando, secundario, perigo }: {
  texto: string; aoTocar: () => void; desativado?: boolean; carregando?: boolean; secundario?: boolean; perigo?: boolean;
}) {
  const c = useTema().cores;
  const off = !!desativado || !!carregando;
  const fundo = secundario ? c.superficie : perigo ? c.erro : c.primario;
  const letra = secundario ? c.texto : perigo ? "#FFFFFF" : c.sobrePrimario;
  return (
    <Tocavel onPress={() => { if (!off) aoTocar(); }} style={[k.botao, { backgroundColor: fundo, borderColor: secundario ? c.borda : fundo, opacity: desativado ? 0.45 : 1 }]}
      accessibilityRole="button" accessibilityLabel={texto} accessibilityState={{ disabled: off, busy: !!carregando }}>
      {carregando ? <ActivityIndicator color={letra} /> : <Text style={{ ...tipo.botao(16), color: letra }}>{texto}</Text>}
    </Tocavel>
  );
}

/** Campo de senha com olho para mostrar/esconder. */
export function CampoSenha({ rotulo, valor, aoMudar, nova, erro }: { rotulo: string; valor: string; aoMudar: (t: string) => void; nova?: boolean; erro?: string }) {
  const c = useTema().cores;
  const [ver, setVer] = useState(false);
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={{ fontSize: 12, fontWeight: "600", color: c.textoSuave, marginBottom: 6 }}>{rotulo}</Text>
      <View style={[k.campo, { borderColor: erro ? c.erro : c.borda, backgroundColor: c.fundo }]}>
        <Entrada value={valor} onChangeText={aoMudar} secureTextEntry={!ver} autoCapitalize="none" autoCorrect={false}
          autoComplete={nova ? "new-password" : "current-password"} accessibilityLabel={rotulo}
          style={{ flex: 1, color: c.texto, fontSize: 15, paddingVertical: 0, minHeight: 48 }} placeholderTextColor={c.textoSuave} />
        <Tocavel onPress={() => setVer((x) => !x)} style={k.olho} accessibilityRole="button" accessibilityLabel={ver ? "Esconder senha" : "Mostrar senha"}>
          <Icone nome={ver ? "eye-crossed" : "eye"} tamanho={18} cor={c.primario} />
        </Tocavel>
      </View>
      {!!erro && <Text style={{ fontSize: 12, color: c.erro, marginTop: 4 }}>{erro}</Text>}
    </View>
  );
}

const k = StyleSheet.create({
  cartao: { borderRadius: 18, borderWidth: 1, overflow: "hidden" },
  linha: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  icone: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  aviso: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, marginTop: 14 },
  botao: { minHeight: 52, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 22 },
  campo: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 14, paddingLeft: 14 },
  olho: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
});
