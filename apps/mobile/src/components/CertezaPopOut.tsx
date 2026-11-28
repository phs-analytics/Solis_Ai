import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { PopOut, type Origem } from "./PopOut";
import { Icone } from "./Icone";
import { Texto as Text } from "./Texto";
import { Tocavel } from "./Tocavel";
import { tipo, useTema } from "../theme";

/** Pergunta de certeza antes de uma remoção sem volta. Só confirma depois de a pessoa marcar que entendeu. */
export function CertezaPopOut({ aberto, origem, titulo, pergunta, aviso, itens, notaFinal, botao, atalho, aoFechar, aoApagar, aoConcluir }: {
  aberto: boolean; origem: Origem | null; titulo: string; pergunta: string; aviso: string; itens: string[]; notaFinal: string; botao: string;
  /** Atalho opcional acima da caixa, como "exportar um backup antes". */
  atalho?: { texto: string; aoTocar: () => void };
  aoFechar: () => void;
  /** Devolve uma mensagem de erro, ou null quando deu certo. */
  aoApagar: () => Promise<string | null>;
  /** Chamado depois do sucesso. Quando a remoção refaz o app inteiro, não precisa. */
  aoConcluir?: () => void;
}) {
  const c = useTema().cores;
  const [entendi, setEntendi] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => { if (aberto) { setEntendi(false); setApagando(false); setErro(""); } }, [aberto]);

  async function apagar() {
    if (!entendi || apagando) return;
    setApagando(true); setErro("");
    const falha = await aoApagar();
    if (falha) { setErro(falha); setApagando(false); } else aoConcluir?.();
  }

  return (
    <PopOut aberto={aberto} origem={origem} aoFechar={() => { if (!apagando) aoFechar(); }} titulo={titulo}
      rodape={{ texto: apagando ? "Apagando…" : botao, acao: apagar, desativado: !entendi || apagando, perigo: true }}>
      <View style={s.topo}>
        <View style={[s.selo, { backgroundColor: `${c.erro}22` }]}><Icone nome="triangle-warning" tamanho={24} cor={c.erro} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ ...tipo.display(19), color: c.texto }}>{pergunta}</Text>
          <Text style={{ ...tipo.corpo(13), color: c.textoSuave, marginTop: 2 }}>{aviso}</Text>
        </View>
      </View>

      <Text style={{ ...tipo.corpo(11, "semibold"), color: c.textoSuave, letterSpacing: 0.8 }}>O QUE SERÁ APAGADO</Text>
      <View style={{ gap: 10 }}>
        {itens.map((t) => (
          <View key={t} style={s.item}>
            <Icone nome="cross-small" tamanho={14} cor={c.erro} />
            <Text style={{ ...tipo.corpo(14), color: c.texto, flex: 1 }}>{t}</Text>
          </View>
        ))}
      </View>
      <Text style={{ ...tipo.corpo(13), color: c.textoSuave }}>{notaFinal}</Text>

      {atalho && (
        <Tocavel onPress={() => { aoFechar(); atalho.aoTocar(); }} style={[s.cartao, { borderColor: c.borda, backgroundColor: c.fundo }]} accessibilityRole="button" accessibilityLabel={atalho.texto}>
          <Icone nome="arrow-up-right" tamanho={16} cor={c.primario} />
          <Text style={{ ...tipo.corpo(14, "semibold"), color: c.primario, flex: 1 }}>{atalho.texto}</Text>
        </Tocavel>
      )}

      <Tocavel onPress={() => setEntendi((x) => !x)} style={s.marcar} accessibilityRole="checkbox" accessibilityState={{ checked: entendi }} accessibilityLabel="Entendi que não dá para desfazer">
        <View style={[s.caixa, { borderColor: entendi ? c.erro : c.borda, backgroundColor: entendi ? c.erro : "transparent" }]}>
          {entendi && <Icone nome="check" tamanho={14} cor="#FFFFFF" />}
        </View>
        <Text style={{ ...tipo.corpo(14, "medium"), color: c.texto, flex: 1 }}>Entendi que não dá para desfazer</Text>
      </Tocavel>

      {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }} accessibilityLiveRegion="polite">{erro}</Text>}
    </PopOut>
  );
}

const s = StyleSheet.create({
  topo: { flexDirection: "row", alignItems: "center", gap: 14 },
  selo: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  cartao: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  marcar: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  caixa: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
