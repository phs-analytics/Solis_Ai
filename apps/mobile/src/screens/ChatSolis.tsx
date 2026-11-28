import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { Texto as Text, Entrada as TextInput } from "../components/Texto";
import { SafeScreen } from "../components/SafeScreen";
import { Icone, type NomeIcone } from "../components/Icone";
import { Folha } from "../components/investimentos/Folha";
import { auxiliares, coresSolisAI, tipo, useTema } from "../theme";
import { useBanco } from "../contexto/BancoContext";
import {
  lerHistoricoChat, lerPerfil, lerPrivacidade, limparHistoricoChat, montarContexto, salvarHistoricoChat, salvarPrivacidade,
  type MensagemChat,
} from "@solis/dados";
import { PERGUNTAS_PRONTAS, responder, type CartaoResposta, type ContextoFinanceiro, type PerguntaPronta } from "@solis/core";
import { formatarDinheiro } from "../utils/dinheiro";
import { gerarResposta, modeloExiste } from "../ia/llm";
import { atualizarDadosPublicos } from "../ia/dadosPublicos";

const { invest: COR_INVEST } = coresSolisAI;

const ICONE: Record<string, NomeIcone> = {
  hoje: "clock", semana: "list", mes: "wallet", gasto: "money-bill-wave", rotina: "arrow-trend-up", categoria: "chart-pie",
  orcamento: "file-invoice", resumo: "book", saldo: "bank", cartao: "credit-card", fixas: "arrows-repeat", meta: "bullseye",
  guardar: "piggy-bank", invest: "chart-line-up",
  divida: "coins", desenrola: "arrows-repeat", nome: "shield-check", direitos: "lock", noticias: "book",
};

const abrirLink = (url: string) => { if (url.startsWith("https://")) Linking.openURL(url).catch(() => {}); };

type Msg = MensagemChat;

type Folhas = null | "perguntas" | "modo" | "limpar" | "mic" | "ouvindo" | { aviso: string };

const agoraHora = () => new Date().toISOString();
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const mascarar = (t: string) => t.replace(/[−-]?\+?R\$\s?[\d.,]+/g, "R$ •••••");

