import React, { useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import * as Sharing from "expo-sharing";
import { conferirSenhaComLimite, exportarBackup, limparBackupTemporario } from "@solis/dados";
import { SafeScreen } from "../../components/SafeScreen";
import { useTema } from "../../theme";
import { Aviso, BotaoPrincipal, Cabecalho, CampoSenha, Cartao, Linha, SecaoTitulo } from "./kit";

export function ExportarBackup() {
  const c = useTema().cores;
  const [exportando, setExportando] = useState(false);
  const [feito, setFeito] = useState(false);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");

  async function exportar() {
    setExportando(true);
    setFeito(false);
    setErro("");
    let caminho: string | null = null;
    try {
      // Quem pegar o celular desbloqueado não leva uma cópia dos dados sem saber a senha.
      await conferirSenhaComLimite(senha);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para conferir a senha.");
      setExportando(false);
      return;
    }
    try {
      caminho = await exportarBackup();
      await Sharing.shareAsync(caminho, { dialogTitle: "Salvar backup do Solis", mimeType: "application/octet-stream" });
      setFeito(true);
      setSenha("");
    } catch {
      Alert.alert("Não deu para exportar", "Tente novamente.");
    } finally {
      if (caminho) await limparBackupTemporario(caminho).catch(() => {});
      setExportando(false);
    }
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Cabecalho titulo="Exportar backup" sub="Leve seus dados para outro celular, sem servidor. O arquivo só abre com a sua senha." />

        <SecaoTitulo titulo="O QUE VAI NO ARQUIVO" />
        <Cartao>
          <Linha icone="wallet" titulo="Seus dados financeiros" desc="Contas, lançamentos, cartões, metas, orçamento, perfil e dívidas" />
          <Linha icone="lock" titulo="Protegido pela sua senha" desc="Cifrado com AES-256, o mesmo cofre do app" />
          <Linha icone="cross-small" titulo="Fica de fora" desc="Foto de perfil e chaves do Meu Pluggy e da brapi. Refaça depois de restaurar" cor={c.textoSuave} />
        </Cartao>

        <Aviso texto="Quem pegar este arquivo pode tentar adivinhar sua senha offline. Guarde só em lugar seu, como seu Drive ou um pendrive." />
        <Aviso tom="info" texto="Trocou a senha do cofre? Backups antigos continuam com a senha antiga. Exporte de novo." />
        <CampoSenha rotulo="Digite sua senha para exportar" valor={senha} aoMudar={(t) => { setSenha(t); setErro(""); }} />
        {!!erro && <Aviso tom="erro" texto={erro} />}
        {feito && <Aviso tom="ok" texto="Pronto! Se você salvou o arquivo, ele já pode ser restaurado no primeiro acesso de outro celular." />}

        <View style={{ marginTop: 24 }}>
          <BotaoPrincipal texto={feito ? "Exportar de novo" : "Exportar backup"} aoTocar={exportar} carregando={exportando} desativado={!senha} />
        </View>
      </ScrollView>
    </SafeScreen>
  );
}
