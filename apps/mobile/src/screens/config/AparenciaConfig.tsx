/**
 * Sub-tela: Aparência — cor de destaque + modo de tema com live preview.
 */
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useColorScheme } from "react-native";
import { SafeScreen } from "../../components/SafeScreen";
import { Texto as Text } from "../../components/Texto";
import { useTema, aplicarPreferenciaTema, temaClaro, temaEscuro } from "../../theme";
import { useEscalaFonte, type IdFonte } from "../../contexto/EscalaFonte";
import type { PreferenciaTema } from "@solis/dados";
import { salvarTema } from "@solis/dados";
import { useAccent, CORES_DESTAQUE, type CorDestaqueId } from "../../contexto/AccentContext";
import { BarraAlteracoesPendentes } from "../../components/BarraAlteracoesPendentes";


const OPCOES_TEMA: Array<{ id: PreferenciaTema; rotulo: string }> = [
  { id: "sistema", rotulo: "Sistema" },
  { id: "claro",   rotulo: "Claro" },
  { id: "escuro",  rotulo: "Escuro" },
];

const OPCOES_FONTE = [
  { id: "sm",  rotulo: "Aa", label: "Pequeno",    tam: 11 },
  { id: "md",  rotulo: "Aa", label: "Padrão",     tam: 13 },
  { id: "lg",  rotulo: "Aa", label: "Grande",     tam: 15 },
  { id: "xl",  rotulo: "Aa", label: "Extra gr.",  tam: 18 },
];

/** Miniatura esquemática de celular para o seletor de tema */
function MiniaturaPhone({ escuro, misto }: { escuro: boolean; misto?: boolean }) {
  const bg = misto ? undefined : escuro ? "#1B2632" : "#F6F2EA";
  const accent = misto ? "#FFB162" : escuro ? "#FFB162" : "#EF6C00";
  return (
    <View style={[mt.phone, { overflow: "hidden" }]}>
      {/* fundo — metade clara/metade escura para "sistema" */}
      {misto ? (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#F6F2EA", width: "50%" }]} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#1B2632", left: "50%" }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: bg }]} />
      )}
      {/* notch */}
      <View style={[mt.notch, { backgroundColor: misto ? "#F6F2EA" : bg }]}>
        <View style={mt.pil} />
      </View>
      {/* conteúdo fake */}
      <View style={{ marginTop: 14, paddingHorizontal: 6, gap: 4 }}>
        <View style={[mt.linha, { width: "60%", backgroundColor: accent }]} />
        <View style={[mt.linha, { width: "80%", backgroundColor: escuro || misto ? "#2C3B4D" : "#E4DDCF" }]} />
        <View style={[mt.linha, { width: "45%", backgroundColor: escuro || misto ? "#2C3B4D" : "#E4DDCF" }]} />
        <View style={[mt.card, { backgroundColor: escuro || misto ? "#17171E" : "#FFFFFF" }]}>
          <View style={[mt.linhaSm, { backgroundColor: accent }]} />
          <View style={[mt.linhaSm, { width: "70%", backgroundColor: escuro || misto ? "#3A4B5F" : "#C9C1B1" }]} />
        </View>
      </View>
    </View>
  );
}

