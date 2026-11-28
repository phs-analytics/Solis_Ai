import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { OPCAO_EXCLUSIVA, alternarOpcao, calcularIdade, type Perfil } from "@solis/core";
import { PopOut, type Origem } from "../PopOut";
import { Texto as Text } from "../Texto";
import { tipo, useTema } from "../../theme";
import { GENEROS, PRONOMES, mascaraData, paraBR, paraISO } from "../../perfil/opcoes";
import { BotaoLinha, Campo, Chips, Pergunta } from "./ui";

/** O perfil guarda os rótulos ("Ela/dela") ou o texto livre; aqui voltam a ser opções + campo "Outro". */
function separar(salvos: string[], ops: { v: string; t: string }[]) {
  const vals: string[] = [];
  let outro = "";
  for (const x of salvos) {
    const o = ops.find((op) => op.t === x || op.v === x || op.v === x.toLowerCase());
    if (o) vals.push(o.v);
    else if (x.trim()) { vals.push("outro"); outro = x; }
  }
  return { vals: [...new Set(vals)], outro };
}

export function EditarPerfilModal({ aberto, origem, perfil, aoFechar, aoSalvar, aoTrocarFoto, aoRemoverFoto }: {
  aberto: boolean; origem: Origem | null; perfil: Perfil; aoFechar: () => void; aoSalvar: (p: Perfil) => void;
  aoTrocarFoto: () => void; aoRemoverFoto: () => void;
}) {
  const c = useTema().cores;
  const [apelido, setApelido] = useState("");
  const [pron, setPron] = useState<string[]>([]);
  const [pronOutro, setPronOutro] = useState("");
  const [gen, setGen] = useState("");
  const [genOutro, setGenOutro] = useState("");
  const [nasc, setNasc] = useState("");

  useEffect(() => {
    if (!aberto) return;
    setApelido(perfil.apelido);
    const p = separar(perfil.pronomes, PRONOMES); setPron(p.vals); setPronOutro(p.outro);
    const g = separar(perfil.genero ? [perfil.genero] : [], GENEROS); setGen(g.vals[0] ?? ""); setGenOutro(g.outro);
    setNasc(paraBR(perfil.nascimento));
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps

  const idade = calcularIdade(paraISO(nasc));
  const erroNasc = nasc.length === 10 && (idade === null || idade > 120) ? "Confira a data, parece que algo não bate."
    : idade !== null && idade < 13 ? "O Solis é para quem tem 13 anos ou mais." : "";
  const valido = !!apelido.trim() && nasc.length === 10 && !erroNasc && (!pron.includes("outro") || !!pronOutro.trim()) && (gen !== "outro" || !!genOutro.trim());

  const falta = !apelido.trim() ? "Escreva como quer ser chamado." : nasc.length < 10 ? "Preencha a data de nascimento." : erroNasc ? erroNasc
    : pron.includes("outro") && !pronOutro.trim() ? "Escreva seus pronomes." : gen === "outro" && !genOutro.trim() ? "Escreva como você se identifica." : "";
  const salvar = () => {
    if (!valido) return;
    aoSalvar({
      ...perfil,
      apelido: apelido.trim(),
      pronomes: pron.map((v) => (v === "outro" ? pronOutro.trim() : PRONOMES.find((o) => o.v === v)?.t ?? v)).filter(Boolean),
      genero: gen === "outro" ? genOutro.trim() : GENEROS.find((o) => o.v === gen)?.t ?? "",
      nascimento: paraISO(nasc),
    });
  };

  return (
    <PopOut aberto={aberto} origem={origem} aoFechar={aoFechar} titulo="Editar perfil" rodape={{ texto: "Salvar", acao: salvar, desativado: !valido }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><BotaoLinha texto={perfil.fotoUri ? "Trocar foto" : "Escolher foto"} onPress={aoTrocarFoto} /></View>
        {perfil.fotoUri ? <View style={{ flex: 1 }}><BotaoLinha texto="Remover foto" perigo onPress={aoRemoverFoto} /></View> : null}
      </View>
      <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 8 }}>A foto fica só neste celular.</Text>

      <Campo rotulo="Como devemos te chamar?" dica="Apelido ou nome social" valor={apelido} aoMudar={setApelido} autoCapitalize="words" maxLength={40} />
      <Campo rotulo="Data de nascimento" dica="DD/MM/AAAA" valor={nasc} aoMudar={(t) => setNasc(mascaraData(t))} teclado="number-pad" erro={erroNasc} />
      {idade !== null && idade >= 13 && idade < 18 && (
        <Text style={{ ...tipo.corpo(12), color: c.aviso, marginTop: 6 }}>Como você tem menos de 18, combine com um responsável antes de usar.</Text>
      )}

      <Pergunta texto="Quais pronomes você usa?" ajuda="A Solis AI fala com você assim." />
      <Chips opcoes={PRONOMES} sel={pron} aoTocar={(v) => setPron((x) => alternarOpcao(x, v, OPCAO_EXCLUSIVA.pronomes))} />
      {pron.includes("outro") && <Campo rotulo="Escreva seus pronomes" dica="Ex.: ile/dile" valor={pronOutro} aoMudar={setPronOutro} autoCapitalize="none" maxLength={30} />}

      <Pergunta texto="Gênero" />
      <Chips unico opcoes={GENEROS} sel={[gen]} aoTocar={(v) => setGen((x) => (x === v ? "" : v))} />
      {gen === "outro" && <Campo rotulo="Como você se identifica?" dica="Escreva do seu jeito" valor={genOutro} aoMudar={setGenOutro} maxLength={30} />}
      {falta ? <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 16 }} accessibilityLiveRegion="polite">Para salvar: {falta.charAt(0).toLowerCase() + falta.slice(1)}</Text> : null}
    </PopOut>
  );
}
