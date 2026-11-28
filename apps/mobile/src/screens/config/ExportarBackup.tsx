import React, { useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import * as Sharing from "expo-sharing";
import { exportarBackup, limparBackupTemporario } from "@solis/dados";
import { SafeScreen } from "../../components/SafeScreen";
import { useTema } from "../../theme";
import { Aviso, BotaoPrincipal, Cabecalho, Cartao, Linha, SecaoTitulo } from "./kit";

export function ExportarBackup() {
  const c = useTema().cores;
  const [exportando, setExportando] = useState(false);
  const [feito, setFeito] = useState(false);

  async function exportar() {
    setExportando(true);
    setFeito(false);
    let caminho: string | null = null;
    try {
      caminho = await exportarBackup();
      await Sharing.shareAsync(caminho, { dialogTitle: "Salvar backup do Solis", mimeType: "application/octet-stream" });
      setFeito(true);
    } catch {
      Alert.alert("Não deu para exportar", "Tente novamente.");
    } finally {
      if (caminho) await limparBackupTemporario(caminho).catch(() => {});
      setExportando(false);
    }
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <Cabecalho titulo="Exportar backup" sub="Leve seus dados para outro celular, sem servidor. O arquivo só abre com a sua senha." />

        <SecaoTitulo titulo="O QUE VAI NO ARQUIVO" />
        <Cartao>
          <Linha icone="wallet" titulo="Seus dados financeiros" desc="Contas, lançamentos, cartões, metas, orçamento, perfil e dívidas" />
          <Linha icone="lock" titulo="Protegido pela sua senha" desc="Cifrado com AES-256, o mesmo cofre do app" />
          <Linha icone="cross-small" titulo="Fica de fora" desc="Foto de perfil e chaves do Meu Pluggy e da brapi. Refaça depois de restaurar" cor={c.textoSuave} />
        </Cartao>

        <Aviso texto="Quem pegar este arquivo pode tentar adivinhar sua senha offline. Guarde só em lugar seu, como seu Drive ou um pendrive." />
        <Aviso tom="info" texto="Trocou a senha do cofre? Backups antigos continuam com a senha antiga. Exporte de novo." />
        {feito && <Aviso tom="ok" texto="Pronto! Se você salvou o arquivo, ele já pode ser restaurado no primeiro acesso de outro celular." />}

        <View style={{ marginTop: 24 }}>
          <BotaoPrincipal texto={feito ? "Exportar de novo" : "Exportar backup"} aoTocar={exportar} carregando={exportando} />
        </View>
      </ScrollView>
    </SafeScreen>
  );
}
