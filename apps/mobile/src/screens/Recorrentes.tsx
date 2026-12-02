/**
 * Contas fixas (recorrentes): o Solis prevê e lembra; a pessoa confirma com "Registrar" na Início. Nada é lançado sozinho.
 * Sugestões vêm do que se repete no histórico.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  atualizarRecorrente, criarRecorrente, listarCategorias, listarContas, listarRecorrentes, montarHome, removerRecorrente,
  type Categoria, type Conta, type PrevisaoHome, type Recorrente,
} from "@solis/dados";
import { SafeScreen } from "../components/SafeScreen";
import { PopOut } from "../components/PopOut";
import { Entrada, Texto as Text } from "../components/Texto";
import { Tocavel } from "../components/Tocavel";
import { useBanco } from "../contexto/BancoContext";
import { useOculto } from "../contexto/OcultoContext";
import { tipo, useTema } from "../theme";
import { formatarDinheiro, parseDinheiro } from "../utils/dinheiro";
import { Aviso, BotaoPrincipal, Cabecalho, Cartao, Linha, SecaoTitulo } from "./config/kit";

type Rascunho = { id: string | null; descricao: string; valor: string; tipo: "despesa" | "receita"; contaId: string | null; dia: string; categoriaId: string | null };
const vazio: Rascunho = { id: null, descricao: "", valor: "", tipo: "despesa", contaId: null, dia: "", categoriaId: null };

function Chips<T extends string>({ opcoes, valor, aoEscolher }: { opcoes: { id: T; nome: string }[]; valor: T | null; aoEscolher: (id: T) => void }) {
  const c = useTema().cores;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
      {opcoes.map((o) => {
        const on = o.id === valor;
        return (
          <Pressable key={o.id} onPress={() => aoEscolher(o.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, justifyContent: "center", borderColor: on ? c.primario : c.borda, backgroundColor: on ? c.primario : c.superficie }}>
            <Text style={{ ...tipo.corpo(13, "semibold"), color: on ? c.sobrePrimario : c.texto }}>{o.nome}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Recorrentes() {
  const c = useTema().cores;
  const banco = useBanco();
  const { oculto } = useOculto();
  const [lista, setLista] = useState<Recorrente[]>([]);
  const [sugestoes, setSugestoes] = useState<PrevisaoHome[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [r, setR] = useState<Rascunho | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const [rs, cs, home] = await Promise.all([listarRecorrentes(banco), listarContas(banco), montarHome(banco)]);
    setLista(rs); setContas(cs);
    setSugestoes(home.previsoes.filter((p) => p.origem === "detectada" && !p.contaId?.startsWith("cartao:")));
  }, [banco]);
  useFocusEffect(useCallback(() => { carregar().catch(() => {}); }, [carregar]));
  useEffect(() => { if (r) listarCategorias(banco, r.tipo).then(setCategorias).catch(() => {}); }, [banco, r?.tipo]);

  const val = (v: number) => (oculto ? "R$ ••••" : formatarDinheiro(v));
  const nomeConta = (id: string) => contas.find((k) => k.id === id)?.nome ?? "Conta";
  const dia = Number(r?.dia);
  const centavos = parseDinheiro(r?.valor ?? "") ?? 0;
  const pronto = !!r && !!r.descricao.trim() && centavos > 0 && !!r.contaId && Number.isInteger(dia) && dia >= 1 && dia <= 31;

  function novo(base?: Partial<Rascunho>) { setErro(""); setR({ ...vazio, contaId: contas[0]?.id ?? null, ...base }); }
  function editar(x: Recorrente) {
    setErro("");
    setR({ id: x.id, descricao: x.descricao, valor: (Math.abs(x.valorCentavos) / 100).toFixed(2).replace(".", ","), tipo: x.tipo, contaId: x.contaId, dia: String(x.diaMes), categoriaId: x.categoriaId });
  }
  function daSugestao(p: PrevisaoHome) {
    novo({ descricao: p.desc, valor: (Math.abs(p.centavos) / 100).toFixed(2).replace(".", ","), tipo: p.centavos < 0 ? "despesa" : "receita",
      contaId: p.contaId ?? contas[0]?.id ?? null, dia: String(Number(p.dataPrevista.slice(8, 10))), categoriaId: p.categoriaId ?? null });
  }

  async function salvar() {
    if (!r || !pronto) return;
    const dados = { descricao: r.descricao.trim(), valorCentavos: Math.abs(centavos), tipo: r.tipo, categoriaId: r.categoriaId, contaId: r.contaId!, diaMes: dia };
    try {
      if (r.id) await atualizarRecorrente(banco, r.id, dados); else await criarRecorrente(banco, dados);
      setR(null); await carregar();
    } catch { setErro("Não deu para salvar. Tente de novo."); }
  }
  async function remover() {
    if (!r?.id) return;
    try { await removerRecorrente(banco, r.id); setR(null); await carregar(); }
    catch { setErro("Não deu para remover. Tente de novo."); }
  }

  const campo = { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 15, borderColor: c.borda, backgroundColor: c.fundo, color: c.texto };
  const rotulo = { ...tipo.corpo(12, "semibold"), color: c.textoSuave };

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <Cabecalho titulo="Contas fixas" sub="Aluguel, luz, salário: o Solis prevê e lembra. Você confirma com Registrar na Início." />

        <SecaoTitulo titulo="SUAS CONTAS FIXAS" />
        {lista.length === 0 ? (
          <Aviso tom="info" texto="Nenhuma conta fixa ainda. Cadastre abaixo ou use uma sugestão." />
        ) : (
          <Cartao>
            {lista.map((x) => (
              <Linha key={x.id} icone={x.tipo === "despesa" ? "arrow-up-right" : "arrow-down-left"} cor={x.tipo === "despesa" ? c.erro : c.sucesso}
                titulo={x.descricao} desc={`Todo dia ${x.diaMes} · ${nomeConta(x.contaId)} · ${val(x.valorCentavos)}`} aoTocar={() => editar(x)} />
            ))}
          </Cartao>
        )}

        {sugestoes.length > 0 && (
          <>
            <SecaoTitulo titulo="SE REPETE NO SEU HISTÓRICO" />
            <Cartao>
              {sugestoes.map((p) => (
                <Linha key={p.chave} icone="arrows-repeat" titulo={p.desc} desc={`Por volta do dia ${Number(p.dataPrevista.slice(8, 10))} · ${val(Math.abs(p.centavos))}`}
                  aoTocar={() => daSugestao(p)} rotulo={`Transformar ${p.desc} em conta fixa`} />
              ))}
            </Cartao>
          </>
        )}

        <View style={{ marginTop: 20 }}>
          <BotaoPrincipal texto="+ Nova conta fixa" aoTocar={() => novo()} desativado={contas.length === 0} />
          {contas.length === 0 && <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 8, textAlign: "center" }}>Crie uma conta primeiro.</Text>}
        </View>
      </ScrollView>

      <PopOut aberto={!!r} origem={null} aoFechar={() => setR(null)} titulo={r?.id ? "Editar conta fixa" : "Nova conta fixa"}
        rodape={{ texto: "Salvar", acao: salvar, desativado: !pronto }}>
        {r && (
          <>
            <Chips opcoes={[{ id: "despesa" as const, nome: "Saída" }, { id: "receita" as const, nome: "Entrada" }]} valor={r.tipo} aoEscolher={(t) => setR({ ...r, tipo: t, categoriaId: null })} />
            <Text style={rotulo}>Descrição</Text>
            <Entrada style={campo} value={r.descricao} onChangeText={(t) => setR({ ...r, descricao: t })} placeholder="Ex.: Aluguel" placeholderTextColor={c.textoSuave} accessibilityLabel="Descrição" />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1.4, gap: 6 }}>
                <Text style={rotulo}>Valor (R$)</Text>
                <Entrada style={campo} value={r.valor} onChangeText={(t) => setR({ ...r, valor: t })} keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={c.textoSuave} accessibilityLabel="Valor" />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={rotulo}>Dia do mês</Text>
                <Entrada style={campo} value={r.dia} onChangeText={(t) => setR({ ...r, dia: t })} keyboardType="number-pad" maxLength={2} placeholder="5" placeholderTextColor={c.textoSuave} accessibilityLabel="Dia do mês" />
              </View>
            </View>
            <Text style={rotulo}>Conta</Text>
            <Chips opcoes={contas.map((k) => ({ id: k.id, nome: k.nome }))} valor={r.contaId} aoEscolher={(id) => setR({ ...r, contaId: id })} />
            {categorias.length > 0 && (
              <>
                <Text style={rotulo}>Categoria</Text>
                <Chips opcoes={categorias.map((k) => ({ id: k.id, nome: k.nome }))} valor={r.categoriaId} aoEscolher={(id) => setR({ ...r, categoriaId: id })} />
              </>
            )}
            {r.id && (
              <Tocavel onPress={remover} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
                <Text style={{ ...tipo.corpo(14, "semibold"), color: c.erro }}>Remover conta fixa</Text>
              </Tocavel>
            )}
            {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }}>{erro}</Text>}
          </>
        )}
      </PopOut>
    </SafeScreen>
  );
}
