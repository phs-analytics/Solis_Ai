/**
 * Pílula flutuante que aparece quando há alterações de aparência não salvas.
 * Desliza de baixo para cima com mola, respeita reduceMotion.
 */
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, withSpring, withTiming, useReducedMotion } from "react-native-reanimated";
import { Texto as Text } from "./Texto";
import { useTema } from "../theme";
import { useAccent } from "../contexto/AccentContext";

type Props = {
  total: number;
  onDescartar: () => void;
  onAplicar: () => void;
};

export function BarraAlteracoesPendentes({ total, onDescartar, onAplicar }: Props) {
  const c = useTema().cores;
  const { primario, sobrePrimario } = useAccent();
  const reduceMotion = useReducedMotion();

  const anim = useAnimatedStyle(() => {
    const show = total > 0;
    return {
      opacity: reduceMotion ? (show ? 1 : 0) : withTiming(show ? 1 : 0, { duration: 200 }),
      transform: [
        {
          translateY: reduceMotion
            ? show ? 0 : 80
            : withSpring(show ? 0 : 80, { damping: 18, stiffness: 200 }),
        },
      ],
    };
  });

  if (total === 0) return null;

  return (
    <Animated.View style={[s.pilula, { backgroundColor: c.superficie, borderColor: c.borda }, anim]} pointerEvents={total > 0 ? "box-none" : "none"}>
      <Text style={[s.label, { color: c.textoSuave }]}>
        {total} {total === 1 ? "alteração" : "alterações"}
      </Text>
      <View style={s.botoes}>
        <Pressable onPress={onDescartar} style={[s.btn, { borderColor: c.borda }]} accessibilityRole="button" accessibilityLabel="Descartar alterações">
          <Text style={[s.btnTxt, { color: c.texto }]}>Descartar</Text>
        </Pressable>
        <Pressable onPress={onAplicar} style={[s.btn, { backgroundColor: primario, borderColor: primario }]} accessibilityRole="button" accessibilityLabel="Aplicar alterações">
          <Text style={[s.btnTxt, { color: sobrePrimario }]}>Aplicar</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  pilula: {
    position: "absolute", bottom: 100, alignSelf: "center",
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 10, paddingHorizontal: 16,
    borderRadius: 999, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 10,
  },
  label: { fontSize: 13, fontWeight: "500" },
  botoes: { flexDirection: "row", gap: 8 },
  btn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  btnTxt: { fontSize: 13, fontWeight: "700" },
});
