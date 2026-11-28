/**
 * Sub-tela: Idioma — seleção com pré-visualização dinâmica de saudação.
 */
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeScreen } from "../../components/SafeScreen";
import { Texto as Text } from "../../components/Texto";
import { useTema } from "../../theme";
import { useAccent } from "../../contexto/AccentContext";
import { useNavigation } from "@react-navigation/native";

type Idioma = { id: string; nome: string; nativo: string; saudacao: string; menuDesc: string };

const IDIOMAS: Idioma[] = [
  { id: "pt-BR", nome: "Português",  nativo: "Português (Brasil)", saudacao: "Bom dia!",   menuDesc: "Menus e respostas em Português" },
  { id: "es",    nome: "Espanhol",   nativo: "Español",            saudacao: "¡Buenos días!", menuDesc: "Menús y respuestas en Español" },
  { id: "en",    nome: "Inglês",     nativo: "English",            saudacao: "Good morning!", menuDesc: "Menus and answers in English" },
];

export function IdiomaConfig() {
  const tema = useTema();
  const c = tema.cores;
  const { primario, sobrePrimario, idioma, setIdioma } = useAccent();
  const nav = useNavigation();

  const [selecionado, setSelecionado] = useState(idioma);
  const info = IDIOMAS.find((i) => i.id === selecionado) ?? IDIOMAS[0]!;

  function confirmar(id: string) {
    setSelecionado(id);
    setIdioma(id);
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingTop: 20, paddingBottom: 20 }}>
          <Text style={[tema.font.titulo, { color: c.texto, fontSize: 22, fontWeight: "800", marginBottom: 4 }]}>Idioma</Text>
          <Text style={[tema.font.legenda, { color: c.textoSuave }]}>Escolha o idioma dos menus e das respostas da Solis AI</Text>
        </View>

        {/* Preview dinâmico */}
        <View style={[pv.card, { backgroundColor: c.superficie, borderColor: c.borda }]}>
          <View style={[pv.balao, { backgroundColor: primario }]}>
            <Text style={{ color: sobrePrimario, fontSize: 15, fontWeight: "700" }}>{info.saudacao}</Text>
          </View>
          <Text style={[tema.font.legenda, { color: c.textoSuave, marginTop: 8, textAlign: "center" }]}>{info.menuDesc}</Text>
        </View>

        {/* Lista de idiomas */}
        <View style={{ marginTop: 24, gap: 2 }}>
          {IDIOMAS.map((item, i) => {
            const on = selecionado === item.id;
            const primeiro = i === 0;
            const ultimo = i === IDIOMAS.length - 1;
            return (
              <Pressable
                key={item.id}
                onPress={() => confirmar(item.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[
                  il.item,
                  { backgroundColor: c.superficie, borderColor: c.borda },
                  primeiro && { borderTopLeftRadius: 14, borderTopRightRadius: 14, borderTopWidth: StyleSheet.hairlineWidth },
                  ultimo && { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
                  on && { backgroundColor: primario + "15" },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[tema.font.corpo, { color: c.texto, fontWeight: on ? "700" : "500" }]}>{item.nativo}</Text>
                  <Text style={[tema.font.legenda, { color: c.textoSuave }]}>{item.nome}</Text>
                </View>
                {on && (
                  <View style={[il.check, { backgroundColor: primario }]}>
                    <Text style={{ color: sobrePrimario, fontSize: 12, fontWeight: "700" }}>✓</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        <Text style={[tema.font.legenda, { color: c.textoSuave, marginTop: 16, textAlign: "center" }]}>
          Mais idiomas em breve. Contribua na tradução em github.com/phs-analytics/Solis_Ai
        </Text>
      </ScrollView>
    </SafeScreen>
  );
}

const pv = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 20, alignItems: "center", gap: 4 },
  balao: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20 },
});

const il = StyleSheet.create({
  item: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
});
