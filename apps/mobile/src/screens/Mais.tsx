/**
 * Aba Mais — Configurações do Solis.
 * Layout em cards agrupados por seção, sem configurações de perfil (tela separada futura).
 */
import React, { useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { lerTema, salvarTema, apagarTudo, apagarDadosSolisAI, conferirSenhaComLimite } from "@solis/dados";
import type { PreferenciaTema } from "@solis/dados";
import { SafeScreen } from "../components/SafeScreen";
import { Icone } from "../components/Icone";
import type { NomeIcone } from "../components/Icone";
import { Texto as Text } from "../components/Texto";
import { useTema, aplicarPreferenciaTema } from "../theme";
import { useAccent, CORES_DESTAQUE } from "../contexto/AccentContext";
import { modeloExiste, baixarModelo, removerModelo, liberarModelo } from "../ia/llm";
import { CertezaPopOut } from "../components/CertezaPopOut";
import { useBanco } from "../contexto/BancoContext";
import { medir, type Origem } from "../components/PopOut";
import { useAcoesApp } from "../contexto/AcoesApp";
import type { RootStackParams } from "../navigation";

type StatusIA = "verificando" | "inativo" | "baixando" | "ativo" | "erro";

/** Card agrupado no estilo iOS Settings — itens com divisórias internas */
function GrupoCard({ children }: { children: React.ReactNode }) {
  const c = useTema().cores;
  return (
    <View style={[gc.card, { backgroundColor: c.superficie, borderColor: c.borda }]}>
      {React.Children.map(children, (filho, i) => {
        const ultimo = i === React.Children.count(children) - 1;
        return (
          <View>
            {filho}
            {!ultimo && <View style={[gc.div, { backgroundColor: c.borda }]} />}
          </View>
        );
      })}
    </View>
  );
}

/** Linha de navegação → */
function LinhaNav({ icone, titulo, desc, cor, onPress, value }: {
  icone: NomeIcone; titulo: string; desc?: string; cor?: string; onPress?: () => void; value?: React.ReactNode;
}) {
  const { font, cores: c } = useTema();
  return (
    <Pressable onPress={onPress} style={ln.row} accessibilityRole={onPress ? "button" : "none"} accessibilityLabel={titulo}>
      <View style={[ln.iconeBox, { backgroundColor: (cor ?? c.primario) + "20" }]}>
        <Icone nome={icone} tamanho={16} cor={cor ?? c.primario} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[font.corpo, { color: c.texto, fontWeight: "600" }]}>{titulo}</Text>
        {desc && <Text style={[font.legenda, { color: c.textoSuave, marginTop: 1 }]}>{desc}</Text>}
      </View>
      {value ?? (onPress && <Text style={{ color: c.textoSuave, fontSize: 18 }}>›</Text>)}
    </Pressable>
  );
}

/** Miniatura visual de tema para o seletor */
function MiniaturaPhone({ escuro, misto }: { escuro: boolean; misto?: boolean }) {
  return (
    <View style={[mp.phone, { overflow: "hidden" }]}>
      {misto ? (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#F6F2EA", width: "50%" }]} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#1B2632", left: "50%" as unknown as number }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: escuro ? "#1B2632" : "#F6F2EA" }]} />
      )}
      <View style={[mp.notch, { backgroundColor: misto ? "rgba(128,128,128,0.3)" : escuro ? "#1B2632" : "#F6F2EA" }]}>
        <View style={mp.pil} />
      </View>
      <View style={{ marginTop: 10, paddingHorizontal: 5, gap: 3 }}>
        <View style={[mp.b, { width: "60%", backgroundColor: escuro || misto ? "#FFB162" : "#EF6C00" }]} />
        <View style={[mp.b, { width: "80%", backgroundColor: escuro || misto ? "#2C3B4D" : "#E4DDCF" }]} />
        <View style={[mp.b, { width: "50%", backgroundColor: escuro || misto ? "#2C3B4D" : "#E4DDCF" }]} />
      </View>
    </View>
  );
}

