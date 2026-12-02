/**
 * "Conecte seus bancos e o mercado": as chaves do Meu Pluggy e da brapi num pop-out só.
 * Aparece no fim do cadastro e em Mais > APIs e Integrações > Meu Pluggy (igual à prévia "Solis Início").
 */
import React, { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { autenticarPluggy, extrairItemIds, listarContasPluggy } from "@solis/core";
import { lerChaveBrapi, lerCredenciaisPluggy, salvarChaveBrapi, salvarCredenciaisPluggy, sincronizarPluggy } from "@solis/dados";
import { useBanco } from "../contexto/BancoContext";
import { tipo, useTema } from "../theme";
import { Icone, type NomeIcone } from "./Icone";
import { PopOut } from "./PopOut";
import { Entrada, Texto as Text } from "./Texto";
import { Tocavel } from "./Tocavel";

const MEU_PLUGGY = "https://meu.pluggy.ai";
const GUIA_PLUGGY = "https://meu.pluggy.ai/api-guide";
const BRAPI = "https://brapi.dev/dashboard";

type Aberto = "pluggy" | "brapi" | null;

function Campo({ rotulo, dica, ...p }: { rotulo: string; dica?: string } & React.ComponentProps<typeof Entrada>) {
  const c = useTema().cores;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ ...tipo.corpo(12, "semibold"), color: c.textoSuave }}>{rotulo}{dica ? <Text style={{ ...tipo.corpo(11), color: c.textoSuave }}>  {dica}</Text> : null}</Text>
      <Entrada placeholderTextColor={c.textoSuave} autoCapitalize="none" autoCorrect={false} accessibilityLabel={rotulo} {...p}
        style={[s.campo, { borderColor: c.borda, backgroundColor: c.fundo, color: c.texto }]} />
    </View>
  );
}

function Link({ texto, url }: { texto: string; url: string }) {
  const c = useTema().cores;
  return (
    <Tocavel onPress={() => Linking.openURL(url).catch(() => {})} accessibilityRole="link" style={[s.link, { borderColor: c.borda }]}>
      <Text style={{ ...tipo.corpo(13, "semibold"), color: c.primario }}>{texto} ↗</Text>
    </Tocavel>
  );
}

function Integracao({ icone, cor, titulo, sub, aberto, aoTocar, beneficios, children }: {
  icone: NomeIcone; cor: string; titulo: string; sub: string; aberto: boolean; aoTocar: () => void; beneficios: string[]; children: React.ReactNode;
}) {
  const c = useTema().cores;
  return (
    <View style={[s.card, { borderColor: aberto ? c.primario : c.borda, backgroundColor: c.superficie }]}>
      <Pressable onPress={aoTocar} style={s.cardTopo} accessibilityRole="button" accessibilityState={{ expanded: aberto }} accessibilityLabel={`${titulo}, opcional`}>
        <View style={[s.icone, { backgroundColor: cor }]}><Icone nome={icone} tamanho={20} cor="#FFFFFF" /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ ...tipo.corpo(15, "semibold"), color: c.texto }}>{titulo}</Text>
          <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>{sub}</Text>
        </View>
        <View style={[s.selo, { backgroundColor: c.fundo }]}><Text style={{ ...tipo.corpo(11, "semibold"), color: c.textoSuave }}>Opcional</Text></View>
        <Text style={{ color: c.textoSuave, fontSize: 18, transform: [{ rotate: aberto ? "90deg" : "0deg" }] }}>›</Text>
      </Pressable>
      {aberto && (
        <View style={{ gap: 12, paddingHorizontal: 14, paddingBottom: 14 }}>
          {beneficios.map((b) => (
            <View key={b} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={{ color: c.sucesso, fontWeight: "700" }}>✓</Text>
              <Text style={{ ...tipo.corpo(13), color: c.texto, flex: 1 }}>{b}</Text>
            </View>
          ))}
          {children}
        </View>
      )}
    </View>
  );
}

