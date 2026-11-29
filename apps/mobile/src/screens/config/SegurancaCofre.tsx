import React, { useEffect, useState } from "react";
import { Alert, ScrollView, Switch, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { avaliarSenha } from "@solis/core";
import { biometriaAtiva, definirBiometria, estadoTrocaSenha, lerPerfil, trocarSenha, type EstadoTroca } from "@solis/dados";
import { Texto as Text } from "../../components/Texto";
import { SafeScreen } from "../../components/SafeScreen";
import { Icone } from "../../components/Icone";
import { useBanco } from "../../contexto/BancoContext";
import { tipo, useTema } from "../../theme";
import { Aviso, BotaoPrincipal, Cabecalho, CampoSenha, Cartao, Linha, SecaoTitulo } from "./kit";

export function SegurancaCofre() {
  const c = useTema().cores;
  const banco = useBanco();
  const [aparelhoTem, setAparelhoTem] = useState(false);
  const [bio, setBio] = useState(false);
  const [mudandoBio, setMudandoBio] = useState(false);
  const [pessoais, setPessoais] = useState<string[]>([]);

  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [trocando, setTrocando] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState(false);
  const [estadoTroca, setEstadoTroca] = useState<EstadoTroca>({ erros: 0, bloqueadoAte: 0 });

  useEffect(() => {
    Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]).then(([h, e]) => setAparelhoTem(h && e)).catch(() => {});
    biometriaAtiva().then(setBio).catch(() => {});
    estadoTrocaSenha().then(setEstadoTroca).catch(() => {});
    lerPerfil(banco).then((p) => {
      if (!p) return;
      setPessoais([p.nomeCompleto, p.apelido, p.nascimento.slice(0, 4), ...p.nomeCompleto.split(" ")].filter(Boolean));
    }).catch(() => {});
  }, [banco]);

  async function alternarBio(ativo: boolean) {
    setMudandoBio(true);
    try {
      await definirBiometria(ativo);
      setBio(ativo);
    } catch {
      Alert.alert("Não mudou", ativo ? "A digital ou o rosto não foi confirmado. Nada mudou." : "Não deu para desligar agora. Tente de novo.");
    } finally {
      setMudandoBio(false);
    }
  }

  const regras = avaliarSenha(nova, pessoais);
  const forte = regras.every((r) => r.ok);
  const iguais = nova === conf;
  const igualAtual = !!nova && nova === atual;
  const pode = !!atual && forte && iguais && !igualAtual && !trocando;
  const falta = !atual ? "digite a senha atual." : !nova ? "escolha a nova senha." : igualAtual ? "a nova senha precisa ser diferente da atual."
    : !forte ? "a nova senha ainda não cumpre todas as regras." : !iguais ? "repita a nova senha igual." : "";

  async function trocar() {
    setTrocando(true); setErro(""); setOk(false);
    try {
      // Do 5º erro seguido, cada nova tentativa pede digital ou rosto (quando o aparelho tem).
      if (estadoTroca.erros >= 5 && aparelhoTem) {
        const r = await LocalAuthentication.authenticateAsync({ promptMessage: "Confirme para tentar trocar a senha", disableDeviceFallback: true });
        if (!r.success) { setErro("Confirme com a digital ou o rosto para tentar de novo."); return; }
      }
      await trocarSenha(atual, nova);
      setAtual(""); setNova(""); setConf(""); setOk(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não deu para trocar a senha.");
    } finally {
      setTrocando(false);
      estadoTrocaSenha().then(setEstadoTroca).catch(() => {});
    }
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Cabecalho titulo="Segurança do cofre" sub="Seus dados ficam cifrados neste celular. Aqui você cuida da senha e da biometria." />

        <SecaoTitulo titulo="DESBLOQUEIO" />
        <Cartao>
          <Linha icone="shield-check" titulo="Digital ou rosto" cor={bio ? c.primario : c.textoSuave}
            desc={aparelhoTem ? (bio ? "Pede a biometria junto com a senha ao abrir o app" : "Desligada: o app abre só com a senha") : "Este celular não tem digital ou rosto cadastrados"}
            direita={<Switch value={bio} disabled={!aparelhoTem || mudandoBio} onValueChange={alternarBio} accessibilityLabel="Usar digital ou rosto"
              thumbColor={c.sobrePrimario} trackColor={{ false: c.borda, true: c.primario }} />} />
        </Cartao>

        <SecaoTitulo titulo="SENHA MESTRA" />
        <Cartao>
          <View style={{ padding: 14, paddingTop: 2 }}>
            <CampoSenha rotulo="Senha atual" valor={atual} aoMudar={(t) => { setAtual(t); setErro(""); setOk(false); }} />
            <CampoSenha rotulo="Nova senha" valor={nova} aoMudar={(t) => { setNova(t); setOk(false); }} nova />
            {!!nova && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }} accessibilityLiveRegion="polite">
                {regras.map((r) => (
                  <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, minHeight: 28, borderRadius: 999, borderWidth: 1,
                    borderColor: r.ok ? `${c.sucesso}99` : c.borda, backgroundColor: r.ok ? `${c.sucesso}22` : "transparent" }}>
                    <Icone nome={r.ok ? "check" : "circle-small"} tamanho={10} cor={r.ok ? c.sucesso : c.textoSuave} />
                    <Text style={{ fontSize: 12, fontWeight: "600", color: r.ok ? c.sucesso : c.textoSuave }}>{r.texto}</Text>
                  </View>
                ))}
              </View>
            )}
            <CampoSenha rotulo="Repita a nova senha" valor={conf} aoMudar={setConf} nova {...(conf && !iguais ? { erro: "As senhas não são iguais." } : {})} />
          </View>
        </Cartao>

        {!!erro && <Aviso tom="erro" texto={erro} />}
        {ok && <Aviso tom="ok" texto="Senha trocada. Use a nova senha no próximo desbloqueio. Exporte um backup novo: os antigos continuam com a senha antiga." />}
        <Aviso tom="info" texto="Não existe recuperação de senha: os dados só abrem com ela. Anote em lugar seguro." />

        <View style={{ marginTop: 20 }}>
          <BotaoPrincipal texto="Trocar senha" aoTocar={trocar} desativado={!pode} carregando={trocando} />
          {!pode && !trocando && !!falta && <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 10, textAlign: "center" }} accessibilityLiveRegion="polite">Para trocar: {falta}</Text>}
        </View>
      </ScrollView>
    </SafeScreen>
  );
}
