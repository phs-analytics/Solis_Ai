import React from "react";
import { StyleSheet, View } from "react-native";
import { rotuloQuando, type Notificacao, type TipoNotificacao } from "@solis/core";
import { PopOut, type Origem } from "./PopOut";
import { Icone, type NomeIcone } from "./Icone";
import { Texto as Text } from "./Texto";
import { Tocavel } from "./Tocavel";
import { tipo, useTema } from "../theme";

const ICONE: Record<TipoNotificacao, NomeIcone> = {
  lancamento: "exchange", vencimento: "clock", orcamento: "triangle-warning", meta: "piggy-bank", sincronizacao: "bank",
};

/** Última semana, em "Hoje", "Ontem" e "Esta semana". Tocar num item leva à tela do assunto. */
export function NotificacoesPopOut({ aberto, origem, lista, agora, oculto, aoFechar, aoAbrir }: {
  aberto: boolean; origem: Origem | null; lista: Notificacao[]; agora: Date; oculto: boolean; aoFechar: () => void; aoAbrir: (n: Notificacao) => void;
}) {
  const c = useTema().cores;
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1).getTime();
  const secoes = [
    { rotulo: "HOJE", itens: lista.filter((n) => Date.parse(n.quando) >= hoje) },
    { rotulo: "ONTEM", itens: lista.filter((n) => Date.parse(n.quando) >= ontem && Date.parse(n.quando) < hoje) },
    { rotulo: "ESTA SEMANA", itens: lista.filter((n) => Date.parse(n.quando) < ontem) },
  ].filter((x) => x.itens.length);
  // Com "esconder valores" ligado, os valores em reais não aparecem no pop-out.
  const texto = (n: Notificacao) => (oculto ? n.texto.replace(/R\$\s?[\d.]+,\d{2}/g, "R$ ••••") : n.texto);

  return (
    <PopOut aberto={aberto} origem={origem} aoFechar={aoFechar} titulo="Notificações" rodape={{ texto: "Fechar", acao: aoFechar }}>
      <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>Da última semana.</Text>
      {!secoes.length ? (
        <View style={s.vazio} accessibilityRole="text">
          <Icone nome="check-circle" tamanho={34} cor={c.sucesso} />
          <Text style={{ ...tipo.corpo(15, "semibold"), color: c.texto, marginTop: 10, textAlign: "center" }}>Nada de novo na última semana</Text>
          <Text style={{ ...tipo.corpo(13), color: c.textoSuave, marginTop: 4, textAlign: "center" }}>Quando algo importante acontecer, aparece aqui.</Text>
        </View>
      ) : secoes.map((sec) => (
        <View key={sec.rotulo}>
          <Text style={{ ...tipo.corpo(11, "semibold"), letterSpacing: 1, color: c.textoSuave, marginTop: 16, marginBottom: 2 }}>{sec.rotulo}</Text>
          {sec.itens.map((n) => (
            <Tocavel key={n.id} onPress={() => aoAbrir(n)} style={[s.item, { borderBottomColor: c.borda }]} accessibilityRole="button"
              accessibilityLabel={`${n.titulo}. ${texto(n)}. ${rotuloQuando(n, agora)}`}>
              <View style={[s.icone, { backgroundColor: c.superficie, borderColor: c.borda }]}><Icone nome={ICONE[n.tipo]} tamanho={18} cor={n.tipo === "orcamento" ? c.aviso : c.primario} /></View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={{ ...tipo.corpo(14, "semibold"), color: c.texto }}>{n.titulo}</Text>
                <Text style={{ ...tipo.corpo(13), color: c.textoSuave, marginTop: 1 }}>{texto(n)}</Text>
              </View>
              <Text style={{ ...tipo.corpo(11), color: c.textoSuave, marginLeft: 8 }}>{rotuloQuando(n, agora)}</Text>
            </Tocavel>
          ))}
        </View>
      ))}
    </PopOut>
  );
}

const s = StyleSheet.create({
  vazio: { alignItems: "center", paddingVertical: 28 },
  item: { flexDirection: "row", alignItems: "center", minHeight: 56, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  icone: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
