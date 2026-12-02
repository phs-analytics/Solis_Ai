/**
 * Orçamento do mês: limite por categoria de despesa, o quanto já foi (contas e cartões) e quanto dá para gastar por dia.
 * O limite repete nos meses seguintes até a pessoa mudar ou tirar.
 */
import React, { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  definirOrcamento, hojeLocal, listarCategorias, listarMovimentosGasto, removerOrcamento, resumoOrcamentos,
  type Categoria, type ResumoOrcamento,
} from "@solis/dados";
import { SafeScreen } from "../components/SafeScreen";
import { PopOut } from "../components/PopOut";
import { Entrada, Texto as Text } from "../components/Texto";
import { Tocavel } from "../components/Tocavel";
import { useBanco } from "../contexto/BancoContext";
import { useOculto } from "../contexto/OcultoContext";
import { tipo, useTema } from "../theme";
import { formatarDinheiro, parseDinheiro } from "../utils/dinheiro";
import { Aviso, Cabecalho, Cartao, SecaoTitulo } from "./config/kit";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

type Linha = { categoria: Categoria; gasto: number; orc: ResumoOrcamento | null };

export function Orcamento() {
  const c = useTema().cores;
  const banco = useBanco();
  const { oculto } = useOculto();
  const hoje = hojeLocal();
  const ano = Number(hoje.slice(0, 4)), mes = Number(hoje.slice(5, 7));
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [editando, setEditando] = useState<Linha | null>(null);
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const [cats, orcs, movs] = await Promise.all([
      listarCategorias(banco, "despesa"),
      resumoOrcamentos(banco, mes, ano),
      listarMovimentosGasto(banco, `${hoje.slice(0, 7)}-01`, `${hoje.slice(0, 7)}-31`),
    ]);
    const gasto = new Map<string, number>();
    for (const m of movs) if (m.tipo === "despesa" && m.categoriaId) gasto.set(m.categoriaId, (gasto.get(m.categoriaId) ?? 0) + Math.max(0, -m.valorCentavos));
    setLinhas(cats.map((k) => ({ categoria: k, gasto: gasto.get(k.id) ?? 0, orc: orcs.find((o) => o.categoriaId === k.id) ?? null }))
      .sort((a, b) => Number(!!b.orc) - Number(!!a.orc) || b.gasto - a.gasto));
  }, [banco, mes, ano, hoje]);
  useFocusEffect(useCallback(() => { carregar().catch(() => setLinhas([])); }, [carregar]));

  const val = (v: number) => (oculto ? "R$ ••••" : formatarDinheiro(v));
  const comLimite = (linhas ?? []).filter((l) => l.orc);
  const totalLimite = comLimite.reduce((s, l) => s + l.orc!.limiteCentavos, 0);
  const totalGasto = comLimite.reduce((s, l) => s + l.orc!.gastosCentavos, 0);
  const porDia = comLimite.reduce((s, l) => s + l.orc!.podeGastarHoje, 0);

  function abrir(l: Linha) { setEditando(l); setValor(l.orc ? (l.orc.limiteCentavos / 100).toFixed(2).replace(".", ",") : ""); setErro(""); }
  async function salvar() {
    if (!editando) return;
    const centavos = parseDinheiro(valor) ?? 0;
    if (centavos <= 0) { setErro("Digite um valor maior que zero, ou toque em Tirar limite."); return; }
    try { await definirOrcamento(banco, { categoriaId: editando.categoria.id, limiteCentavos: centavos, mes, ano }); setEditando(null); await carregar(); }
    catch { setErro("Não deu para salvar. Tente de novo."); }
  }
  async function tirar() {
    if (!editando) return;
    try { await removerOrcamento(banco, editando.categoria.id, mes, ano); setEditando(null); await carregar(); }
    catch { setErro("Não deu para tirar o limite. Tente de novo."); }
  }

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <Cabecalho titulo={`Orçamento de ${MESES[mes - 1]}`} sub="Um limite por categoria. Ele repete nos próximos meses até você mudar." />

        {comLimite.length > 0 && (
          <View style={{ marginTop: 16, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: c.borda, backgroundColor: c.superficie, gap: 4 }}>
            <Text style={{ ...tipo.corpo(13), color: c.textoSuave }}>Gasto nas categorias com limite</Text>
            <Text style={{ ...tipo.valor(24), color: c.texto }}>{val(totalGasto)} <Text style={{ ...tipo.corpo(14), color: c.textoSuave }}>de {val(totalLimite)}</Text></Text>
            <Text style={{ ...tipo.corpo(13, "semibold"), color: totalGasto > totalLimite ? c.erro : c.sucesso }}>
              {totalGasto > totalLimite ? `Passou ${val(totalGasto - totalLimite)} do limite` : `Pode gastar ${val(porDia)} por dia até o fim do mês`}
            </Text>
          </View>
        )}

        <SecaoTitulo titulo="CATEGORIAS" />
        {linhas === null ? null : (
          <Cartao semRecuo>
            {linhas.map((l) => {
              const lim = l.orc?.limiteCentavos ?? 0;
              const pct = lim > 0 ? Math.min(1, l.gasto / lim) : 0;
              const passou = lim > 0 && l.gasto > lim;
              return (
                <Tocavel key={l.categoria.id} onPress={() => abrir(l)} accessibilityRole="button"
                  accessibilityLabel={`${l.categoria.nome}: gasto ${val(l.gasto)}${lim ? ` de ${val(lim)}` : ", sem limite"}`}
                  style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ ...tipo.corpo(15, "semibold"), color: c.texto, flex: 1 }}>{l.categoria.icone} {l.categoria.nome}</Text>
                    <Text style={{ ...tipo.corpo(13), color: passou ? c.erro : c.textoSuave }}>{val(l.gasto)}{lim ? ` / ${val(lim)}` : ""}</Text>
                  </View>
                  {lim > 0 ? (
                    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.borda, overflow: "hidden" }}>
                      <View style={{ width: `${pct * 100}%`, height: 6, backgroundColor: passou ? c.erro : c.primario }} />
                    </View>
                  ) : <Text style={{ ...tipo.corpo(12), color: c.primario }}>Definir limite</Text>}
                </Tocavel>
              );
            })}
          </Cartao>
        )}
        <Aviso tom="info" texto="Compras no cartão contam no dia da compra. Pagamento de fatura não conta de novo." />
      </ScrollView>

      <PopOut aberto={!!editando} origem={null} aoFechar={() => setEditando(null)} titulo={editando ? `Limite: ${editando.categoria.nome}` : "Limite"}
        rodape={{ texto: "Salvar limite", acao: salvar }}>
        <Text style={{ ...tipo.corpo(13, "semibold"), color: c.textoSuave }}>Limite por mês (R$)</Text>
        <Entrada value={valor} onChangeText={(t) => { setValor(t); setErro(""); }} keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={c.textoSuave}
          accessibilityLabel="Limite por mês" style={{ minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 15, borderColor: c.borda, backgroundColor: c.fundo, color: c.texto }} />
        {editando?.orc && (
          <Tocavel onPress={tirar} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ ...tipo.corpo(14, "semibold"), color: c.erro }}>Tirar limite (vale deste mês em diante)</Text>
          </Tocavel>
        )}
        {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }}>{erro}</Text>}
      </PopOut>
    </SafeScreen>
  );
}
