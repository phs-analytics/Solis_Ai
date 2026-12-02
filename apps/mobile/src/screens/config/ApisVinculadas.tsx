/**
 * Sub-tela: APIs e Integrações vinculadas
 * Pluggy (bancário) + brapi.dev (cotações de mercado)
 */
import React, { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { Texto as Text, Entrada as TextInput } from "../../components/Texto";
import { SafeScreen } from "../../components/SafeScreen";
import { Icone } from "../../components/Icone";
import { useTema } from "../../theme";
import { useAccent } from "../../contexto/AccentContext";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParams } from "../../navigation";
import {
  lerConsentimentoCotacoes, salvarConsentimentoCotacoes,
  lerChaveBrapi, salvarChaveBrapi,
} from "@solis/dados";
import { lerCredenciaisPluggy } from "@solis/dados";
import { ConectarApisPopOut } from "../../components/ConectarApisPopOut";

function SecaoTitulo({ titulo }: { titulo: string }) {
  const c = useTema().cores;
  return <Text style={{ color: c.textoSuave, fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 8, marginTop: 20 }}>{titulo}</Text>;
}

function CardItem({ children, primeiro, ultimo }: { children: React.ReactNode; primeiro?: boolean; ultimo?: boolean }) {
  const c = useTema().cores;
  return (
    <View style={[ci.item, { backgroundColor: c.superficie, borderColor: c.borda, borderTopLeftRadius: primeiro ? 14 : 0, borderTopRightRadius: primeiro ? 14 : 0, borderBottomLeftRadius: ultimo ? 14 : 0, borderBottomRightRadius: ultimo ? 14 : 0, borderTopWidth: primeiro ? StyleSheet.hairlineWidth : 0, borderBottomWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth }]}>
      {children}
    </View>
  );
}