/** Mini-preview ao vivo de um cartão e um balão do chat com a cor escolhida */
function LivePreview({ primario, sobrePrimario, temaLocal }: { primario: string; sobrePrimario: string; temaLocal: "claro" | "escuro" }) {
  const cores = temaLocal === "escuro" ? temaEscuro.cores : temaClaro.cores;
  return (
    <View style={[lp.container, { backgroundColor: cores.fundo }]}>
      {/* card saldo */}
      <View style={[lp.card, { backgroundColor: cores.superficie, borderColor: cores.borda }]}>
        <View style={[lp.dot, { backgroundColor: primario }]} />
        <View style={{ gap: 3, flex: 1 }}>
          <View style={[lp.bar, { width: "60%", backgroundColor: primario }]} />
          <View style={[lp.bar, { width: "80%", backgroundColor: cores.borda }]} />
        </View>
      </View>
      {/* balão chat */}
      <View style={lp.baloes}>
        <View style={[lp.balao, { backgroundColor: primario, alignSelf: "flex-end" }]}>
          <View style={[lp.bar, { width: 60, backgroundColor: sobrePrimario, opacity: 0.8 }]} />
        </View>
        <View style={[lp.balao, { backgroundColor: cores.superficie, borderColor: cores.borda, borderWidth: 1, alignSelf: "flex-start" }]}>
          <View style={[lp.bar, { width: 80, backgroundColor: cores.borda }]} />
          <View style={[lp.bar, { width: 50, backgroundColor: cores.borda }]} />
        </View>
      </View>
      <Text style={{ color: primario, fontSize: 10, fontWeight: "700", textAlign: "center", marginTop: 2 }}>Pré-visualização</Text>
    </View>
  );
}

