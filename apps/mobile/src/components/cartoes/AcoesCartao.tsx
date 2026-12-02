/**
 * Formulários do cartão manual: novo cartão, nova compra (com parcelas) e pagar fatura.
 * Cartão do Meu Pluggy não usa estes: compras e pagamento chegam pelo banco.
 */
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  criarCartao, faturasEmAberto, hojeLocal, listarCategorias, listarContas, pagarFatura, registrarCompraCartao,
  type Categoria, type Conta, type FaturaAberta,
} from "@solis/dados";
import { useBanco } from "../../contexto/BancoContext";
import { tipo, useTema } from "../../theme";
import { formatarDinheiro, parseDinheiro } from "../../utils/dinheiro";
import { PopOut } from "../PopOut";
import { Entrada, Texto as Text } from "../Texto";

function Campo({ rotulo, ...p }: { rotulo: string } & React.ComponentProps<typeof Entrada>) {
  const c = useTema().cores;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ ...tipo.corpo(12, "semibold"), color: c.textoSuave }}>{rotulo}</Text>
      <Entrada placeholderTextColor={c.textoSuave} accessibilityLabel={rotulo} {...p}
        style={[s.campo, { borderColor: c.borda, backgroundColor: c.fundo, color: c.texto }]} />
    </View>
  );
}

function Chips<T extends string>({ rotulo, opcoes, valor, aoEscolher }: { rotulo: string; opcoes: { id: T; nome: string }[]; valor: T | null; aoEscolher: (id: T) => void }) {
  const c = useTema().cores;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ ...tipo.corpo(12, "semibold"), color: c.textoSuave }}>{rotulo}</Text>
      <View style={s.chips} accessibilityRole="radiogroup">
        {opcoes.map((o) => {
          const on = o.id === valor;
          return (
            <Pressable key={o.id} onPress={() => aoEscolher(o.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
              style={[s.chip, { borderColor: on ? c.primario : c.borda, backgroundColor: on ? c.primario : c.superficie }]}>
              <Text style={{ ...tipo.corpo(13, "semibold"), color: on ? c.sobrePrimario : c.texto }}>{o.nome}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const dia = (t: string) => { const n = Number(t); return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null; };

export function NovoCartaoPopOut({ aberto, aoFechar, aoSalvo }: { aberto: boolean; aoFechar: () => void; aoSalvo: () => void }) {
  const banco = useBanco();
  const c = useTema().cores;
  const [nome, setNome] = useState(""), [limite, setLimite] = useState(""), [fecha, setFecha] = useState(""), [vence, setVence] = useState("");
  const [erro, setErro] = useState("");
  useEffect(() => { if (aberto) { setNome(""); setLimite(""); setFecha(""); setVence(""); setErro(""); } }, [aberto]);
  const pronto = !!nome.trim() && dia(fecha) !== null && dia(vence) !== null;

  async function salvar() {
    if (!pronto) return;
    try {
      await criarCartao(banco, { nome: nome.trim(), limiteCentavos: parseDinheiro(limite) ?? 0, diaFechamento: dia(fecha)!, diaVencimento: dia(vence)! });
      aoSalvo();
    } catch { setErro("Não deu para salvar. Tente de novo."); }
  }

  return (
    <PopOut aberto={aberto} origem={null} aoFechar={aoFechar} titulo="Novo cartão" rodape={{ texto: "Salvar cartão", acao: salvar, desativado: !pronto }}>
      <Campo rotulo="Nome do cartão" value={nome} onChangeText={setNome} placeholder="Ex.: Nubank" />
      <Campo rotulo="Limite (R$)" value={limite} onChangeText={setLimite} placeholder="0,00" keyboardType="decimal-pad" />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}><Campo rotulo="Dia do fechamento" value={fecha} onChangeText={setFecha} placeholder="3" keyboardType="number-pad" maxLength={2} /></View>
        <View style={{ flex: 1 }}><Campo rotulo="Dia do vencimento" value={vence} onChangeText={setVence} placeholder="10" keyboardType="number-pad" maxLength={2} /></View>
      </View>
      <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>Compras no dia do fechamento ou depois entram na fatura do mês seguinte.</Text>
      {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }}>{erro}</Text>}
    </PopOut>
  );
}

export function CompraCartaoPopOut({ aberto, cartao, aoFechar, aoSalvo }: { aberto: boolean; cartao: { id: string; nome: string } | null; aoFechar: () => void; aoSalvo: () => void }) {
  const banco = useBanco();
  const c = useTema().cores;
  const [valor, setValor] = useState(""), [descricao, setDescricao] = useState(""), [data, setData] = useState(hojeLocal()), [parcelas, setParcelas] = useState("1");
  const [categorias, setCategorias] = useState<Categoria[]>([]), [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    if (!aberto) return;
    setValor(""); setDescricao(""); setData(hojeLocal()); setParcelas("1"); setCategoriaId(null); setErro("");
    listarCategorias(banco, "despesa").then(setCategorias).catch(() => {});
  }, [aberto, banco]);
  const centavos = parseDinheiro(valor) ?? 0;
  const n = Math.min(48, Math.max(1, Number(parcelas) || 1));
  const pronto = !!cartao && centavos > 0 && /^\d{4}-\d{2}-\d{2}$/.test(data);

  async function salvar() {
    if (!pronto || !cartao) return;
    try {
      await registrarCompraCartao(banco, { cartaoId: cartao.id, descricao: descricao.trim() || "Compra", totalCentavos: centavos, data, categoriaId, parcelas: n });
      aoSalvo();
    } catch (e) { setErro(e instanceof Error ? e.message : "Não deu para salvar. Tente de novo."); }
  }

  return (
    <PopOut aberto={aberto} origem={null} aoFechar={aoFechar} titulo={cartao ? `Compra no ${cartao.nome}` : "Compra no cartão"} rodape={{ texto: "Salvar compra", acao: salvar, desativado: !pronto }}>
      <Campo rotulo="Valor total (R$)" value={valor} onChangeText={setValor} placeholder="0,00" keyboardType="decimal-pad" />
      <Campo rotulo="Descrição" value={descricao} onChangeText={setDescricao} placeholder="Ex.: Mercado" />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1.4 }}><Campo rotulo="Data (AAAA-MM-DD)" value={data} onChangeText={setData} /></View>
        <View style={{ flex: 1 }}><Campo rotulo="Parcelas" value={parcelas} onChangeText={setParcelas} keyboardType="number-pad" maxLength={2} /></View>
      </View>
      {n > 1 && centavos > 0 && <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>{n}× de cerca de {formatarDinheiro(Math.round(centavos / n))}, uma em cada fatura.</Text>}
      {categorias.length > 0 && <Chips rotulo="Categoria" opcoes={categorias.map((k) => ({ id: k.id, nome: k.nome }))} valor={categoriaId} aoEscolher={setCategoriaId} />}
      {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }}>{erro}</Text>}
    </PopOut>
  );
}

