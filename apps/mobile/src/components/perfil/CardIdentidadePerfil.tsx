import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { Texto as Text } from "../Texto";
import { Tocavel } from "../Tocavel";
import { cartaoIdentidade, cartaoIdentidadeClaro, tipo, useTema } from "../../theme";
import { iniciais } from "../../perfil/opcoes";

const R = 26;      // canto do card
const ABA_L = 112; // largura do recorte no canto superior direito
const ABA_A = 46;  // altura do recorte
const CURVA = 16;  // curva do degrau do recorte

/** Contorno do card com o degrau no canto superior direito, onde fica a aba (selo do Solis). */
function contorno(w: number, h: number): string {
  const x = w - ABA_L;
  return [
    `M ${R} 0`, `H ${x - CURVA}`, `Q ${x} 0 ${x} ${CURVA}`, `V ${ABA_A - CURVA}`, `Q ${x} ${ABA_A} ${x + CURVA} ${ABA_A}`,
    `H ${w - R}`, `Q ${w} ${ABA_A} ${w} ${ABA_A + R}`, `V ${h - R}`, `Q ${w} ${h} ${w - R} ${h}`,
    `H ${R}`, `Q 0 ${h} 0 ${h - R}`, `V ${R}`, `Q 0 0 ${R} 0`, "Z",
  ].join(" ");
}

export type DadosIdentidade = { apelido: string; nomeCompleto: string; genero: string; pronomes: string; nascimento: string; membroDesde: string; fotoUri?: string | undefined };

export function CardIdentidadePerfil({ d, aoEditar }: { d: DadosIdentidade; aoEditar: () => void }) {
  const tema = useTema();
  const c = tema.cores;
  const k = tema.dark ? { ...cartaoIdentidade, borda: "transparent" } : cartaoIdentidadeClaro;
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [fotoQuebrada, setFotoQuebrada] = useState<string | null>(null);
  const colunas: [string, string][] = [["Gênero", d.genero || "—"], ["Pronomes", d.pronomes || "—"], ["Nascimento", d.nascimento || "—"]];

  return (
    <View onLayout={(e) => setTam({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={s.caixa}>
      {tam.w > 0 && (
        <Svg width={tam.w} height={tam.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="fundo" x1="0" y1="0" x2="0.4" y2="1">
              <Stop offset="0" stopColor={k.fundo} />
              <Stop offset="1" stopColor={k.fundoFim} />
            </LinearGradient>
            <RadialGradient id="brilho" cx="0.12" cy="0.05" r="0.75">
              <Stop offset="0" stopColor={c.primario} stopOpacity={0.32} />
              <Stop offset="1" stopColor={c.primario} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Path d={contorno(tam.w, tam.h)} fill="url(#fundo)" stroke={k.borda} strokeWidth={1} />
          <Path d={contorno(tam.w, tam.h)} fill="url(#brilho)" />
          <Rect x={0} y={tam.h - 78} width={tam.w} height={78} fill={k.rodape} />
        </Svg>
      )}

      {/* Aba: selo do Solis + perfil de investidor (ou 13+) */}
      <View style={[s.aba, { backgroundColor: k.aba }]} accessibilityLabel="Solis">
        <View style={[s.selo, { backgroundColor: c.primario }]}><Text style={{ ...tipo.marca(11), color: c.sobrePrimario }}>S</Text></View>
        <Text style={{ ...tipo.corpo(11, "semibold"), color: k.texto, letterSpacing: 0.8 }} numberOfLines={1}>SOLIS</Text>
      </View>

      <View style={s.corpo}>
        <View style={[s.avatar, { borderColor: c.primario, backgroundColor: c.primario }]} accessibilityRole="image" accessibilityLabel="Foto de perfil">
          {d.fotoUri && fotoQuebrada !== d.fotoUri
            ? <Image source={{ uri: d.fotoUri }} style={s.foto} accessibilityIgnoresInvertColors onError={() => setFotoQuebrada(d.fotoUri ?? null)} />
            : <Text style={{ ...tipo.marca(24), color: c.sobrePrimario }}>{iniciais(d.nomeCompleto || d.apelido) || "S"}</Text>}
        </View>

        <Text style={{ ...tipo.display(28), color: k.texto, marginTop: 16 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{d.apelido || "Você"}</Text>
        {!!d.nomeCompleto && d.nomeCompleto !== d.apelido && (
          <Text style={{ ...tipo.corpo(13), color: k.textoSuave, marginTop: 2 }} numberOfLines={1}>{d.nomeCompleto}</Text>
        )}

        <View style={s.colunas}>
          {colunas.map(([rot, val], i) => (
            <View key={rot} style={[s.coluna, i > 0 && { borderLeftWidth: 1, borderLeftColor: k.divisor, paddingLeft: 10 }, rot === "Nascimento" && s.colunaData]} accessible accessibilityLabel={`${rot}: ${val}`}>
              <Text style={{ ...tipo.corpo(11), color: k.textoSuave }}>{rot}</Text>
              <Text style={{ ...tipo.corpo(14, "semibold"), color: k.texto, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{val}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={s.rodape}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...tipo.corpo(11), color: k.textoSuave }}>Membro desde</Text>
          <Text style={{ ...tipo.valor(17), color: k.texto, marginTop: 1 }}>{d.membroDesde}</Text>
        </View>
        <Tocavel onPress={aoEditar} style={[s.editar, { backgroundColor: c.primario, shadowColor: c.primario }]} accessibilityRole="button" accessibilityLabel="Editar perfil">
          <Text style={{ ...tipo.botao(15), color: c.sobrePrimario }}>Editar perfil</Text>
        </Tocavel>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  caixa: { borderRadius: R, overflow: "hidden" },
  aba: { position: "absolute", top: 4, right: 4, width: ABA_L - 8, height: ABA_A - 8, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  selo: { width: 24, height: 24, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  corpo: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 22 },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 2.5, alignItems: "center", justifyContent: "center" },
  foto: { width: "100%", height: "100%", borderRadius: 36 },
  colunas: { flexDirection: "row", marginTop: 18, gap: 10 },
  coluna: { flex: 1, minWidth: 0 },
  colunaData: { flex: 0, flexShrink: 0, minWidth: 92 }, // a data nunca é cortada
  rodape: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, height: 78 },
  editar: { minHeight: 50, paddingHorizontal: 22, borderRadius: 999, alignItems: "center", justifyContent: "center", shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
});
