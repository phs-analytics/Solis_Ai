import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInRight, ZoomIn } from "react-native-reanimated";
import {
  OPCAO_EXCLUSIVA, alternarOpcao, classificarInvestidor, flexaoDe, papelInvestidor,
  type Experiencia, type ObjetivoFinanceiro, type Perfil, type PerfilInvestidor, type ReacaoQueda,
} from "@solis/core";
import { PopOut, type Origem } from "../PopOut";
import { Icone } from "../Icone";
import { Texto as Text } from "../Texto";
import { Tocavel } from "../Tocavel";
import { tipo, useTema } from "../../theme";
import { EXPERIENCIA, OBJ_FIN, REACAO } from "../../perfil/opcoes";
import { Chips, Pergunta } from "./ui";

export const AVISO_PERFIL_INVESTIDOR = "É só uma informação sobre como você lida com risco. Não é recomendação de investimento.";

export const SOBRE_PERFIL: Record<PerfilInvestidor, string> = {
  conservador: "Você prefere segurança e não gosta de ver o dinheiro cair, mesmo que renda menos.",
  moderado: "Você aceita um pouco de sobe e desce, desde que o dinheiro cresça com o tempo.",
  arrojado: "Você aguenta bem as quedas pensando em ganhar mais no longo prazo.",
};

const PERGUNTAS = [
  { texto: "Qual é o seu principal objetivo com dinheiro?" },
  { texto: "Seu dinheiro guardado caiu 10% num mês. O que você faz?" },
  { texto: "Onde você já guardou ou investiu dinheiro?", ajuda: "Pode marcar mais de uma." },
];

export function PopOutTesteInvestidor({ aberto, origem, perfil, aoFechar, aoSalvar, reduzir }: {
  aberto: boolean; origem: Origem | null; perfil: Perfil; aoFechar: () => void; aoSalvar: (p: Perfil) => void; reduzir: boolean;
}) {
  const c = useTema().cores;
  const [passo, setPasso] = useState(0);
  const [objetivo, setObjetivo] = useState<ObjetivoFinanceiro | "">("");
  const [reacao, setReacao] = useState<ReacaoQueda | "">("");
  const [exp, setExp] = useState<Experiencia[]>([]);

  useEffect(() => {
    if (!aberto) return;
    setPasso(0); setObjetivo(perfil.objetivoFinanceiro); setReacao(perfil.reacaoQueda); setExp(perfil.experiencia);
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps

  const respondida = [!!objetivo, !!reacao, exp.length > 0][passo] ?? true;
  const resultado: PerfilInvestidor = classificarInvestidor({ objetivoFinanceiro: objetivo, reacaoQueda: reacao, experiencia: exp });
  const noFim = passo === PERGUNTAS.length;
  const entra = reduzir ? undefined : FadeInRight.springify().damping(18);

  const rodape = noFim
    ? { texto: "Salvar meu perfil", acao: () => aoSalvar({ ...perfil, objetivoFinanceiro: objetivo, reacaoQueda: reacao, experiencia: exp, perfilInvestidor: resultado }) }
    : { texto: passo === PERGUNTAS.length - 1 ? "Ver resultado" : "Próxima", acao: () => respondida && setPasso((n) => n + 1), desativado: !respondida };

  return (
    <PopOut aberto={aberto} origem={origem} aoFechar={aoFechar} titulo="Teste do perfil de investidor" rodape={rodape}>
      <View style={s.barra} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: PERGUNTAS.length, now: passo }}>
        {PERGUNTAS.map((_, i) => <View key={i} style={[s.pedaco, { backgroundColor: i < passo ? c.primario : i === passo ? `${c.primario}66` : c.borda }]} />)}
      </View>
      {passo > 0 && (
        <Tocavel onPress={() => setPasso((n) => n - 1)} accessibilityRole="button" accessibilityLabel="Voltar para a pergunta anterior" style={s.voltar}>
          <Text style={{ ...tipo.corpo(14, "semibold"), color: c.primario }}>‹ Voltar</Text>
        </Tocavel>
      )}

      {!noFim ? (
        <Animated.View key={passo} entering={entra}>
          <Text style={{ ...tipo.corpo(12, "semibold"), color: c.textoSuave, marginTop: 14 }}>PERGUNTA {passo + 1} DE {PERGUNTAS.length}</Text>
          <Pergunta texto={PERGUNTAS[passo]!.texto} {...(PERGUNTAS[passo]!.ajuda ? { ajuda: PERGUNTAS[passo]!.ajuda } : {})} />
          {passo === 0 && <Chips unico opcoes={OBJ_FIN} sel={[objetivo]} aoTocar={(v) => setObjetivo(v as ObjetivoFinanceiro)} />}
          {passo === 1 && <Chips unico opcoes={REACAO} sel={[reacao]} aoTocar={(v) => setReacao(v as ReacaoQueda)} />}
          {passo === 2 && <Chips opcoes={EXPERIENCIA} sel={exp} aoTocar={(v) => setExp((x) => alternarOpcao(x, v, OPCAO_EXCLUSIVA.experiencia) as Experiencia[])} />}
        </Animated.View>
      ) : (
        <View style={s.resultado} accessibilityLiveRegion="polite">
          <Animated.View entering={reduzir ? undefined : ZoomIn.springify().damping(12)} style={[s.selo, { backgroundColor: c.primario }]}>
            <Icone nome="shield-check" tamanho={34} cor={c.sobrePrimario} />
          </Animated.View>
          <Animated.View entering={reduzir ? undefined : FadeIn.delay(250)} style={{ alignItems: "center" }}>
            <Text style={{ ...tipo.corpo(13), color: c.textoSuave, marginTop: 16 }}>Seu perfil é</Text>
            <Text style={{ ...tipo.display(28), color: c.texto, marginTop: 2 }}>{papelInvestidor(flexaoDe(perfil.pronomes), resultado)}</Text>
            <Text style={{ ...tipo.corpo(14), color: c.texto, marginTop: 10, textAlign: "center" }}>{SOBRE_PERFIL[resultado]}</Text>
            <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 12, textAlign: "center" }}>{AVISO_PERFIL_INVESTIDOR}</Text>
          </Animated.View>
        </View>
      )}
    </PopOut>
  );
}

const s = StyleSheet.create({
  barra: { flexDirection: "row", gap: 6 },
  pedaco: { flex: 1, height: 6, borderRadius: 3 },
  voltar: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingRight: 16, marginTop: 4 },
  resultado: { alignItems: "center", paddingVertical: 12 },
  selo: { width: 76, height: 76, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