export function ChatSolis() {
  const tema = useTema(), c = tema.cores, banco = useBanco(), reduzir = useReducedMotion();
  const nav = useNavigation();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [pensando, setPensando] = useState(false);
  const [avancada, setAvancada] = useState(false);
  const [oculto, setOculto] = useState(false);
  const [nome, setNome] = useState("");
  const [ctx, setCtx] = useState<ContextoFinanceiro | null>(null);
  const [folha, setFolha] = useState<Folhas>(null);
  const rolo = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useFocusEffect(useCallback(() => {
    setAvancada(modeloExiste());
    let vivo = true;
    (async () => {
      await atualizarDadosPublicos(banco).catch(() => {}); // no máximo 1x/24h, só com a chave de cotações online ligada
      const [h, p, o, cx] = await Promise.all([lerHistoricoChat(banco), lerPerfil(banco), lerPrivacidade(), montarContexto(banco)]);
      if (!vivo) return;
      setMsgs(h); setNome(p?.apelido.trim() ?? ""); setOculto(o); setCtx(cx);
    })().catch(() => {});
    return () => { vivo = false; };
  }, [banco]));

  useEffect(() => { setTimeout(() => rolo.current?.scrollToEnd({ animated: !reduzir }), 60); }, [msgs.length, pensando, reduzir]);

  const guardar = (lista: Msg[]) => { setMsgs(lista); salvarHistoricoChat(banco, lista).catch(() => {}); };

  async function enviar(texto: string) {
    const pergunta = texto.trim();
    if (!pergunta || pensando) return;
    setInput(""); setFolha(null);
    const comPergunta = [...msgs, { de: "eu" as const, texto: pergunta, em: agoraHora() }];
    setMsgs(comPergunta);
    setPensando(true);
    try {
      const cx = await montarContexto(banco);
      setCtx(cx);
      const r = avancada ? await gerarResposta(pergunta, cx) : responder(pergunta, cx);
      guardar([...comPergunta, { de: "ia", texto: r.texto, tipo: r.tipo, ...(r.aviso ? { aviso: r.aviso } : {}), ...(r.cartao ? { cartao: r.cartao } : {}), ...(r.fontes?.length ? { fontes: r.fontes } : {}), em: agoraHora() }]);
    } catch {
      guardar([...comPergunta, { de: "ia", texto: "Não consegui ler seus dados agora. Tente de novo.", tipo: "alerta", em: agoraHora() }]);
    } finally {
      setPensando(false);
    }
  }

  // ── Microfone: pede permissão, só reconhece no próprio celular ──
  useSpeechRecognitionEvent("result", (e) => { const t = e.results[0]?.transcript; if (t) setInput(t); });
  useSpeechRecognitionEvent("end", () => setFolha((f) => (f === "ouvindo" ? null : f)));
  useSpeechRecognitionEvent("error", (e) => {
    if (e.error === "aborted" || e.error === "no-speech") { setFolha(null); return; }
    setFolha({ aviso: e.error === "language-not-supported"
      ? "O português ainda não está baixado para reconhecimento offline. No Android, vá em Configurações → Google → Voz → Reconhecimento offline e baixe Português (Brasil)."
      : "Não consegui ouvir agora. Tente de novo ou use o teclado." });
  });
  async function tocarMic() {
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable() || !ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()) {
      setFolha({ aviso: "Este celular não tem reconhecimento de voz offline. Para não enviar sua voz pela internet, o Solis não usa o reconhecimento online. Você pode usar o microfone do teclado." });
      return;
    }
    const p = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    if (p.granted) ouvir(); else setFolha("mic");
  }
  async function permitirMic() {
    const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (p.granted) ouvir();
    else setFolha({ aviso: "Sem a permissão do microfone, não dá para falar a pergunta. Você pode liberar depois nas configurações do Android, em Apps → Solis → Permissões." });
  }
  function ouvir() {
    setFolha("ouvindo");
    ExpoSpeechRecognitionModule.start({ lang: "pt-BR", interimResults: true, requiresOnDeviceRecognition: true, addsPunctuation: true });
  }
  const pararMic = () => { ExpoSpeechRecognitionModule.stop(); setFolha(null); };

  const alternarOlho = () => { const n = !oculto; setOculto(n); salvarPrivacidade(n).catch(() => {}); };
  const v = (t: string) => (oculto ? mascarar(t) : t);

  // ── Perguntas prontas (catálogo no Modo rápido, 4 na IA avançada) ──
  const disponiveis = PERGUNTAS_PRONTAS.filter((p) => !p.so || (p.so === "metas" ? (ctx?.metas.length ?? 0) > 0 : (ctx?.investimentos?.length ?? 0) > 0));
  const grupos = [...new Set(disponiveis.map((p) => p.grupo))].map((g) => ({ g, ps: disponiveis.filter((p) => p.grupo === g) }));
  const pill = (p: PerguntaPronta) => (
    <Pressable key={p.texto} onPress={() => enviar(p.texto)} accessibilityRole="button" accessibilityLabel={p.texto}
      style={({ pressed }) => [s.pill, { backgroundColor: c.superficie, borderColor: p.so ? c.primario : c.borda, transform: [{ scale: pressed ? 0.96 : 1 }] }]}>
      <Icone nome={ICONE[p.icone] ?? "sparkles"} tamanho={14} cor={c.primario} />
      <Text style={[tipo.corpo(13, "medium"), { color: c.texto, lineHeight: 18 }]}>{p.texto}</Text>
    </Pressable>
  );
  const catalogo = (tudo: boolean) => {
    if (avancada && !tudo) return <View style={s.wrap}>{disponiveis.filter((p) => p.rapida).map(pill)}</View>;
    const mostra = tudo ? grupos : grupos.slice(0, 2);
    return (
      <View style={{ gap: 12 }}>
        {mostra.map(({ g, ps }) => (
          <View key={g}>
            <Text style={[s.grupo, { color: c.textoSuave }]}>{g.toUpperCase()}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>{ps.map(pill)}</ScrollView>
          </View>
        ))}
        {!tudo && (
          <Pressable onPress={() => setFolha("perguntas")} style={[s.pill, { alignSelf: "center", backgroundColor: c.superficie, borderColor: c.borda }]} accessibilityRole="button">
            <Text style={[tipo.corpo(13, "semibold"), { color: c.textoSuave, lineHeight: 18 }]}>•••  Mais perguntas</Text>
          </Pressable>
        )}
      </View>
    );
  };

  const vazio = msgs.length === 0;
  const corBorda = (m: Msg) => (m.aviso ? COR_INVEST : m.tipo === "alerta" ? c.erro : m.tipo === "elogio" ? c.sucesso : null);

  return (
    <SafeScreen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* Cabeçalho */}
        <View style={s.cab}>
          <View style={[s.logo, { backgroundColor: c.primario }]}><Icone nome="sparkles" tamanho={17} cor={c.sobrePrimario} /></View>
          <Text style={[tipo.display(17), { color: c.texto, flex: 1 }]} numberOfLines={1}>Solis AI</Text>
          <Pressable onPress={() => setFolha("modo")} accessibilityRole="button" accessibilityLabel={avancada ? "IA avançada ativa. Ver detalhes" : "Modo rápido. Ver como ativar a IA avançada"}
            style={[s.modo, { backgroundColor: avancada ? c.primarioSuave : c.superficie, borderColor: avancada ? c.primario : c.borda }]}>
            <View style={[s.ponto, { backgroundColor: avancada ? c.primario : c.textoSuave }]} />
            <Text style={[tipo.corpo(11.5, "semibold"), { color: avancada ? c.primario : c.textoSuave, lineHeight: 15 }]}>{avancada ? "IA avançada" : "Modo rápido"}</Text>
          </Pressable>
          <Pressable onPress={alternarOlho} hitSlop={6} accessibilityRole="button" accessibilityLabel={oculto ? "Mostrar valores" : "Esconder valores"}
            style={[s.bt, { backgroundColor: c.superficie, borderColor: c.borda }]}>
            <Icone nome={oculto ? "eye-crossed" : "eye"} tamanho={16} cor={c.textoSuave} />
          </Pressable>
          <Pressable onPress={() => setFolha("limpar")} disabled={vazio} hitSlop={6} accessibilityRole="button" accessibilityLabel="Limpar conversa"
            style={[s.bt, { backgroundColor: c.superficie, borderColor: c.borda, opacity: vazio ? 0.35 : 1 }]}>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={c.textoSuave} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
            </Svg>
          </Pressable>
        </View>

        {/* Conversa ou tela vazia */}
        <ScrollView ref={rolo} style={{ flex: 1 }} contentContainerStyle={[s.rolo, vazio && { flexGrow: 1 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEnabled={!vazio} overScrollMode="never" bounces={!vazio}>
          {vazio ? (
            <View style={{ flex: 1 }}>
              <View style={s.ola}>
                <View style={[s.badge, { backgroundColor: c.superficie, borderColor: c.borda }]}>
                  <Icone nome="shield-check" tamanho={12} cor={c.sucesso} />
                  <Text style={[tipo.corpo(11.5, "semibold"), { color: c.textoSuave, lineHeight: 15 }]}>Assistente financeiro offline</Text>
                </View>
                <Text style={[tipo.display(25), { color: c.texto, textAlign: "center" }]} accessibilityRole="header">
                  {nome ? `Olá, ${nome},` : "Olá,"}{"\n"}<Text style={[tipo.display(25), { color: c.textoSuave }]}>como posso ajudar hoje?</Text>
                </Text>
              </View>
              <View>
                <Svg style={s.brilho} width="140%" height={360} pointerEvents="none">
                  <Defs><RadialGradient id="g" cx="50%" cy="60%" r="50%">
                    <Stop offset="0" stopColor={c.primario} stopOpacity={tema.dark ? 0.3 : 0.38} />
                    <Stop offset="0.55" stopColor={c.primario} stopOpacity={0.1} />
                    <Stop offset="1" stopColor={c.primario} stopOpacity={0} />
                  </RadialGradient></Defs>
                  <Rect width="100%" height="100%" fill="url(#g)" />
                </Svg>
                {catalogo(false)}
              </View>
            </View>
          ) : (
            msgs.map((m, i) => {
              const anima = reduzir || i < msgs.length - 2 ? undefined : FadeInDown.duration(240);
              if (m.de === "eu") return (
                <Animated.View key={`${m.em}-${i}`} entering={anima} style={[s.eu, { backgroundColor: c.texto }]}>
                  <Text style={[tipo.corpo(14, "medium"), { color: c.fundo }]}>{m.texto}</Text>
                </Animated.View>
              );
              const borda = corBorda(m);
              return (
                <Animated.View key={`${m.em}-${i}`} entering={anima} style={{ gap: 8 }}>
                  <View style={s.linhaIA}>
                    <Avatar />
                    <View style={s.colIA}>
                      <View accessible accessibilityLabel={v(m.texto)}
                        style={[s.card, { backgroundColor: c.superficie, borderColor: c.borda }, borda ? { borderLeftWidth: 3, borderLeftColor: borda } : null]}>
                        {m.cartao ? <ConteudoCartao cartao={m.cartao} oculto={oculto} alerta={m.tipo === "alerta"} aoAgir={(aba) => nav.navigate(aba as never)} />
                          : <Text style={[tipo.corpo(14), { color: c.texto }]}>{v(m.texto)}</Text>}
                        {m.aviso && <Text style={[tipo.corpo(11.5, "medium"), s.nota, { color: c.textoSuave, borderTopColor: c.borda }]}>{m.aviso}</Text>}
                      </View>
                      {m.fontes?.length ? (
                        <View style={s.wrap}>
                          {m.fontes.map((f) => (
                            <Pressable key={f.url} onPress={() => abrirLink(f.url)} accessibilityRole="link" accessibilityLabel={`Abrir fonte: ${f.titulo}`}
                              style={[s.sug, { alignSelf: "auto", backgroundColor: c.superficie, borderColor: c.primario }]}>
                              <Text style={[tipo.corpo(12, "medium"), { color: c.primario, lineHeight: 16 }]} numberOfLines={2}>{f.titulo} ↗</Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                      <Text style={[s.hora, { color: c.textoSuave }]}>{hora(m.em)}</Text>
                    </View>
                  </View>
                  {i === msgs.length - 1 && !pensando && m.cartao?.sugestoes?.map((q) => (
                    <Pressable key={q} onPress={() => enviar(q)} accessibilityRole="button" style={[s.sug, { backgroundColor: c.superficie, borderColor: c.primario }]}>
                      <Text style={[tipo.corpo(13, "medium"), { color: c.primario, lineHeight: 18 }]}>{q}</Text>
                    </Pressable>
                  ))}
                  {i === msgs.length - 1 && !pensando && (
                    <Pressable onPress={() => setFolha("perguntas")} accessibilityRole="button" accessibilityLabel="Ver outras perguntas prontas"
                      style={[s.sug, { backgroundColor: c.superficie, borderColor: c.borda, flexDirection: "row", alignItems: "center", gap: 6 }]}>
                      <Text style={[tipo.corpo(13, "semibold"), { color: c.textoSuave, lineHeight: 18 }]}>•••  Outras perguntas</Text>
                    </Pressable>
                  )}
                </Animated.View>
              );
            })
          )}
          {pensando && (
            <View style={s.linhaIA} accessible accessibilityLabel="A Solis AI está pensando">
              <Avatar />
              <Text style={[tipo.corpo(20, "semibold"), { color: c.texto, letterSpacing: 2, lineHeight: 34 }]}>{avancada ? "Pensando…" : "•••"}</Text>
            </View>
          )}
        </ScrollView>

        {/* Entrada fixa acima das cápsulas */}
        <View style={[s.entrada, { backgroundColor: c.superficie, borderColor: c.borda }]}>
          <Pressable onPress={() => setFolha("perguntas")} style={[s.redondo, { backgroundColor: c.fundo }]} accessibilityRole="button" accessibilityLabel="Perguntas prontas">
            <Icone nome="plus" tamanho={16} cor={c.texto} />
          </Pressable>
          <TextInput style={[tipo.corpo(14.5), s.campo, { color: c.texto }]} placeholder="Pergunte sobre suas finanças..." placeholderTextColor={c.textoSuave}
            value={input} onChangeText={setInput} onSubmitEditing={() => enviar(input)} returnKeyType="send" editable={!pensando} accessibilityLabel="Sua pergunta" />
          <Pressable onPress={folha === "ouvindo" ? pararMic : tocarMic} style={[s.redondo, { backgroundColor: folha === "ouvindo" ? c.erro : c.fundo }]}
            accessibilityRole="button" accessibilityLabel={folha === "ouvindo" ? "Parar de ouvir" : "Falar a pergunta"}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={folha === "ouvindo" ? auxiliares.branco : c.texto} strokeWidth={2} strokeLinecap="round">
              <Rect x={9} y={3} width={6} height={11} rx={3} /><Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
            </Svg>
          </Pressable>
          <Pressable onPress={() => enviar(input)} disabled={!input.trim() || pensando} style={[s.redondo, { backgroundColor: c.primario, opacity: !input.trim() || pensando ? 0.35 : 1 }]}
            accessibilityRole="button" accessibilityLabel="Enviar pergunta">
            <Icone nome="arrow-small-up" tamanho={18} cor={c.sobrePrimario} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <Folha aberta={folha !== null} aoFechar={() => { if (folha === "ouvindo") ExpoSpeechRecognitionModule.abort(); setFolha(null); }}>
        {folha === "perguntas" && (
          <View style={{ gap: 12 }}>
            <Text style={[tipo.display(18), { color: c.texto }]}>Perguntas prontas</Text>
            <Text style={[tipo.corpo(14), { color: c.textoSuave }]}>{avancada ? "Ou escreva do seu jeito: a IA avançada entende perguntas livres." : "Respostas na hora, com os dados que estão no seu celular."}</Text>
            {catalogo(true)}
          </View>
        )}
        {folha === "modo" && (
          <View style={{ gap: 12 }}>
            <Text style={[tipo.display(18), { color: c.texto }]}>{avancada ? "IA avançada ativa" : "Modo rápido"}</Text>
            <Text style={[tipo.corpo(14), { color: c.textoSuave }]}>{avancada
              ? "O modelo Qwen2.5 roda no seu celular, sem internet. Perguntas prontas usam as regras (números exatos); perguntas livres usam o modelo, que só pode falar dos dados do Solis."
              : "Respostas na hora para as perguntas prontas, com regras que rodam no celular. Para perguntas livres, baixe a IA avançada em Mais (1,12 GB, uma vez só, de preferência no Wi-Fi)."}</Text>
            <View style={s.acoes}>
              <Botao rotulo={avancada ? "Ok" : "Agora não"} onPress={() => setFolha(null)} />
              {!avancada && <Botao rotulo="Ir para Mais" pri onPress={() => { setFolha(null); nav.navigate("Mais" as never); }} />}
            </View>
          </View>
        )}
        {folha === "limpar" && (
          <View style={{ gap: 12 }}>
            <Text style={[tipo.display(18), { color: c.texto }]}>Limpar a conversa?</Text>
            <Text style={[tipo.corpo(14), { color: c.textoSuave }]}>As mensagens somem da memória da Solis AI neste celular. Seus dados financeiros continuam iguais.</Text>
            <View style={s.acoes}>
              <Botao rotulo="Cancelar" onPress={() => setFolha(null)} />
              <Botao rotulo="Limpar" pri onPress={() => { setMsgs([]); limparHistoricoChat(banco).catch(() => {}); setFolha(null); }} />
            </View>
          </View>
        )}
        {folha === "mic" && (
          <View style={{ gap: 12 }}>
            <Text style={[tipo.display(18), { color: c.texto }]}>Usar o microfone?</Text>
            <Text style={[tipo.corpo(14), { color: c.textoSuave }]}>O Android vai pedir permissão para o Solis ouvir sua voz. Ele só ouve enquanto o botão estiver ligado. A fala vira texto no próprio celular e o áudio não é guardado nem enviado.</Text>
            <View style={s.acoes}>
              <Botao rotulo="Agora não" onPress={() => setFolha(null)} />
              <Botao rotulo="Continuar" pri onPress={permitirMic} />
            </View>
          </View>
        )}
        {folha === "ouvindo" && (
          <View style={{ gap: 12, alignItems: "center", paddingVertical: 8 }}>
            <Text style={[tipo.display(18), { color: c.texto }]}>Ouvindo…</Text>
            <Text style={[tipo.corpo(14), { color: c.textoSuave, textAlign: "center" }]}>{input || "Fale sua pergunta. O texto aparece no campo de mensagem."}</Text>
            <Botao rotulo="Pronto" pri onPress={pararMic} />
          </View>
        )}
        {folha && typeof folha === "object" && (
          <View style={{ gap: 12 }}>
            <Text style={[tipo.corpo(14), { color: c.texto }]}>{folha.aviso}</Text>
            <Botao rotulo="Entendi" pri onPress={() => setFolha(null)} />
          </View>
        )}
      </Folha>
    </SafeScreen>
  );
}

function Avatar() {
  const c = useTema().cores;
  return <View style={[s.avatar, { backgroundColor: c.superficie, borderColor: c.borda }]}><Icone nome="sparkles" tamanho={14} cor={c.primario} /></View>;
}

/** Trechos entre ** viram negrito. */
function Negrito({ texto, cor }: { texto: string; cor: string }) {
  return (
    <Text style={[tipo.corpo(13.5), { color: cor, lineHeight: 19 }]}>
      {texto.split("**").map((t, i) => (i % 2 ? <Text key={i} style={[tipo.corpo(13.5, "semibold"), { color: cor, lineHeight: 19 }]}>{t}</Text> : t))}
    </Text>
  );
}

function ConteudoCartao({ cartao, oculto, alerta, aoAgir }: { cartao: CartaoResposta; oculto: boolean; alerta: boolean; aoAgir: (aba: string) => void }) {
  const c = useTema().cores;
  const din = (centavos: number) => (oculto ? "R$ •••••" : formatarDinheiro(centavos));
  const destaque = cartao.destaque && (oculto ? mascarar(cartao.destaque) : cartao.destaque);
  return (
    <View>
      <View style={s.cabCard}>
        <Icone nome={alerta ? "triangle-warning" : "sparkles"} tamanho={12} cor={alerta ? c.erro : c.primario} />
        <Text style={[tipo.corpo(12.5, "semibold"), { color: c.textoSuave, lineHeight: 16, flex: 1 }]}>{cartao.cabecalho}</Text>
      </View>
      {cartao.titulo && <Text style={[tipo.corpo(12, "medium"), { color: c.textoSuave, lineHeight: 16 }]}>{cartao.titulo}</Text>}
      {cartao.valorCentavos !== undefined && <Text style={[tipo.valor(22), { color: c.texto, marginBottom: 4 }]}>{din(cartao.valorCentavos)}</Text>}
      {cartao.itens?.map((it) => (
        <View key={it.rotulo} style={s.item}>
          <View style={s.itemLinha}>
            <Text style={[tipo.corpo(13.5, "semibold"), { color: c.texto, flex: 1, lineHeight: 19 }]} numberOfLines={1}>{it.rotulo}</Text>
            {it.valorCentavos !== undefined && <Text style={[tipo.valor(13.5, false), { color: c.texto }]}>{din(it.valorCentavos)}</Text>}
            {it.pct !== undefined && <Text style={[tipo.corpo(11.5, "semibold"), { color: c.textoSuave, minWidth: 36, textAlign: "right", lineHeight: 16 }]}>{it.pct}%</Text>}
          </View>
          {it.sub && <Text style={[tipo.corpo(11.5), { color: c.textoSuave, lineHeight: 15 }]}>{oculto ? mascarar(it.sub) : it.sub}</Text>}
          {it.pct !== undefined && (
            <View style={[s.barra, { backgroundColor: c.borda }]}>
              <View style={{ width: `${Math.min(100, it.pct)}%`, height: "100%", borderRadius: 2, backgroundColor: it.pct > 100 ? c.erro : c.primario }} />
            </View>
          )}
        </View>
      ))}
      {destaque ? (
        <View style={[s.destaque, { backgroundColor: c.fundo }, !cartao.itens?.length && cartao.valorCentavos === undefined && { padding: 0, backgroundColor: "transparent", marginTop: 0 }]}>
          <Negrito texto={destaque} cor={c.texto} />
        </View>
      ) : null}
      {cartao.acao && (
        <Pressable onPress={() => aoAgir(cartao.acao!.aba)} accessibilityRole="link" hitSlop={8} style={{ marginTop: 10, alignSelf: "flex-start" }}>
          <Text style={[tipo.corpo(13, "semibold"), { color: c.primario, lineHeight: 18 }]}>{cartao.acao.rotulo} →</Text>
        </Pressable>
      )}
    </View>
  );
}

function Botao({ rotulo, pri, onPress }: { rotulo: string; pri?: boolean; onPress: () => void }) {
  const c = useTema().cores;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[s.botao, pri ? { backgroundColor: c.primario } : { borderWidth: 1, borderColor: c.borda }]}>
      <Text style={[tipo.botao(14), { color: pri ? c.sobrePrimario : c.texto }]}>{rotulo}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  cab: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 },
  logo: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  modo: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, borderWidth: 1 },
  ponto: { width: 7, height: 7, borderRadius: 4 },
  bt: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  rolo: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 14 },
  ola: { flex: 1, minHeight: 220, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 8 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 99, borderWidth: 1 },
  brilho: { position: "absolute", left: "-20%", bottom: -110 },
  grupo: { fontSize: 11, fontWeight: "600", letterSpacing: 0.6, marginBottom: 7, marginLeft: 2 },
  wrap: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, borderWidth: 1 },
  eu: { alignSelf: "flex-end", maxWidth: "80%", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  linhaIA: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  colIA: { flex: 1, minWidth: 0, gap: 4 },
  card: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, elevation: 2 },
  cabCard: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  item: { marginTop: 9, gap: 2 },
  itemLinha: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  barra: { height: 4, borderRadius: 2, marginTop: 4, overflow: "hidden" },
  destaque: { marginTop: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  sug: { alignSelf: "flex-end", maxWidth: "85%", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, borderWidth: 1 },
  nota: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderStyle: "dashed", lineHeight: 16 },
  hora: { fontSize: 10.5, marginLeft: 4, opacity: 0.8 },
  // marginBottom deixa a barra acima das duas cápsulas flutuantes (bottom 20 + ~60 de altura)
  entrada: { flexDirection: "row", alignItems: "center", gap: 6, marginHorizontal: 14, marginBottom: 92, padding: 6, borderRadius: 99, borderWidth: 1, elevation: 6 },
  campo: { flex: 1, minWidth: 0, paddingVertical: 8, paddingHorizontal: 4 },
  redondo: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  acoes: { flexDirection: "row", gap: 8 },
  botao: { flex: 1, height: 46, borderRadius: 99, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
});