export function ApisVinculadas() {
  const tema = useTema();
  const c = tema.cores;
  const { primario, sobrePrimario } = useAccent();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();

  const [cotacoesOnline, setCotacoesOnline] = useState(true);
  const [chaveBrapi, setChaveBrapi] = useState("");
  const [chaveSalva, setChaveSalva] = useState(false);
  const [pluggyConectado, setPluggyConectado] = useState(false);
  const [apisAberto, setApisAberto] = useState(false);

  useEffect(() => {
    lerConsentimentoCotacoes().then(setCotacoesOnline).catch(() => {});
    lerChaveBrapi().then((k) => setChaveSalva(!!k)).catch(() => {});
    lerCredenciaisPluggy().then((c) => setPluggyConectado(!!c)).catch(() => {});
  }, []);

  function alternarCotacoes(ativo: boolean) {
    setCotacoesOnline(ativo);
    salvarConsentimentoCotacoes(ativo).catch(() => setCotacoesOnline(!ativo));
  }

  async function guardarChaveBrapi() {
    const v = chaveBrapi.trim();
    await salvarChaveBrapi(v || null);
    setChaveSalva(!!v);
    setChaveBrapi("");
    Alert.alert(
      v ? "Chave salva" : "Chave removida",
      v ? "Histórico de qualquer ativo já aparece em Investimentos." : "Histórico disponível só para os ativos de teste da brapi."
    );
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingTop: 20, paddingBottom: 4 }}>
          <Text style={[tema.font.titulo, { color: c.texto, fontSize: 22, fontWeight: "800", marginBottom: 4 }]}>APIs e Integrações</Text>
          <Text style={[tema.font.legenda, { color: c.textoSuave }]}>Conexões externas opcionais. Você tem controle total.</Text>
        </View>

        {/* Pluggy */}
        <SecaoTitulo titulo="CONEXÃO BANCÁRIA" />
        <CardItem primeiro ultimo>
          {/* Sem conexão: o mesmo pop-out do cadastro. Conectado: a tela de buscar agora e desconectar. */}
          <Pressable onPress={() => (pluggyConectado ? nav.navigate("ConexaoBancaria") : setApisAberto(true))} style={ci.row} accessibilityRole="button">
            <View style={[ci.iconeBox, { backgroundColor: pluggyConectado ? primario + "20" : c.fundo }]}>
              <Icone nome="bank" tamanho={18} cor={pluggyConectado ? primario : c.textoSuave} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[tema.font.corpo, { color: c.texto, fontWeight: "600" }]}>Meu Pluggy</Text>
              <Text style={[tema.font.legenda, { color: pluggyConectado ? primario : c.textoSuave }]}>
                {pluggyConectado ? "Conectado — sincroniza 1×/dia" : "Não configurado"}
              </Text>
            </View>
            <Text style={{ color: c.textoSuave, fontSize: 18 }}>›</Text>
          </Pressable>
          {pluggyConectado && (
            <View style={[ci.aviso, { backgroundColor: primario + "15", borderColor: primario + "40" }]}>
              <Icone nome="interrogation" tamanho={12} cor={primario} />
              <Text style={{ color: primario, fontSize: 11, flex: 1 }}>A Pluggy vê seus dados bancários. Nunca enviamos esses dados para outros serviços.</Text>
            </View>
          )}
        </CardItem>

        {/* brapi */}
        <SecaoTitulo titulo="COTAÇÕES DE MERCADO" />
        <CardItem primeiro>
          <View style={[ci.row, { paddingVertical: 14 }]}>
            <View style={[ci.iconeBox, { backgroundColor: cotacoesOnline ? primario + "20" : c.fundo }]}>
              <Icone nome="chart-pie" tamanho={18} cor={cotacoesOnline ? primario : c.textoSuave} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[tema.font.corpo, { color: c.texto, fontWeight: "600" }]}>Buscar cotações online</Text>
              <Text style={[tema.font.legenda, { color: c.textoSuave }]}>Códigos dos ativos vão à brapi.dev. Também baixa juros do Banco Central e notícias do gov.br sobre dívidas (nada seu é enviado)</Text>
            </View>
            <Switch value={cotacoesOnline} onValueChange={alternarCotacoes} accessibilityLabel="Buscar cotações online"
              thumbColor={sobrePrimario} trackColor={{ false: c.borda, true: primario }} />
          </View>
        </CardItem>
        <CardItem ultimo>
          <View style={{ padding: 14, gap: 8 }}>
            <Text style={[tema.font.corpo, { color: c.texto, fontWeight: "600" }]}>Chave da brapi (opcional)</Text>
            <Text style={[tema.font.legenda, { color: c.textoSuave }]}>
              {chaveSalva
                ? "Chave salva. Histórico de qualquer ativo disponível."
                : "Sem chave, histórico disponível só para ativos de teste. Crie uma chave grátis em brapi.dev."}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <TextInput
                value={chaveBrapi}
                onChangeText={setChaveBrapi}
                placeholder={chaveSalva ? "Nova chave (vazio remove)" : "Cole sua chave"}
                placeholderTextColor={c.textoSuave}
                secureTextEntry autoCapitalize="none" autoCorrect={false}
                style={{ flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: c.borda, paddingHorizontal: 12, color: c.texto, fontSize: 13 }}
                accessibilityLabel="Chave da brapi"
              />
              <Pressable onPress={guardarChaveBrapi}
                style={{ height: 40, paddingHorizontal: 14, borderRadius: 10, backgroundColor: primario, justifyContent: "center" }}
                accessibilityRole="button">
                <Text style={{ color: sobrePrimario, fontWeight: "700", fontSize: 13 }}>
                  {chaveBrapi.trim() || !chaveSalva ? "Salvar" : "Remover"}
                </Text>
              </Pressable>
            </View>
          </View>
        </CardItem>
      </ScrollView>
      <ConectarApisPopOut aberto={apisAberto} aoFechar={() => setApisAberto(false)}
        aoSalvo={(resumo) => { setApisAberto(false); lerCredenciaisPluggy().then((cr) => setPluggyConectado(!!cr)).catch(() => {}); lerChaveBrapi().then((k) => setChaveSalva(!!k)).catch(() => {}); Alert.alert("Conectado", resumo); }} />
    </SafeScreen>
  );
}

const ci = StyleSheet.create({
  item: { overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  iconeBox: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  aviso: { flexDirection: "row", alignItems: "flex-start", gap: 6, padding: 10, marginHorizontal: 14, marginBottom: 10, borderRadius: 8, borderWidth: 1 },
});