export function ConectarApisPopOut({ aberto, cadastro = false, aoFechar, aoSalvo }: {
  aberto: boolean;
  /** No fim do cadastro: botão "Salvar e entrar" e, no "Agora não", o aviso de onde conectar depois. */
  cadastro?: boolean;
  aoFechar: () => void;
  /** Depois de salvar; recebe o resumo do que foi conectado. */
  aoSalvo?: (resumo: string) => void;
}) {
  const banco = useBanco();
  const c = useTema().cores;
  const [secao, setSecao] = useState<Aberto>(null);
  const [clientId, setClientId] = useState(""), [secret, setSecret] = useState(""), [itens, setItens] = useState("");
  const [chaveBrapi, setChaveBrapi] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [depois, setDepois] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    setSecao(null); setErro(""); setSecret(""); setDepois(false);
    lerCredenciaisPluggy().then((cr) => { setClientId(cr?.clientId ?? ""); setItens(cr?.itemIds.join("\n") ?? ""); }).catch(() => {});
    lerChaveBrapi().then((k) => setChaveBrapi(k ?? "")).catch(() => {});
  }, [aberto]);

  const ids = extrairItemIds(itens);
  const temPluggy = !!clientId.trim() || !!secret.trim() || ids.length > 0;
  const temAlgo = temPluggy || !!chaveBrapi.trim();

  async function salvar() {
    if (!temAlgo || salvando) return;
    setSalvando(true); setErro("");
    try {
      const partes: string[] = [];
      if (temPluggy) {
        const salvo = await lerCredenciaisPluggy();
        const sec = secret.trim() || salvo?.clientSecret || "";
        // Diz exatamente o que falta, em vez de um erro genérico.
        if (!clientId.trim()) throw new Error("Falta o Client ID do Meu Pluggy.");
        if (!sec) throw new Error("Falta o Client Secret do Meu Pluggy.");
        if (ids.length === 0) throw new Error("Falta o ID de pelo menos um banco (itemId). Ele aparece no Meu Pluggy, em cada banco conectado.");
        const apiKey = await autenticarPluggy(clientId.trim(), sec);
        for (const id of ids) {
          try { await listarContasPluggy(apiKey, id); }
          catch (e) { throw new Error(`O banco ${id} não foi encontrado no Meu Pluggy. Confira o itemId. (${e instanceof Error ? e.message : "erro"})`); }
        }
        const cred = { clientId: clientId.trim(), clientSecret: sec, itemIds: ids };
        await salvarCredenciaisPluggy(cred);
        const r = await sincronizarPluggy(banco, cred, { forcar: true });
        partes.push(`Meu Pluggy: ${r.contas} conta(s) e ${r.novos} lançamento(s)`);
      }
      if (chaveBrapi.trim()) { await salvarChaveBrapi(chaveBrapi.trim()); partes.push("brapi: chave salva"); }
      aoSalvo?.(partes.join(". ") + ".");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para conectar. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  if (depois) {
    return (
      <PopOut aberto={aberto} origem={null} aoFechar={aoFechar} titulo="Sem problema!" rodape={{ texto: "Entendi, vamos lá", acao: aoFechar }}>
        <Text style={{ ...tipo.corpo(14), color: c.texto }}>O Solis funciona normal sem as chaves: você lança tudo à mão. Quando quiser conectar, o caminho é este:</Text>
        {["Toque em Mais (último ícone da barra)", "Abra APIs e Integrações", "Cole as chaves do Meu Pluggy e da brapi"].map((t, i) => (
          <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={[s.numero, { backgroundColor: c.primario }]}><Text style={{ ...tipo.corpo(13, "semibold"), color: c.sobrePrimario }}>{i + 1}</Text></View>
            <Text style={{ ...tipo.corpo(14), color: c.texto, flex: 1 }}>{t}</Text>
          </View>
        ))}
      </PopOut>
    );
  }

  return (
    <PopOut aberto={aberto} origem={null} aoFechar={() => { if (!salvando) aoFechar(); }} titulo="Conecte seus bancos e o mercado"
      rodape={{ texto: salvando ? "Conectando…" : cadastro ? "Salvar e entrar" : "Salvar", acao: salvar, desativado: !temAlgo || salvando }}>
      <View style={s.trio} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[s.no, { backgroundColor: "#2F5BD3" }]}><Icone nome="bank" tamanho={22} cor="#FFFFFF" /></View>
        <View style={[s.pulso, { backgroundColor: c.borda }]} />
        <View style={[s.no, s.meio, { backgroundColor: c.primario }]}><Text style={{ ...tipo.display(22), color: c.sobrePrimario }}>S</Text></View>
        <View style={[s.pulso, { backgroundColor: c.borda }]} />
        <View style={[s.no, { backgroundColor: "#1F8A5B" }]}><Icone nome="chart-line-up" tamanho={22} cor="#FFFFFF" /></View>
      </View>
      <Text style={{ ...tipo.corpo(14), color: c.textoSuave, textAlign: "center" }}>
        Com as chaves do Meu Pluggy e da brapi, o Solis traz seus saldos e lançamentos sozinho e mostra o mercado em tempo real. Os dois têm plano grátis.
      </Text>

      <Integracao icone="bank" cor="#2F5BD3" titulo="Bancos com o Meu Pluggy" sub="Saldos e lançamentos chegam sozinhos" aberto={secao === "pluggy"}
        aoTocar={() => setSecao((x) => (x === "pluggy" ? null : "pluggy"))}
        beneficios={["Traz o extrato dos seus bancos 1 vez por dia", "Investimentos e cofrinhos do banco aparecem sozinhos", "Plano pessoal grátis, até 5 bancos"]}>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Link texto="Criar conta grátis" url={MEU_PLUGGY} />
          <Link texto="Como gerar as chaves" url={GUIA_PLUGGY} />
        </View>
        <Campo rotulo="Client ID" value={clientId} onChangeText={(t) => { setClientId(t); setErro(""); }} />
        <Campo rotulo="Client Secret" dica="aparece uma vez só no painel" value={secret} onChangeText={(t) => { setSecret(t); setErro(""); }} secureTextEntry
          placeholder={clientId ? "Deixe vazio para manter o atual" : ""} />
        <View style={[s.tutorial, { backgroundColor: c.fundo, borderColor: c.borda }]}>
          <Text style={{ ...tipo.corpo(13, "semibold"), color: c.texto }}>Como pegar o ID de cada banco</Text>
          {["Entre no Meu Pluggy e abra as suas conexões.", "Toque no banco (ex.: PicPay).", "Toque em “Copiar link”.", "Cole aqui embaixo. O Solis tira o ID do link sozinho.", "Tem mais de um banco? Cole um link por linha."].map((t, i) => (
            <View key={t} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={{ ...tipo.corpo(13, "semibold"), color: c.primario, width: 16 }}>{i + 1}</Text>
              <Text style={{ ...tipo.corpo(13), color: c.textoSuave, flex: 1 }}>{t}</Text>
            </View>
          ))}
        </View>
        <Campo rotulo="Links ou IDs dos bancos (itemId)" dica="um por linha" value={itens} onChangeText={(t) => { setItens(t); setErro(""); }} multiline
          placeholder="Cole o link copiado do Meu Pluggy" />
        {ids.length > 0 && (
          <Text style={{ ...tipo.corpo(12, "semibold"), color: c.sucesso }} accessibilityLiveRegion="polite">
            ✓ {ids.length === 1 ? "1 banco reconhecido" : `${ids.length} bancos reconhecidos`}
          </Text>
        )}
        <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>A Pluggy vê seus dados bancários para trazê-los até aqui. As chaves ficam só neste celular, cifradas.</Text>
      </Integracao>

      <Integracao icone="chart-line-up" cor="#1F8A5B" titulo="Mercado com a brapi" sub="Cotações e histórico em tempo real" aberto={secao === "brapi"}
        aoTocar={() => setSecao((x) => (x === "brapi" ? null : "brapi"))}
        beneficios={["Ações, FIIs e ETFs com preço atualizado", "Gráfico de histórico de cada ativo", "Sem chave, só o básico funciona"]}>
        <Link texto="Criar chave grátis" url={BRAPI} />
        <Campo rotulo="Chave da brapi" value={chaveBrapi} onChangeText={(t) => { setChaveBrapi(t); setErro(""); }} secureTextEntry />
        <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>Só os códigos dos ativos (ex.: PETR4) vão para a brapi. Nenhum dado seu.</Text>
      </Integracao>

      {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }} accessibilityLiveRegion="polite">{erro}</Text>}

      <Tocavel onPress={() => (cadastro ? setDepois(true) : aoFechar())} accessibilityRole="button" style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ ...tipo.corpo(14, "semibold"), color: c.textoSuave }}>Agora não, faço depois</Text>
      </Tocavel>
    </PopOut>
  );
}

const s = StyleSheet.create({
  trio: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingTop: 4 },
  no: { width: 48, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  meio: { width: 56, height: 56, borderRadius: 16 },
  pulso: { width: 18, height: 2, borderRadius: 1 },
  card: { borderRadius: 18, borderWidth: 1, overflow: "hidden" },
  cardTopo: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 64 },
  icone: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  selo: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  campo: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  tutorial: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 },
  link: { minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, justifyContent: "center" },
  numero: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
