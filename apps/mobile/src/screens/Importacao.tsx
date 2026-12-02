import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as DocumentPicker from "expo-document-picker";
import { Texto as Text } from "../components/Texto";
import { SafeScreen } from "../components/SafeScreen";
import { Icone } from "../components/Icone";
import { Tocavel } from "../components/Tocavel";
import { tipo, useTema } from "../theme";
import { useBanco } from "../contexto/BancoContext";
import { parseOFX, parseCSV, hashLancamento, filtrarDuplicatas } from "@solis/core";
import { listarContas, criarLancamento, listarLancamentos } from "@solis/dados";
import type { Conta } from "@solis/dados";
import { formatarDinheiro } from "../utils/dinheiro";
import { Aviso, BotaoPrincipal, Cabecalho, Cartao, Linha, SecaoTitulo } from "./config/kit";

type Etapa = "selecionar" | "preview" | "concluido";

type LancamentoPreview = {
  hash: string;
  data: string;
  valorCentavos: number;
  descricao: string;
  duplicado: boolean;
};

const dataBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
const MAX_ARQUIVO_BYTES = 5 * 1024 * 1024;

export function Importacao() {
  const c = useTema().cores;
  const banco = useBanco();

  const [etapa, setEtapa] = useState<Etapa>("selecionar");
  const [contas, setContas] = useState<Conta[]>([]);
  const [contaId, setContaId] = useState<string | null>(null);
  const [preview, setPreview] = useState<LancamentoPreview[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [importados, setImportados] = useState(0);
  const [importando, setImportando] = useState(false);

  async function carregarContas() {
    const cs = await listarContas(banco);
    setContas(cs);
    if (cs.length > 0 && !contaId) setContaId(cs[0]!.id);
  }

  async function selecionarArquivo(tipoArquivo: "ofx" | "csv") {
    const escolha = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (escolha.canceled || !escolha.assets[0]) return;
    const uri = escolha.assets[0].uri;
    try {
      // Extrato de verdade tem poucos KB; arquivo gigante travaria o app na leitura.
      if ((escolha.assets[0].size ?? 0) > MAX_ARQUIVO_BYTES) {
        Alert.alert("Arquivo grande demais", "O extrato pode ter até 5 MB. Exporte um período menor no app do banco.");
        return;
      }
      // shortcut: lê como UTF-8; extratos em Latin-1 podem trocar acentos — tratar se aparecer em aparelho real
      const texto = await FileSystem.readAsStringAsync(uri);
      await processar(texto, tipoArquivo);
    } catch {
      Alert.alert("Não deu para ler o arquivo", `Confira se é um arquivo ${tipoArquivo.toUpperCase()} do seu banco.`);
    } finally {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  }

  async function usarExemplo() {
    await processar(`Data;Histórico;Valor\n15/11/2026;Mercado;-120,00\n15/11/2026;Salário;3000,00`, "csv");
  }

  async function processar(texto: string, tipoArquivo: "ofx" | "csv") {
    await carregarContas();
    const resultado = tipoArquivo === "ofx" ? { ...parseOFX(texto), avisos: [] as string[] } : parseCSV(texto);
    if (resultado.lancamentos.length === 0) resultado.avisos.push("Nenhum lançamento encontrado no arquivo.");
    setAvisos(resultado.avisos);

    const existentes = await listarLancamentos(banco);
    const hashesExistentes = new Set(
      existentes.map((l) => hashLancamento(l.data, l.valorCentavos, l.descricao))
    );

    const candidatos = resultado.lancamentos.map((l) => ({
      hash: hashLancamento(l.data, l.valorCentavos, l.descricao),
      data: l.data,
      valorCentavos: l.valorCentavos,
      descricao: l.descricao,
    }));
    const { duplicados } = filtrarDuplicatas(candidatos, hashesExistentes);
    const dupHashes = new Set(duplicados.map((d) => d.hash));
    setPreview(candidatos.map((x) => ({ ...x, duplicado: dupHashes.has(x.hash) })));
    setEtapa("preview");
  }

  async function confirmarImportacao() {
    if (!contaId) { Alert.alert("Escolha uma conta"); return; }
    setImportando(true);
    try {
      const novos = preview.filter((l) => !l.duplicado);
      for (const l of novos) {
        await criarLancamento(banco, {
          contaId, valorCentavos: l.valorCentavos, descricao: l.descricao,
          categoriaId: null, data: l.data,
          tipo: l.valorCentavos >= 0 ? "receita" : "despesa", recorrente: false,
        });
      }
      setImportados(novos.length);
      setEtapa("concluido");
    } catch {
      Alert.alert("Não deu para importar", "Tente de novo. O que já foi gravado não será repetido.");
    } finally {
      setImportando(false);
    }
  }

  const recomecar = () => { setEtapa("selecionar"); setPreview([]); setAvisos([]); };

  if (etapa === "concluido") {
    return (
      <SafeScreen>
        <View style={s.centro}>
          <View style={[s.selo, { backgroundColor: `${c.sucesso}22` }]}><Icone nome="check-circle" tamanho={40} cor={c.sucesso} /></View>
          <Text style={{ ...tipo.display(22), color: c.texto, marginTop: 18, textAlign: "center" }} accessibilityLiveRegion="polite">
            {importados} lançamento{importados !== 1 ? "s" : ""} importado{importados !== 1 ? "s" : ""}
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 19, color: c.textoSuave, marginTop: 6, textAlign: "center" }}>Eles já aparecem na sua Início e em Lançamentos.</Text>
          <View style={{ alignSelf: "stretch", marginTop: 28 }}>
            <BotaoPrincipal texto="Importar outro arquivo" aoTocar={recomecar} />
          </View>
        </View>
      </SafeScreen>
    );
  }

  if (etapa === "preview") {
    const novos = preview.filter((l) => !l.duplicado);
    const dups = preview.filter((l) => l.duplicado);
    return (
      <SafeScreen>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
          <Cabecalho titulo="Prévia da importação"
            sub={`${novos.length} novo${novos.length !== 1 ? "s" : ""} · ${dups.length} duplicado${dups.length !== 1 ? "s" : ""} (serão ignorados)`} />

          {avisos.map((a, i) => <Aviso key={i} texto={a} />)}

          <SecaoTitulo titulo="CONTA DE DESTINO" />
          {contas.length === 0
            ? <Aviso texto="Você ainda não tem conta. Crie uma conta em Início antes de importar." />
            : (
              <View style={s.chips} accessibilityRole="radiogroup">
                {contas.map((ct) => {
                  const on = contaId === ct.id;
                  return (
                    <Tocavel key={ct.id} onPress={() => setContaId(ct.id)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={ct.nome}
                      style={[s.chip, { borderColor: on ? c.primario : c.borda, backgroundColor: on ? c.primario : c.superficie }]}>
                      <Text style={{ color: on ? c.sobrePrimario : c.texto, fontWeight: "600", fontSize: 14 }}>{ct.nome}</Text>
                    </Tocavel>
                  );
                })}
              </View>
            )}

          {preview.length > 0 && (
            <>
              <SecaoTitulo titulo="LANÇAMENTOS DO ARQUIVO" />
              <Cartao semRecuo>
                {preview.map((l, i) => (
                  <View key={`${l.hash}-${i}`} style={[s.linha, { opacity: l.duplicado ? 0.45 : 1 }]} accessible
                    accessibilityLabel={`${l.descricao}, ${dataBR(l.data)}, ${formatarDinheiro(l.valorCentavos)}${l.duplicado ? ", duplicado, será ignorado" : ""}`}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ ...tipo.corpo(15, "medium"), color: c.texto }} numberOfLines={1}>{l.descricao}</Text>
                      <Text style={{ fontSize: 12, color: l.duplicado ? c.aviso : c.textoSuave }}>{dataBR(l.data)}{l.duplicado ? " · duplicado" : ""}</Text>
                    </View>
                    <Text style={{ ...tipo.valor(15, false), color: l.valorCentavos >= 0 ? c.sucesso : c.texto }}>
                      {l.valorCentavos >= 0 ? "+" : "−"}{formatarDinheiro(Math.abs(l.valorCentavos))}
                    </Text>
                  </View>
                ))}
              </Cartao>
            </>
          )}

          <View style={{ marginTop: 24, gap: 10 }}>
            <BotaoPrincipal texto={`Importar ${novos.length} lançamento${novos.length !== 1 ? "s" : ""}`} aoTocar={confirmarImportacao}
              desativado={novos.length === 0 || !contaId} carregando={importando} />
            <BotaoPrincipal texto="Voltar" aoTocar={recomecar} secundario desativado={importando} />
          </View>
        </ScrollView>
      </SafeScreen>
    );
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <Cabecalho titulo="Importar extrato" sub="Traga o extrato do seu banco. Tudo é lido aqui no celular, nada é enviado." />

        <SecaoTitulo titulo="ESCOLHA O ARQUIVO" />
        <Cartao>
          <Linha icone="bank" titulo="Arquivo OFX / QFX" desc="Formato padrão dos bancos brasileiros" aoTocar={() => selecionarArquivo("ofx")} rotulo="Importar arquivo OFX" />
          <Linha icone="file-invoice" titulo="Planilha CSV" desc="Exportada do Excel, Google Sheets…" aoTocar={() => selecionarArquivo("csv")} rotulo="Importar planilha CSV" />
        </Cartao>

        <SecaoTitulo titulo="SÓ PARA CONHECER" />
        <Cartao realce>
          <Linha icone="flask" titulo="Testar com exemplo" desc="Importa 2 lançamentos de exemplo" aoTocar={usarExemplo} rotulo="Testar com exemplo" />
        </Cartao>

        <Aviso tom="info" texto="Lançamentos que já existem (mesma data, valor e descrição) são reconhecidos e ignorados, então dá para importar o mesmo período duas vezes sem repetir." />
      </ScrollView>
    </SafeScreen>
  );
}

const s = StyleSheet.create({
  centro: { flex: 1, justifyContent: "center", alignItems: "center", padding: 28 },
  selo: { width: 84, height: 84, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  linha: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
});
