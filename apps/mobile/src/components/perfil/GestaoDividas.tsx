import React, { useRef, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";
import { TIPOS_DIVIDA, aplicarPagamento, taxaDaDivida, valorDividaEm, type Divida } from "@solis/core";
import { apagarDivida, quitarDivida, reabrirDivida, salvarDivida, type Banco } from "@solis/dados";
import { PopOut, medir, type Origem } from "../PopOut";
import { Icone } from "../Icone";
import { Texto as Text } from "../Texto";
import { Tocavel } from "../Tocavel";
import { tipo, useTema } from "../../theme";
import { formatarDinheiro } from "../../utils/dinheiro";
import {
  BANCOS_DIV, NEGATIVADA, NOVA_DIVIDA, TIPOS_DIV, centavosDe, credorDe, dataValida, dividaCompleta, mascaraData, mascaraValor, montarDivida, paraBR, temBanco, type DividaForm,
} from "../../perfil/opcoes";
import { BotaoLinha, Campo, Chips, Pergunta, Secao } from "./ui";

const OCULTO = "R$ ••••";
type Medivel = Parameters<typeof medir>[0];
const rotulo = (d: Divida) => TIPOS_DIVIDA.find((t) => t.v === d.tipo)?.rotulo ?? "Dívida";
const pctMes = (n: number) => `${String(n).replace(".", ",")}% ao mês`;

/** Projeção hoje / 30 / 90 dias, igual à do cadastro. */
function Projecao({ d, oculto }: { d: Divida; oculto: boolean }) {
  const c = useTema().cores;
  const tx = taxaDaDivida(d);
  const v = (dias: number) => (oculto ? OCULTO : formatarDinheiro(valorDividaEm(d, dias)));
  return (
    <View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
        {([["Hoje", 0], ["Em 30 dias", 30], ["Em 90 dias", 90]] as const).map(([r, dias], i) => (
          <View key={r} style={[s.proj, { backgroundColor: i === 2 ? `${c.erro}1F` : c.primarioSuave }]}>
            <Text style={{ ...tipo.corpo(11), color: c.textoSuave }}>{r}</Text>
            <Text style={{ ...tipo.valor(15), color: c.texto, marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{v(dias)}</Text>
          </View>
        ))}
      </View>
      <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 8 }}>
        {d.vencimento === null ? "Em dia: ainda sem juros de atraso." : `Juros de ${pctMes(tx.taxaMes)}, ${tx.descricao}.`}
        {d.tipo === "cartao" && d.vencimento !== null ? " No cartão, juros e encargos não passam do valor da dívida (Lei 14.690/2023)." : ""}
        {" "}É uma estimativa: o valor certo está no app do banco ou no boleto.
      </Text>
    </View>
  );
}

function FormDivida({ f, setF }: { f: DividaForm; setF: (f: DividaForm) => void }) {
  const c = useTema().cores;
  const tp = TIPOS_DIVIDA.find((x) => x.v === f.tipo);
  const d = montarDivida(f);
  const set = (p: Partial<DividaForm>) => setF({ ...f, ...p });
  return (
    <View>
      <Pergunta texto="Que tipo de dívida?" />
      <Chips unico opcoes={TIPOS_DIV} sel={[f.tipo]} aoTocar={(v) => set({ tipo: v as DividaForm["tipo"], credor: "", credorOutro: "" })} />
      {tp && (
        <>
          {temBanco(f) ? (
            <>
              <Pergunta texto="Em qual banco?" />
              <Chips unico opcoes={BANCOS_DIV} sel={[f.credor]} aoTocar={(v) => set({ credor: v })} />
              {f.credor === "Outro" && <Campo rotulo="Nome do banco" dica="Ex.: Banco Pan" valor={f.credorOutro} aoMudar={(t) => set({ credorOutro: t })} maxLength={40} />}
            </>
          ) : (
            <Campo rotulo={f.tipo === "pessoa" ? "Com quem?" : "Onde você deve?"} dica={f.tipo === "contas" ? "Ex.: Enel, Sabesp" : "Ex.: Casas Bahia"}
              valor={f.credorOutro} aoMudar={(t) => set({ credorOutro: t })} maxLength={40} />
          )}
          <Campo rotulo={f.emDia ? "Quanto falta pagar? (R$)" : "Quanto era quando atrasou? (R$)"} dica="0,00" valor={f.valor} aoMudar={(t) => set({ valor: mascaraValor(t) })} teclado="number-pad" />
          <View style={{ marginTop: 12 }}><Chips opcoes={[{ v: "emDia", t: "Ainda está em dia" }]} sel={f.emDia ? ["emDia"] : []} aoTocar={() => set({ emDia: !f.emDia })} /></View>
          {!f.emDia && <Campo rotulo="Desde quando está atrasada?" dica="DD/MM/AAAA" valor={f.venc} aoMudar={(t) => set({ venc: mascaraData(t) })} teclado="number-pad"
            erro={f.venc.length === 10 && !dataValida(f.venc) ? "Confira a data: ela precisa existir e não pode ser no futuro." : ""} />}
          <Pergunta texto="Seu nome ficou sujo por ela?" />
          <Chips unico opcoes={NEGATIVADA} sel={[f.negativada]} aoTocar={(v) => set({ negativada: v as DividaForm["negativada"] })} />
          {tp.modalidade && <Campo rotulo="Sabe a taxa de juros do contrato? (% ao mês, opcional)" dica={d ? `Ex.: ${String(taxaDaDivida(d).taxaMes).replace(".", ",")}` : ""}
            valor={f.taxa} aoMudar={(t) => set({ taxa: t.replace(/[^\d,.]/g, "").slice(0, 6) })} teclado="decimal-pad" />}
          {d && <Projecao d={d} oculto={false} />}
        </>
      )}
      {falta(f) ? <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 16 }} accessibilityLiveRegion="polite">Para salvar: {falta(f)}</Text> : null}
      <Text style={{ ...tipo.corpo(12), color: c.textoSuave, marginTop: 8 }}>Fica só no seu celular, no cofre protegido pela sua senha.</Text>
    </View>
  );
}

