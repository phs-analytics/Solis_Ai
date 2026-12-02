import React, { useCallback, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useReducedMotion } from "react-native-reanimated";
import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { PERFIL_VAZIO, calcularConquistas, flexaoDe, papelInvestidor, type Conquista, type Divida, type Perfil as PerfilT } from "@solis/core";
import { lerFatosConquistas, lerPerfil, listarDividas, listarMetas, salvarPerfil, salvarPrivacidade } from "@solis/dados";
import { useBanco } from "../contexto/BancoContext";
import { useOculto } from "../contexto/OcultoContext";
import { SafeScreen } from "../components/SafeScreen";
import { Texto as Text } from "../components/Texto";
import { Tocavel } from "../components/Tocavel";
import { Icone } from "../components/Icone";
import { NavIcone } from "../components/NavIcone";
import { medir, type Origem } from "../components/PopOut";
import { tipo, useTema } from "../theme";
import { paraBR } from "../perfil/opcoes";
import { CardIdentidadePerfil } from "../components/perfil/CardIdentidadePerfil";
import { EditarPerfilModal } from "../components/perfil/EditarPerfilModal";
import { SecaoConquistas, type ProgressoMetas } from "../components/perfil/SecaoConquistas";
import { AVISO_PERFIL_INVESTIDOR, PopOutTesteInvestidor, SOBRE_PERFIL } from "../components/perfil/PopOutTesteInvestidor";
import { GestaoDividas } from "../components/perfil/GestaoDividas";
import { Secao } from "../components/perfil/ui";

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const mesAno = (iso?: string) => (iso ? `${MESES[new Date(iso).getMonth()]}/${new Date(iso).getFullYear()}` : "agora");
type Medivel = Parameters<typeof medir>[0];
const METAS_VAZIO: ProgressoMetas = { guardadoCentavos: 0, alvoCentavos: 0, mediaPct: 0, ativas: 0 };

/** Só apaga arquivos que o próprio Solis copiou para a pasta privada (nunca a foto original da galeria). */
function apagarFotoAntiga(uri?: string) {
  if (!uri || !uri.startsWith(Paths.document.uri)) return;
  try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* foto já não existe */ }
}