export function AparenciaConfig() {
  const tema = useTema();
  const c = tema.cores;
  const esquema = useColorScheme();
  const { corId, setCorId, primario, sobrePrimario } = useAccent();

  const [temaEscolhido, setTemaEscolhido] = useState<PreferenciaTema>("sistema");
  const [pendenteCor, setPendenteCor] = useState<CorDestaqueId>(corId);
  const [pendenteTema, setPendenteTema] = useState<PreferenciaTema>(temaEscolhido);
  const fonte = useEscalaFonte();
  const [fonteId, setFonteId] = useState<IdFonte>(fonte.id);

  // Conta alterações pendentes
  const alteracoes = [
    pendenteCor !== corId ? 1 : 0,
    pendenteTema !== temaEscolhido ? 1 : 0,
    fonteId !== fonte.id ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const temaLocal = esquema === "dark" ? "escuro" : "claro";
  const corPreview = CORES_DESTAQUE.find((x) => x.id === pendenteCor)!;
  const primarioPreview = temaLocal === "escuro" ? corPreview.hex : corPreview.hexClaro;

  function aplicar() {
    setCorId(pendenteCor);
    if (pendenteTema !== temaEscolhido) {
      setTemaEscolhido(pendenteTema);
      aplicarPreferenciaTema(pendenteTema);
      salvarTema(pendenteTema).catch(() => {});
    }
    if (fonteId !== fonte.id) fonte.definir(fonteId);
  }

  function descartar() {
    setPendenteCor(corId);
    setPendenteTema(temaEscolhido);
    setFonteId(fonte.id);
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingBottom: 160 }} showsVerticalScrollIndicator={false}>
        <View style={{ padding: 20 }}>
          <Text style={[tema.font.titulo, { color: c.texto, fontSize: 22, fontWeight: "800", marginBottom: 4 }]}>Aparência</Text>
          <Text style={[tema.font.legenda, { color: c.textoSuave }]}>Personalize o visual do Solis</Text>
        </View>

        {/* Live Preview */}
        <LivePreview primario={primarioPreview} sobrePrimario={corPreview.sobre} temaLocal={temaLocal} />

        {/* Seletor de Tema */}
        <View style={s.secao}>
          <Text style={[s.secaoTitulo, { color: c.textoSuave }]}>MODO DE TEMA</Text>
          <View style={[s.card, { backgroundColor: c.superficie, borderColor: c.borda }]}>
            <View style={s.grades3}>
              {OPCOES_TEMA.map(({ id, rotulo }) => {
                const on = pendenteTema === id;
                return (
                  <Pressable key={id} onPress={() => setPendenteTema(id)} style={[s.gradeItem, on && { borderColor: primario, borderWidth: 2 }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                    <MiniaturaPhone escuro={id === "escuro"} misto={id === "sistema"} />
                    <View style={s.gradeLabel}>
                      {on && <View style={[s.check, { backgroundColor: primario }]}><Text style={{ color: corPreview.sobre, fontSize: 10, fontWeight: "700" }}>✓</Text></View>}
                      <Text style={[{ color: on ? primario : c.textoSuave, fontSize: 12, fontWeight: on ? "700" : "500" }]}>{rotulo}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Seletor de Cor */}
        <View style={s.secao}>
          <Text style={[s.secaoTitulo, { color: c.textoSuave }]}>COR DE DESTAQUE</Text>
          <View style={[s.card, { backgroundColor: c.superficie, borderColor: c.borda }]}>
            <Text style={[{ color: c.textoSuave, fontSize: 12, marginBottom: 12 }]}>
              {CORES_DESTAQUE.find((x) => x.id === pendenteCor)?.nome ?? "Amarelo Solis"}
            </Text>
            <View style={s.coresGrid}>
              {CORES_DESTAQUE.map((cor) => {
                const on = pendenteCor === cor.id;
                return (
                  <Pressable key={cor.id} onPress={() => setPendenteCor(cor.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={cor.nome}>
                    <View style={[s.circulo, { backgroundColor: cor.hex, borderWidth: on ? 3 : 0, borderColor: c.texto, transform: [{ scale: on ? 1.15 : 1 }] }]} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Seletor de Fonte */}
        <View style={s.secao}>
          <Text style={[s.secaoTitulo, { color: c.textoSuave }]}>TAMANHO DA FONTE</Text>
          <View style={[s.card, { backgroundColor: c.superficie, borderColor: c.borda }]}>
            <View style={s.grades4}>
              {OPCOES_FONTE.map(({ id, rotulo, label, tam }) => {
                const on = fonteId === id;
                return (
                  <Pressable key={id} onPress={() => setFonteId(id as IdFonte)} style={[s.fonteItem, on && { borderColor: primario, backgroundColor: on ? primario + "18" : undefined }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                    <Text style={{ color: on ? primario : c.texto, fontWeight: "700", fontSize: tam }}>{rotulo}</Text>
                    <Text style={{ color: c.textoSuave, fontSize: 10, marginTop: 2 }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>

      <BarraAlteracoesPendentes total={alteracoes} onDescartar={descartar} onAplicar={aplicar} />
    </SafeScreen>
  );
}

// estilos live preview
const lp = StyleSheet.create({
  container: { marginHorizontal: 20, borderRadius: 16, padding: 16, gap: 10 },
  card: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  dot: { width: 28, height: 28, borderRadius: 14 },
  bar: { height: 6, borderRadius: 3 },
  baloes: { gap: 6 },
  balao: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, maxWidth: "70%", gap: 4 },
});

// estilos miniatura phone
const mt = StyleSheet.create({
  phone: { width: 60, height: 90, borderRadius: 10, borderWidth: 1, borderColor: "rgba(128,128,128,0.2)" },
  notch: { height: 10, alignItems: "center", justifyContent: "center" },
  pil: { width: 16, height: 4, borderRadius: 2, backgroundColor: "rgba(128,128,128,0.4)" },
  linha: { height: 5, borderRadius: 3, width: "100%" },
  linhaSm: { height: 4, borderRadius: 2, width: "50%" },
  card: { borderRadius: 5, padding: 5, marginTop: 2, gap: 3 },
});

const s = StyleSheet.create({
  secao: { paddingHorizontal: 20, marginBottom: 20 },
  secaoTitulo: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 8 },
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  grades3: { flexDirection: "row", gap: 8 },
  gradeItem: { flex: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "transparent", padding: 6, alignItems: "center", gap: 6 },
  gradeLabel: { flexDirection: "row", alignItems: "center", gap: 4 },
  check: { width: 16, height: 16, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  coresGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  circulo: { width: 36, height: 36, borderRadius: 18 },
  grades4: { flexDirection: "row", gap: 6 },
  fonteItem: { flex: 1, borderRadius: 10, borderWidth: 1.5, borderColor: "transparent", alignItems: "center", paddingVertical: 10 },
});