/** O que ainda falta para o botão "Salvar dívida" liberar. */
function falta(f: DividaForm): string {
  if (!f.tipo) return "escolha o tipo da dívida.";
  if (temBanco(f) && !credorDe(f)) return "diga em qual banco é.";
  if (!temBanco(f) && !f.credorOutro.trim()) return f.tipo === "pessoa" ? "diga com quem é." : "diga onde você deve.";
  if (centavosDe(f) <= 0) return "escreva o valor.";
  if (!f.emDia && !dataValida(f.venc)) return "escreva desde quando está atrasada.";
  if (!f.negativada) return "diga se o nome ficou sujo.";
  return "";
}

export function GestaoDividas({ banco, dividas, oculto, reduzir, aoMudar }: { banco: Banco; dividas: Divida[]; oculto: boolean; reduzir: boolean; aoMudar: () => void }) {
  const c = useTema().cores;
  const [origem, setOrigem] = useState<Origem | null>(null);
  const [nova, setNova] = useState<DividaForm | null>(null);
  const [aberta, setAberta] = useState<Divida | null>(null);
  const [pagar, setPagar] = useState("");
  const [festa, setFesta] = useState<Divida | null>(null);
  const [verQuitadas, setVerQuitadas] = useState(false);
  const refAdd = useRef<Medivel | null>(null);
  const refs = useRef<Record<string, Medivel | null>>({});

  const pendentes = dividas.filter((d) => !d.quitadaEm);
  const quitadas = dividas.filter((d) => d.quitadaEm);
  const total = pendentes.reduce((s, d) => s + valorDividaEm(d, 0), 0);
  const fmt = (v: number) => (oculto ? OCULTO : formatarDinheiro(v));

  const abrirNova = async () => { setOrigem(await medir(refAdd.current)); setNova(NOVA_DIVIDA); };
  const abrir = async (d: Divida) => { setOrigem(await medir(refs.current[d.id!] ?? null)); setPagar(""); setAberta(d); };
  const salvarNova = async () => {
    const d = nova && dividaCompleta(nova) ? montarDivida(nova) : null;
    if (!d) return;
    await salvarDivida(banco, d); setNova(null); aoMudar();
  };
  const registrarPagamento = async () => {
    const cent = parseInt(pagar.replace(/\D/g, "") || "0", 10);
    if (!aberta?.id || cent <= 0) return;
    const nova = aplicarPagamento(aberta, cent);
    await salvarDivida(banco, nova);
    setAberta(null); aoMudar();
    if (nova.quitadaEm) comemorar(nova);
  };
  const quitar = async () => {
    if (!aberta?.id) return;
    await quitarDivida(banco, aberta.id); const d = aberta; setAberta(null); aoMudar(); comemorar(d);
  };
  const comemorar = (d: Divida) => { setFesta(d); setTimeout(() => setFesta((x) => (x === d ? null : x)), 9000); };
  const desfazer = async () => { if (festa?.id) { await reabrirDivida(banco, festa.id); setFesta(null); aoMudar(); } };
  const excluir = () => {
    const d = aberta; if (!d?.id) return;
    Alert.alert("Excluir dívida", `Apagar "${rotulo(d)} · ${d.credor}" do Solis? Isso não pode ser desfeito.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: async () => { await apagarDivida(banco, d.id!); setAberta(null); aoMudar(); } },
    ]);
  };

  return (
    <Secao titulo="Minhas dívidas">
      <View ref={(r: unknown) => { refAdd.current = r as Medivel | null; }} collapsable={false} style={[s.total, { backgroundColor: c.superficie, borderColor: c.borda }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>{pendentes.length ? "Total pendente hoje" : "Nenhuma dívida pendente"}</Text>
          <Text style={{ ...tipo.valor(26), color: c.texto, marginTop: 2 }}>{pendentes.length ? fmt(total) : "Tudo em dia"}</Text>
        </View>
        <Tocavel onPress={abrirNova} style={[s.add, { backgroundColor: c.primario }]} accessibilityRole="button" accessibilityLabel="Adicionar dívida">
          <Icone nome="plus" tamanho={16} cor={c.sobrePrimario} />
          <Text style={{ ...tipo.corpo(14, "semibold"), color: c.sobrePrimario }}>Adicionar</Text>
        </Tocavel>
      </View>

      {festa && (
        <Animated.View entering={reduzir ? undefined : FadeIn} exiting={reduzir ? undefined : FadeOut} style={[s.festa, { backgroundColor: `${c.sucesso}1F`, borderColor: c.sucesso }]} accessibilityLiveRegion="polite">
          <Animated.View entering={reduzir ? undefined : ZoomIn.springify().damping(8)}><Icone nome="party-horn" tamanho={26} cor={c.sucesso} /></Animated.View>
          <View style={{ flex: 1 }}>
            <Text style={{ ...tipo.corpo(14, "semibold"), color: c.texto }}>Dívida quitada! Parabéns.</Text>
            <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>{rotulo(festa)} · {festa.credor}. Isso conta para "Livre de dívidas".</Text>
          </View>
          <Tocavel onPress={desfazer} accessibilityRole="button" accessibilityLabel="Desfazer a quitação" style={s.desfazer}>
            <Text style={{ ...tipo.corpo(14, "semibold"), color: c.primario }}>Desfazer</Text>
          </Tocavel>
        </Animated.View>
      )}

      <View style={{ gap: 8, marginTop: 10 }}>
        {pendentes.map((d) => (
          <View key={d.id} ref={(r: unknown) => { refs.current[d.id!] = r as Medivel | null; }} collapsable={false}>
            <Tocavel onPress={() => abrir(d)} style={[s.linha, { backgroundColor: c.superficie, borderColor: c.borda }]} accessibilityRole="button"
              accessibilityLabel={`${rotulo(d)}, ${d.credor}, ${oculto ? "valor oculto" : formatarDinheiro(valorDividaEm(d, 0))}${d.vencimento ? `, atrasada desde ${paraBR(d.vencimento)}` : ", em dia"}`}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ ...tipo.corpo(15, "semibold"), color: c.texto }} numberOfLines={1}>{rotulo(d)} · {d.credor || "Sem nome"}</Text>
                <Text style={{ ...tipo.corpo(12), color: d.vencimento ? c.erro : c.textoSuave, marginTop: 2 }} numberOfLines={1}>
                  {d.vencimento ? `Atrasada desde ${paraBR(d.vencimento)}` : "Em dia"}{d.negativada === "sim" ? " · nome sujo" : ""}{d.pagoCentavos ? ` · já pagou ${fmt(d.pagoCentavos)}` : ""}
                </Text>
              </View>
              <Text style={{ ...tipo.valor(15), color: c.texto }}>{fmt(valorDividaEm(d, 0))}</Text>
              <Icone nome="angle-small-right" tamanho={18} cor={c.textoSuave} />
            </Tocavel>
          </View>
        ))}
        {quitadas.length > 0 && (
          <View style={{ marginTop: 4 }}>
            <Tocavel onPress={() => setVerQuitadas((x) => !x)} accessibilityRole="button" accessibilityState={{ expanded: verQuitadas }} style={s.quitadasBt}>
              <Text style={{ ...tipo.corpo(13, "semibold"), color: c.sucesso }}>
                {quitadas.length === 1 ? "1 dívida quitada" : `${quitadas.length} dívidas quitadas`}. Muito bem! {verQuitadas ? "▴" : "▾"}
              </Text>
            </Tocavel>
            {verQuitadas && quitadas.map((d) => (
              <View key={d.id} style={[s.linha, { backgroundColor: c.superficie, borderColor: c.borda, marginTop: 8 }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ ...tipo.corpo(14, "semibold"), color: c.textoSuave }} numberOfLines={1}>{rotulo(d)} · {d.credor || "Sem nome"}</Text>
                  <Text style={{ ...tipo.corpo(12), color: c.sucesso }}>Quitada em {paraBR(d.quitadaEm ?? "")}</Text>
                </View>
                <Tocavel onPress={async () => { await reabrirDivida(banco, d.id!); aoMudar(); }} accessibilityRole="button" accessibilityLabel={`Reabrir ${rotulo(d)}`} style={s.reabrir}>
                  <Text style={{ ...tipo.corpo(13, "semibold"), color: c.primario }}>Reabrir</Text>
                </Tocavel>
              </View>
            ))}
          </View>
        )}
      </View>

      <PopOut aberto={!!nova} origem={origem} aoFechar={() => setNova(null)} titulo="Nova dívida"
        rodape={{ texto: "Salvar dívida", acao: salvarNova, desativado: !nova || !dividaCompleta(nova) }}>
        {nova && <FormDivida f={nova} setF={setNova} />}
      </PopOut>

      <PopOut aberto={!!aberta} origem={origem} aoFechar={() => setAberta(null)} titulo={aberta ? `${rotulo(aberta)} · ${aberta.credor}` : ""}
        rodape={{ texto: "Marcar como paga", acao: quitar }}>
        {aberta && (
          <View>
            <Projecao d={aberta} oculto={oculto} />
            <Campo rotulo="Pagou uma parte? (R$)" dica="0,00" valor={pagar} aoMudar={(t) => setPagar(mascaraValor(t))} teclado="number-pad" />
            {parseInt(pagar.replace(/\D/g, "") || "0", 10) >= valorDividaEm(aberta, 0) && !!pagar
              ? <Text style={{ ...tipo.corpo(12), color: c.sucesso, marginTop: 8 }}>Esse valor quita a dívida toda.</Text> : null}
            <View style={{ marginTop: 10 }}><BotaoLinha texto="Registrar pagamento" onPress={registrarPagamento} desativado={!pagar} /></View>
            <View style={{ marginTop: 10 }}><BotaoLinha texto="Excluir dívida" perigo onPress={excluir} /></View>
          </View>
        )}
      </PopOut>
    </Secao>
  );
}

const s = StyleSheet.create({
  total: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 20, borderWidth: 1 },
  add: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999 },
  festa: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10, padding: 14, borderRadius: 18, borderWidth: 1.5 },
  linha: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, borderWidth: 1 },
  proj: { flex: 1, borderRadius: 12, padding: 10 },
  desfazer: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  quitadasBt: { minHeight: 44, justifyContent: "center" },
  reabrir: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
});