export function Mais() {
  const tema = useTema();
  const c = tema.cores;
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { primario, sobrePrimario, corId } = useAccent();

  const [statusIA, setStatusIA] = useState<StatusIA>("verificando");
  const [progresso, setProgresso] = useState(0);
  const abortRef = React.useRef<AbortController | null>(null);
  const [temaEscolhido, setTemaEscolhido] = useState<PreferenciaTema>("sistema");

  useEffect(() => {
    setStatusIA(modeloExiste() ? "ativo" : "inativo");
    lerTema().then(setTemaEscolhido).catch(() => {});
  }, []);

  function escolherTema(v: PreferenciaTema) {
    setTemaEscolhido(v);
    aplicarPreferenciaTema(v);
    salvarTema(v).catch(() => {});
  }

  async function ativarIA() {
    Alert.alert("Ativar IA avançada", "Vai baixar cerca de 1,1 GB. Recomendamos usar Wi-Fi. Continuar?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Baixar",
        onPress: async () => {
          const ctrl = new AbortController();
          abortRef.current = ctrl;
          setStatusIA("baixando");
          setProgresso(0);
          try {
            await baixarModelo(({ baixado, total }) => setProgresso(total > 0 ? Math.round((baixado / total) * 100) : 0), ctrl.signal);
            setStatusIA("ativo");
          } catch {
            setStatusIA("erro");
          }
        },
      },
    ]);
  }

  const banco = useBanco();
  const [removerIAAberto, setRemoverIAAberto] = useState(false);
  const [origemIA, setOrigemIA] = useState<Origem | null>(null);
  const alvoIA = React.useRef<Parameters<typeof medir>[0] | null>(null);
  async function desativarIA() { setOrigemIA(await medir(alvoIA.current)); setRemoverIAAberto(true); }
  /** Apaga o modelo do aparelho e tudo que a Solis AI guardou no banco. Devolve erro ou null. */
  async function removerSolisAIAgora(): Promise<string | null> {
    try {
      abortRef.current?.abort();
      removerModelo();
      await apagarDadosSolisAI(banco);
      if (modeloExiste()) return "Não deu para apagar o modelo. Tente de novo.";
      setStatusIA("inativo"); setProgresso(0);
      return null;
    } catch {
      return "Não deu para remover agora. Tente de novo.";
    }
  }

  const { apagouTudo } = useAcoesApp();
  const [apagarAberto, setApagarAberto] = useState(false);
  const [origemApagar, setOrigemApagar] = useState<Origem | null>(null);
  const alvoApagar = React.useRef<Parameters<typeof medir>[0] | null>(null);
  async function abrirApagar() { setOrigemApagar(await medir(alvoApagar.current)); setApagarAberto(true); }
  /** Devolve uma mensagem de erro, ou null quando apagou e o app voltou ao cadastro. */
  async function apagarTudoAgora(senha: string): Promise<string | null> {
    try {
      await conferirSenhaComLimite(senha);
    } catch (e) {
      return e instanceof Error ? `${e.message} Nada foi apagado.` : "Não deu para conferir a senha.";
    }
    try {
      abortRef.current?.abort();
      liberarModelo();
      const restos = await apagarTudo();
      if (restos.length) return `Não deu para apagar tudo (${restos.join(", ")}). Tente de novo.`;
      apagouTudo();
      return null;
    } catch {
      return "Não deu para apagar agora. Tente de novo.";
    }
  }

  const corInfo = CORES_DESTAQUE.find((x) => x.id === corId);
  const labelStatus: Record<StatusIA, string> = {
    verificando: "Verificando...", inativo: "Não ativada",
    baixando: `Baixando… ${progresso}%`, ativo: "Ativa no aparelho (~1,1 GB)",
    erro: "Erro no download — tente novamente",
  };

  const OPCOES_TEMA: Array<{ id: PreferenciaTema; rotulo: string }> = [
    { id: "sistema", rotulo: "Sistema" }, { id: "claro", rotulo: "Claro" }, { id: "escuro", rotulo: "Escuro" },
  ];

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
        {/* Cabeçalho */}
        <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}>
          <Text style={[tema.font.titulo, { color: c.texto, fontSize: 26, fontWeight: "800" }]}>Configurações</Text>
        </View>

        {/* ── Seção 1: Aparência ─────────────────────── */}
        <Secao titulo="APARÊNCIA">
          {/* Seletor de tema — 3 miniaturas */}
          <View style={[gc.card, { backgroundColor: c.superficie, borderColor: c.borda, padding: 14 }]}>
            <Text style={[tema.font.legenda, { color: c.textoSuave, marginBottom: 10 }]}>Modo de tema</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {OPCOES_TEMA.map(({ id, rotulo }) => {
                const on = temaEscolhido === id;
                return (
                  <Pressable key={id} onPress={() => escolherTema(id)} style={[s.gradeItem, on && { borderColor: primario }]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                    <MiniaturaPhone escuro={id === "escuro"} misto={id === "sistema"} />
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 }}>
                      {on && <View style={[s.checkDot, { backgroundColor: primario }]} />}
                      <Text style={{ color: on ? primario : c.textoSuave, fontSize: 11, fontWeight: on ? "700" : "500" }}>{rotulo}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Personalizar cores e fonte */}
          <GrupoCard>
            <LinhaNav
              icone="flask"
              titulo="Personalizar cores e fonte"
              desc={`${corInfo?.nome ?? "Amarelo Solis"} • Texto padrão`}
              onPress={() => nav.navigate("AparenciaConfig")}
            />
          </GrupoCard>
        </Secao>

        {/* ── Seção 2: IA & APIs ─────────────────────── */}
        <Secao titulo="INTELIGÊNCIA ARTIFICIAL & APIS">
          {/* Card Solis AI avançada */}
          <View style={[gc.card, { backgroundColor: c.superficie, borderColor: c.borda, padding: 14, gap: 10 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={[ln.iconeBox, { backgroundColor: primario + "20" }]}>
                <Icone nome="sparkles" tamanho={16} cor={primario} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[tema.font.corpo, { color: c.texto, fontWeight: "700" }]}>Solis AI avançada</Text>
                <Text style={[tema.font.legenda, { color: statusIA === "erro" ? c.erro : c.textoSuave }]}>
                  {labelStatus[statusIA]}
                </Text>
              </View>
              {(statusIA === "inativo" || statusIA === "erro") && (
                <Pressable style={[s.botaoIA, { backgroundColor: primario }]} onPress={ativarIA} accessibilityRole="button" accessibilityLabel="Ativar IA avançada">
                  <Text style={{ color: sobrePrimario, fontWeight: "700", fontSize: 13 }}>Ativar</Text>
                </Pressable>
              )}
              {statusIA === "ativo" && (
                <Pressable ref={(r) => { alvoIA.current = r as Parameters<typeof medir>[0] | null; }} style={[s.botaoIA, { backgroundColor: c.erro }]} onPress={desativarIA} accessibilityRole="button" accessibilityLabel="Remover Solis AI avançada">
                  <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>Remover</Text>
                </Pressable>
              )}
            </View>
            {statusIA === "baixando" && (
              <View style={[s.barraFundo, { backgroundColor: c.borda }]}>
                <View style={[s.barraPreench, { backgroundColor: primario, width: `${progresso}%` as unknown as number }]} />
              </View>
            )}
            {statusIA === "inativo" && (
              <Text style={[tema.font.legenda, { color: c.textoSuave }]}>
                Modelo Qwen2.5-1.5B rodando localmente. Seus dados nunca saem do aparelho.
              </Text>
            )}
          </View>

          <GrupoCard>
            <LinhaNav icone="key" titulo="APIs e Integrações" desc="Pluggy, brapi.dev e conexões externas" onPress={() => nav.navigate("ApisVinculadas")} />
          </GrupoCard>
        </Secao>

        <Secao titulo="PLANEJAMENTO">
          <GrupoCard>
            <LinhaNav icone="file-invoice" titulo="Orçamento do mês" desc="Limite por categoria e quanto dá para gastar por dia" onPress={() => nav.navigate("Orcamento")} />
            <LinhaNav icone="arrows-repeat" titulo="Contas fixas" desc="Aluguel, luz, salário: previsão e lembrete" onPress={() => nav.navigate("Recorrentes")} />
          </GrupoCard>
        </Secao>

        {/* ── Seção 3: Preferências ─────────────────── */}
        <Secao titulo="PREFERÊNCIAS">
          <GrupoCard>
            <LinhaNav icone="book" titulo="Idioma" desc="Português (Brasil)" onPress={() => nav.navigate("IdiomaConfig")} />
            <LinhaNav icone="triangle-warning" titulo="Notificações" desc="Avisos da última semana: gastos grandes, metas e sincronização" onPress={() => nav.navigate("App", { screen: "Inicio", params: { notificacoes: Date.now() } } as never)} />
          </GrupoCard>
        </Secao>

        {/* ── Seção 4: Dados e Segurança ────────────── */}
        <Secao titulo="DADOS E SEGURANÇA">
          <GrupoCard>
            <LinhaNav icone="arrow-down-left" titulo="Importar extrato" desc="Arquivo OFX ou CSV do seu banco" onPress={() => nav.navigate("Importacao")} />
            <LinhaNav icone="arrow-up-right" titulo="Exportar backup cifrado" desc="Arquivo .solis protegido pela sua senha" onPress={() => nav.navigate("ExportarBackup")} />
            <LinhaNav icone="lock" titulo="Segurança do cofre" desc="Alterar senha mestra e biometria" onPress={() => nav.navigate("SegurancaCofre")} />
          </GrupoCard>
          <GrupoCard>
            <View ref={(r) => { alvoApagar.current = r as Parameters<typeof medir>[0] | null; }} collapsable={false}><LinhaNav icone="cross-small" titulo="Apagar todos os dados" cor={c.erro} onPress={abrirApagar} /></View>
          </GrupoCard>
        </Secao>

        {/* ── Seção 5: Legal e Sobre ────────────────── */}
        <Secao titulo="LEGAL E SOBRE">
          <GrupoCard>
            <LinhaNav icone="shield-check" titulo="Privacidade e termos" desc="LGPD, política e termos de uso" onPress={() => nav.navigate("PrivacidadeTermos")} />
            <LinhaNav
              icone="interrogation"
              titulo="Sobre o Solis"
              desc="v0.10.1 • Offline-first • Apache-2.0"
              onPress={() =>
                Alert.alert(
                  "Sobre o Solis",
                  "Solis — organização financeira para todos.\n\nVersão 0.10.1 (beta)\nCódigo aberto sob a licença Apache-2.0.\nÍcones: Uicons by Flaticon.\n\nSem anúncios, sem rastreadores, sem recomendação de investimentos.",
                  [{ text: "Fechar" }, { text: "Ver código", onPress: () => Linking.openURL("https://github.com/phs-analytics/Solis_Ai") }]
                )
              }
            />
          </GrupoCard>
        </Secao>
      </ScrollView>
      <CertezaPopOut aberto={apagarAberto} origem={origemApagar} aoFechar={() => setApagarAberto(false)} aoApagar={apagarTudoAgora} pedirSenha
        titulo="Apagar todos os dados" pergunta="Tem certeza?" aviso="Isso não tem volta. Nada fica guardado em outro lugar." botao="Apagar tudo agora"
        itens={["Contas, lançamentos, cartões, metas, orçamento e dívidas", "Seu perfil, a foto e o histórico do chat com a Solis AI", "Senha, biometria e chaves (Meu Pluggy e brapi)", "Preferências, backups temporários e o modelo da Solis AI baixado"]}
        notaFinal="Depois você volta para a tela de cadastro, como no primeiro uso."
        atalho={{ texto: "Quer guardar uma cópia? Exporte um backup antes", aoTocar: () => setTimeout(() => nav.navigate("ExportarBackup"), 300) }} />
      <CertezaPopOut aberto={removerIAAberto} origem={origemIA} aoFechar={() => setRemoverIAAberto(false)} aoApagar={removerSolisAIAgora}
        aoConcluir={() => { setRemoverIAAberto(false); Alert.alert("Solis AI avançada removida", "O modelo, o histórico do chat e a memória foram apagados deste celular. A Solis AI básica continua funcionando."); }}
        titulo="Remover Solis AI avançada" pergunta="Remover do celular?" aviso="Para usar de novo, é preciso baixar o modelo outra vez (~1,1 GB)." botao="Remover tudo da Solis AI"
        itens={["O modelo de IA baixado (~1,1 GB)", "O histórico das suas conversas com a Solis AI", "A análise da semana e a memória da Solis AI", "Juros e notícias de dívidas guardados para ela"]}
        notaFinal="Seus lançamentos, contas, perfil e dívidas ficam como estão. A Solis AI básica, sem o modelo, continua respondendo sobre os seus dados." />
    </SafeScreen>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const c = useTema().cores;
  return (
    <View style={{ paddingHorizontal: 20, marginBottom: 24 }}>
      <Text style={{ color: c.textoSuave, fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 10 }}>{titulo}</Text>
      <View style={{ gap: 10 }}>{children}</View>
    </View>
  );
}

// estilos compartilhados
const gc = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  div: { height: StyleSheet.hairlineWidth, marginLeft: 50 },
});

const ln = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  iconeBox: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});

const mp = StyleSheet.create({
  phone: { width: 56, height: 80, borderRadius: 10, borderWidth: 1, borderColor: "rgba(128,128,128,0.25)" },
  notch: { height: 9, alignItems: "center", justifyContent: "center" },
  pil: { width: 14, height: 3, borderRadius: 2, backgroundColor: "rgba(128,128,128,0.4)" },
  b: { height: 4, borderRadius: 2 },
});

const s = StyleSheet.create({
  gradeItem: { flex: 1, borderRadius: 12, borderWidth: 1.5, borderColor: "transparent", alignItems: "center", paddingVertical: 8 },
  checkDot: { width: 8, height: 8, borderRadius: 4 },
  botaoIA: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  barraFundo: { height: 4, borderRadius: 2, overflow: "hidden" },
  barraPreench: { height: 4, borderRadius: 2 },
});