export function Perfil() {
  const banco = useBanco();
  const c = useTema().cores;
  const nav = useNavigation();
  const reduzir = useReducedMotion();
  const { oculto, setOculto } = useOculto();
  const [perfil, setPerfil] = useState<PerfilT>(PERFIL_VAZIO);
  const [dividas, setDividas] = useState<Divida[]>([]);
  const [conquistas, setConquistas] = useState<Conquista[]>([]);
  const [metas, setMetas] = useState<ProgressoMetas>(METAS_VAZIO);
  const [origem, setOrigem] = useState<Origem | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [editando, setEditando] = useState(false);
  const [testando, setTestando] = useState(false);
  const refEditar = useRef<Medivel | null>(null);
  const refTeste = useRef<Medivel | null>(null);

  const carregar = useCallback(async () => {
    const [p, ds, fatos, todas] = await Promise.all([lerPerfil(banco), listarDividas(banco), lerFatosConquistas(banco), listarMetas(banco, true)]);
    setPerfil(p ?? PERFIL_VAZIO);
    setCarregado(true);
    setDividas(ds);
    setConquistas(calcularConquistas(fatos));
    const ativas = todas.filter((m) => !m.concluida && m.alvoCentavos > 0);
    setMetas({
      guardadoCentavos: todas.reduce((s, m) => s + m.atualCentavos, 0),
      alvoCentavos: todas.reduce((s, m) => s + m.alvoCentavos, 0),
      mediaPct: ativas.length ? ativas.reduce((s, m) => s + Math.min(1, m.atualCentavos / m.alvoCentavos), 0) / ativas.length : 0,
      ativas: ativas.length,
    });
  }, [banco]);
  // Primeiro desenha o esqueleto; os dados chegam no quadro seguinte, sem travar a abertura.
  useFocusEffect(useCallback(() => {
    const quadro = requestAnimationFrame(() => { carregar().catch(() => {}); });
    return () => cancelAnimationFrame(quadro);
  }, [carregar]));

  const guardar = async (p: PerfilT) => { await salvarPerfil(banco, p); setPerfil(p); };

  const trocarFoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    const asset = r.canceled ? null : r.assets[0];
    if (!asset) return;
    try {
      // Copia para a pasta privada do app: a galeria pode apagar ou mover a original.
      const destino = new File(Paths.document, `perfil-${Date.now()}.jpg`);
      await new File(asset.uri).copy(destino);
      apagarFotoAntiga(perfil.fotoUri);
      await guardar({ ...perfil, fotoUri: destino.uri });
    } catch {
      Alert.alert("Foto", "Não deu para usar essa foto. Tente outra.");
    }
  };
  const removerFoto = async () => {
    apagarFotoAntiga(perfil.fotoUri);
    const { fotoUri: _, ...resto } = perfil;
    await guardar(resto);
  };

  const flexao = flexaoDe(perfil.pronomes);
  const papel = perfil.perfilInvestidor ? papelInvestidor(flexao, perfil.perfilInvestidor) : "";
  const nascimento = paraBR(perfil.nascimento);

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.topo}>
          <Tocavel onPress={() => nav.navigate("Inicio" as never)} style={[s.redondo, { borderColor: c.borda, backgroundColor: c.superficie }]} accessibilityRole="button" accessibilityLabel="Voltar para o início">
            <Icone nome="angle-small-left" tamanho={22} cor={c.texto} />
          </Tocavel>
          <Text style={{ ...tipo.display(20), color: c.texto, flex: 1, textAlign: "center" }} accessibilityRole="header">Seu perfil</Text>
          <Tocavel onPress={() => setOculto((x) => { salvarPrivacidade(!x).catch(() => {}); return !x; })} style={[s.redondo, { borderColor: c.borda, backgroundColor: c.superficie }]}
            accessibilityRole="switch" accessibilityState={{ checked: oculto }} accessibilityLabel={oculto ? "Mostrar valores" : "Esconder valores"}>
            <NavIcone nome="eye" riscado={oculto} tamanho={18} cor={c.texto} play={0} />
          </Tocavel>
        </View>

        {!carregado ? <Esqueleto /> : (<>
        <View ref={(r: unknown) => { refEditar.current = r as Medivel | null; }} collapsable={false}>
          <CardIdentidadePerfil
            d={{
              apelido: perfil.apelido, nomeCompleto: perfil.nomeCompleto, genero: perfil.genero, pronomes: perfil.pronomes.join(", "),
              nascimento: oculto && nascimento ? "••/••/••••" : nascimento, membroDesde: mesAno(perfil.concluidoEm),
              fotoUri: perfil.fotoUri,
            }}
            aoEditar={async () => { setOrigem(await medir(refEditar.current)); setEditando(true); }}
          />
        </View>

        <SecaoConquistas metas={metas} conquistas={conquistas} oculto={oculto} reduzir={reduzir} />

        <Secao titulo="Perfil de investidor">
          <View ref={(r: unknown) => { refTeste.current = r as Medivel | null; }} collapsable={false} style={[s.cartao, { backgroundColor: c.superficie, borderColor: c.borda }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={[s.icone, { backgroundColor: c.primarioSuave }]}><Icone nome="shield-check" tamanho={20} cor={c.primario} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>Seu perfil hoje</Text>
                <Text style={{ ...tipo.display(20), color: c.texto }}>{papel || "Ainda não definido"}</Text>
              </View>
            </View>
            <Text style={{ ...tipo.corpo(14), color: c.texto, marginTop: 12 }}>
              {perfil.perfilInvestidor ? SOBRE_PERFIL[perfil.perfilInvestidor] : "Responda 3 perguntas rápidas para saber como você lida com risco."}
            </Text>
            <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 8 }}>{AVISO_PERFIL_INVESTIDOR}</Text>
            <Tocavel onPress={async () => { setOrigem(await medir(refTeste.current)); setTestando(true); }}
              style={[s.botao, { borderColor: c.primario }]} accessibilityRole="button">
              <Text style={{ ...tipo.corpo(14, "semibold"), color: c.primario }}>{perfil.perfilInvestidor ? "Refazer teste" : "Fazer o teste"}</Text>
            </Tocavel>
          </View>
        </Secao>

        <GestaoDividas banco={banco} dividas={dividas} oculto={oculto} reduzir={reduzir} aoMudar={() => { carregar().catch(() => {}); }} />

        <Text style={{ ...tipo.corpo(12), color: c.textoSuave, textAlign: "center", marginTop: 28 }}>
          Tudo o que está aqui fica só neste celular, no cofre protegido pela sua senha.
        </Text>
        </>)}
      </ScrollView>

      <EditarPerfilModal aberto={editando} origem={origem} perfil={perfil} aoFechar={() => setEditando(false)}
        aoSalvar={(p) => { guardar(p).then(() => setEditando(false)).catch(() => {}); }}
        aoTrocarFoto={() => { trocarFoto().catch(() => {}); }} aoRemoverFoto={() => { removerFoto().catch(() => {}); }} />
      <PopOutTesteInvestidor aberto={testando} origem={origem} perfil={perfil} reduzir={reduzir} aoFechar={() => setTestando(false)}
        aoSalvar={(p) => { guardar(p).then(() => setTestando(false)).catch(() => {}); }} />
    </SafeScreen>
  );
}

/** Blocos cinza no lugar do conteúdo, para a tela aparecer na hora enquanto os dados chegam. */
function Esqueleto() {
  const c = useTema().cores;
  const bloco = (h: number, mt = 0) => <View style={{ height: h, borderRadius: 22, backgroundColor: c.superficie, borderWidth: 1, borderColor: c.borda, marginTop: mt }} />;
  return <View accessibilityLabel="Carregando o perfil" accessibilityRole="progressbar">{bloco(250)}{bloco(170, 28)}{bloco(150, 28)}{bloco(120, 28)}</View>;
}

const s = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  topo: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 18 },
  redondo: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  cartao: { borderRadius: 22, borderWidth: 1, padding: 16 },
  icone: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  botao: { marginTop: 14, minHeight: 48, borderRadius: 999, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