export function PagarFaturaPopOut({ aberto, cartao, aoFechar, aoSalvo }: { aberto: boolean; cartao: { id: string; nome: string } | null; aoFechar: () => void; aoSalvo: () => void }) {
  const banco = useBanco();
  const c = useTema().cores;
  const [faturas, setFaturas] = useState<FaturaAberta[] | null>(null);
  const [contas, setContas] = useState<Conta[]>([]), [contaId, setContaId] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    if (!aberto || !cartao) return;
    setFaturas(null); setErro("");
    Promise.all([faturasEmAberto(banco, cartao.id), listarContas(banco)]).then(([fs, cs]) => {
      setFaturas(fs); setContas(cs); setContaId((atual) => atual ?? cs[0]?.id ?? null);
    }).catch(() => setFaturas([]));
  }, [aberto, banco, cartao]);
  const f = faturas?.[0];

  async function pagar() {
    if (!f || !contaId) return;
    try { await pagarFatura(banco, f.faturaId, contaId, hojeLocal()); aoSalvo(); }
    catch (e) { setErro(e instanceof Error ? e.message : "Não deu para pagar. Tente de novo."); }
  }

  return (
    <PopOut aberto={aberto} origem={null} aoFechar={aoFechar} titulo="Pagar fatura"
      rodape={f ? { texto: `Pagar ${formatarDinheiro(f.totalCentavos)}`, acao: pagar, desativado: !contaId } : undefined}>
      {faturas === null ? null : !f ? (
        <Text style={{ ...tipo.corpo(14), color: c.textoSuave }}>Nenhuma fatura em aberto no {cartao?.nome}.</Text>
      ) : (
        <>
          <Text style={{ ...tipo.corpo(14), color: c.texto }}>
            Fatura de {String(f.mes).padStart(2, "0")}/{f.ano} do {cartao?.nome}, vence em {f.vencimento.slice(8, 10)}/{f.vencimento.slice(5, 7)}.
          </Text>
          {contas.length === 0
            ? <Text style={{ ...tipo.corpo(13), color: c.erro }}>Crie uma conta para pagar a fatura com ela.</Text>
            : <Chips rotulo="Pagar com a conta" opcoes={contas.map((k) => ({ id: k.id, nome: k.nome }))} valor={contaId} aoEscolher={setContaId} />}
          <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>O valor sai da conta como transferência: os gastos já contaram no dia de cada compra.</Text>
          {faturas!.length > 1 && <Text style={{ ...tipo.corpo(12), color: c.textoSuave }}>Depois desta, ainda há {faturas!.length - 1} {faturas!.length - 1 === 1 ? "fatura" : "faturas"} com parcelas.</Text>}
        </>
      )}
      {!!erro && <Text style={{ ...tipo.corpo(13), color: c.erro }}>{erro}</Text>}
    </PopOut>
  );
}

const s = StyleSheet.create({
  campo: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 15 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, justifyContent: "center" },
});
