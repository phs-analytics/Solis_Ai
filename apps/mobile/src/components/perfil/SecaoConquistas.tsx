import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type { Conquista } from "@solis/core";
import { AnelProgresso } from "../AnelProgresso";
import { Icone, type NomeIcone } from "../Icone";
import { Texto as Text } from "../Texto";
import { tipo, useTema } from "../../theme";
import { formatarDinheiro } from "../../utils/dinheiro";
import { Secao } from "./ui";

export type ProgressoMetas = { guardadoCentavos: number; alvoCentavos: number; mediaPct: number; ativas: number };

const OCULTO = "R$ ••••";

function Anel({ rotulo, pct, centro, sub, cor, reduzir }: { rotulo: string; pct: number; centro: string; sub: string; cor: string; reduzir: boolean }) {
  const c = useTema().cores;
  return (
    <View style={s.anel} accessible accessibilityLabel={`${rotulo}: ${centro}. ${sub}`}>
      <Text style={{ ...tipo.corpo(13, "semibold"), color: cor, marginBottom: 10 }}>{rotulo}</Text>
      <AnelProgresso valor={Math.max(0, Math.min(1, pct))} tamanho={86} espessura={9} cor={cor} fundo={c.borda} reduzirMovimento>
        <Text style={{ ...tipo.valor(18), color: c.texto }} numberOfLines={1} adjustsFontSizeToFit>{centro}</Text>
      </AnelProgresso>
      <Text style={{ ...tipo.corpo(11), color: c.textoSuave, marginTop: 8, textAlign: "center" }} numberOfLines={2}>{sub}</Text>
    </View>
  );
}

function CardConquista({ q, oculto }: { q: Conquista; oculto: boolean }) {
  const c = useTema().cores;
  const dinheiro = q.unidade === "centavos";
  const progresso = dinheiro ? (oculto ? `${OCULTO} de ${formatarDinheiro(q.meta)}` : `${formatarDinheiro(q.progresso)} de ${formatarDinheiro(q.meta)}`)
    : q.meta > 1 ? `${q.progresso} de ${q.meta} ${q.unidade ?? ""}`.trim() : "Ainda não";
  return (
    <View style={[s.card, { backgroundColor: c.superficie, borderColor: q.feita ? c.primario : c.borda }]} accessible
      accessibilityLabel={`${q.titulo}. ${q.descricao}. ${q.feita ? "Conquistada" : progresso}`}>
      <View style={[s.icone, { backgroundColor: q.feita ? c.primario : c.fundo }]}>
        <Icone nome={q.icone as NomeIcone} tamanho={18} cor={q.feita ? c.sobrePrimario : c.textoSuave} />
      </View>
      <Text style={{ ...tipo.corpo(14, "semibold"), color: c.texto, marginTop: 12 }} numberOfLines={1}>{q.titulo}</Text>
      <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 2, minHeight: 36 }} numberOfLines={2}>{q.descricao}</Text>
      {q.feita
        ? <Text style={{ ...tipo.corpo(12, "semibold"), color: c.sucesso, marginTop: 8 }}>Conquistada</Text>
        : (
          <View style={{ marginTop: 8 }}>
            <View style={[s.barra, { backgroundColor: c.fundo }]}><View style={{ width: `${(q.progresso / q.meta) * 100}%`, height: "100%", borderRadius: 3, backgroundColor: c.primario }} /></View>
            <Text style={{ ...tipo.corpo(11), color: c.textoSuave, marginTop: 4 }} numberOfLines={1}>{progresso}</Text>
          </View>
        )}
    </View>
  );
}

export function SecaoConquistas({ metas, conquistas, oculto, reduzir }: { metas: ProgressoMetas; conquistas: Conquista[]; oculto: boolean; reduzir: boolean }) {
  const c = useTema().cores;
  const feitas = conquistas.filter((q) => q.feita).length;
  const pctGuardado = metas.alvoCentavos > 0 ? metas.guardadoCentavos / metas.alvoCentavos : 0;
  // Conquistadas primeiro: dá ânimo ver o que já foi feito antes do próximo desafio.
  const ordem = [...conquistas].sort((a, b) => Number(b.feita) - Number(a.feita));
  return (
    <Secao titulo="Suas conquistas">
      <View style={[s.aneis, { backgroundColor: c.superficie, borderColor: c.borda }]}>
        <Anel rotulo="Economizado" pct={pctGuardado} centro={`${Math.round(pctGuardado * 100)}%`} cor={c.primario} reduzir={reduzir}
          sub={metas.alvoCentavos ? `${oculto ? OCULTO : formatarDinheiro(metas.guardadoCentavos)} guardados` : "Crie uma meta"} />
        <Anel rotulo="Metas" pct={metas.mediaPct} centro={`${Math.round(metas.mediaPct * 100)}%`} cor={c.sucesso} reduzir={reduzir}
          sub={metas.ativas ? `média de ${metas.ativas} ${metas.ativas === 1 ? "meta" : "metas"}` : "Nenhuma meta ativa"} />
        <Anel rotulo="Conquistas" pct={conquistas.length ? feitas / conquistas.length : 0} centro={`${feitas}/${conquistas.length}`} cor={c.aviso} reduzir={reduzir}
          sub={feitas ? "desbloqueadas" : "A primeira vem logo"} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20, paddingTop: 12 }} style={{ marginRight: -20 }}>
        {ordem.map((q) => <CardConquista key={q.id} q={q} oculto={oculto} />)}
      </ScrollView>
    </Secao>
  );
}

const s = StyleSheet.create({
  aneis: { flexDirection: "row", borderRadius: 22, borderWidth: 1, paddingVertical: 18, paddingHorizontal: 8 },
  anel: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
  card: { width: 158, borderRadius: 18, borderWidth: 1.5, padding: 14 },
  icone: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  barra: { height: 6, borderRadius: 3, overflow: "hidden" },
});
