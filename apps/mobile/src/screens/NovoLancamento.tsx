import React, { useEffect, useState } from "react";
import { StyleSheet, View, Pressable, ScrollView, Switch, Alert, ToastAndroid } from "react-native";
import { Texto as Text, Entrada as TextInput } from "../components/Texto";
import { SafeScreen } from "../components/SafeScreen";
import { useTema } from "../theme";
import { useBanco } from "../contexto/BancoContext";
import { aprenderCategoria, atualizarLancamento, buscarLancamento, criarLancamento, criarTransferencia, excluirLancamento, listarContas, listarCategorias, garantirCategoriasPadrao, hojeLocal } from "@solis/dados";
import type { Conta, Categoria, Lancamento, TipoLancamento } from "@solis/dados";
import { parseDinheiro } from "../utils/dinheiro";
import type { RootStackParams } from "../navigation";

type Tipo = TipoLancamento;

export function NovoLancamento({ onSalvo, inicial }: { onSalvo?: () => void; inicial?: RootStackParams["NovoLancamento"] }) {
  const tema = useTema();
  const c = tema.cores;
  const banco = useBanco();

  // A Home abre esta tela já preenchida (ações rápidas e "Registrar" de uma previsão).
  const [tipo, setTipo] = useState<Tipo>(inicial?.tipo ?? "despesa");
  const [valor, setValor] = useState(inicial?.valorCentavos ? (inicial.valorCentavos / 100).toFixed(2).replace(".", ",") : "");
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [data, setData] = useState(hojeLocal());
  const [contaId, setContaId] = useState<string | null>(inicial?.contaId ?? null);
  const [destinoId, setDestinoId] = useState<string | null>(null);
  const [categoriaId, setCategoriaId] = useState<string | null>(inicial?.categoriaId ?? null);
  const [contas, setContas] = useState<Conta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [salvando, setSalvando] = useState(false);
  // Edição: o lançamento como está no banco. Do Meu Pluggy só muda categoria e descrição; transferência não troca de tipo nem de conta.
  const [original, setOriginal] = useState<Lancamento | null>(null);
  const editando = !!inicial?.id;
  const doBanco = !!original?.externoId;
  const travaTipo = editando && (doBanco || !!original?.parId || original?.tipo === "transferencia");

  useEffect(() => {
    if (!inicial?.id) return;
    buscarLancamento(banco, inicial.id).then((l) => {
      if (!l) return;
      setOriginal(l);
      setTipo(l.tipo);
      setValor((Math.abs(l.valorCentavos) / 100).toFixed(2).replace(".", ","));
      setDescricao(l.descricao);
      setData(l.data);
      setContaId(l.contaId);
      setCategoriaId(l.categoriaId);
    }).catch(() => Alert.alert("Não deu para abrir", "Tente de novo."));
  }, [banco, inicial?.id]);

  async function salvarEdicao(centavos: number) {
    if (!original) return;
    const sinal = original.parId ? Math.sign(original.valorCentavos) : tipo === "despesa" ? -1 : 1;
    await atualizarLancamento(banco, original.id, doBanco
      ? { descricao, categoriaId }
      : { descricao, categoriaId, data, tipo, valorCentavos: sinal * Math.abs(centavos) });
    if (categoriaId && categoriaId !== original.categoriaId) {
      const n = await aprenderCategoria(banco, descricao || original.descricao, categoriaId);
      if (n > 0) ToastAndroid.show(`Categoria aplicada também em ${n} ${n === 1 ? "lançamento parecido" : "lançamentos parecidos"}.`, ToastAndroid.LONG);
    }
  }

  function excluir() {
    if (!original) return;
    const par = original.parId ? " As duas pontas da transferência saem juntas." : "";
    Alert.alert("Excluir lançamento?", `Isso não tem volta.${par}`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => {
        excluirLancamento(banco, original.id).then(() => onSalvo?.())
          .catch((e) => Alert.alert("Não deu para excluir", e instanceof Error ? e.message : "Tente de novo."));
      } },
    ]);
  }

  useEffect(() => {
    (async () => {
      await garantirCategoriasPadrao(banco);
      const [cs, cats] = await Promise.all([listarContas(banco), listarCategorias(banco, tipo)]);
      setContas(cs);
      setCategorias(cats);
      if (cs.length > 0 && !contaId) setContaId(cs[0].id);
    })();
  }, [banco, tipo]);

  async function salvar() {
    const centavos = parseDinheiro(valor);
    if (!centavos || centavos <= 0) {
      Alert.alert("Valor inválido", "Digite um valor maior que zero.");
      return;
    }
    if (editando) {
      setSalvando(true);
      try {
        await salvarEdicao(centavos);
        onSalvo?.();
      } catch (e) {
        Alert.alert("Não deu para salvar", e instanceof Error ? e.message : "Tente de novo.");
      } finally {
        setSalvando(false);
      }
      return;
    }
    if (!contaId) {
      Alert.alert("Conta", "Selecione uma conta.");
      return;
    }
    const destino = tipo === "transferencia" ? contas.find((ct) => ct.id === destinoId && ct.id !== contaId) : undefined;
    if (tipo === "transferencia" && !destino) {
      Alert.alert("Conta de destino", "Escolha para qual conta o dinheiro vai.");
      return;
    }
    setSalvando(true);
    try {
      if (destino) {
        // Transferência: sai de uma conta e entra na outra, então o saldo total não muda.
        const origem = contas.find((ct) => ct.id === contaId)!;
        await criarTransferencia(banco, {
          de: { contaId, descricao: descricao || `Para ${destino.nome}` },
          para: { contaId: destino.id, descricao: descricao || `De ${origem.nome}` },
          centavos, data, categoriaId,
        });
      } else {
        const valorFinal = tipo === "despesa" ? -Math.abs(centavos) : Math.abs(centavos);
        await criarLancamento(banco, {
          contaId, valorCentavos: valorFinal, descricao, categoriaId, data, tipo, recorrente: false,
        });
      }
      onSalvo?.();
    } catch (e) {
      Alert.alert("Erro", "Não foi possível salvar o lançamento.");
    } finally {
      setSalvando(false);
    }
  }

  const TIPOS: { label: string; valor: Tipo }[] = [
    { label: "Despesa", valor: "despesa" },
    { label: "Receita", valor: "receita" },
    { label: "Transferência", valor: "transferencia" },
  ].filter((t) => !editando || t.valor !== "transferencia" || tipo === "transferencia") as { label: string; valor: Tipo }[];

  return (
    <SafeScreen>
      <ScrollView contentContainerStyle={[s.scroll, { paddingHorizontal: tema.spacing.lg }]}>
        <Text style={[tema.font.titulo, { color: c.texto, marginBottom: doBanco ? 8 : 20 }]}>{editando ? "Editar lançamento" : "Novo lançamento"}</Text>
        {doBanco && (
          <Text style={{ color: c.textoSuave, fontSize: 13, marginBottom: 12 }}>
            Veio do seu banco pelo Meu Pluggy: dá para mudar a categoria e a descrição. Valor, data e conta seguem o banco.
          </Text>
        )}

        {/* Tipo */}
        <Text style={[s.rotulo, { color: c.textoSuave }]}>Tipo</Text>
        <View style={s.row}>
          {TIPOS.map((t) => (
            <Pressable key={t.valor}
              style={[s.chip, { borderColor: c.borda, backgroundColor: tipo === t.valor ? c.primario : c.superficie }]}
              onPress={() => setTipo(t.valor)} disabled={travaTipo}
              accessibilityRole="radio" accessibilityState={{ checked: tipo === t.valor, disabled: travaTipo }}>
              <Text style={{ color: tipo === t.valor ? c.sobrePrimario : c.textoSuave, fontWeight: "600", fontSize: 13 }}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Valor */}
        <Text style={[s.rotulo, { color: c.textoSuave }]}>Valor (R$)</Text>
        <TextInput
          style={[s.input, { backgroundColor: c.superficie, color: c.texto, borderColor: c.borda }]}
          placeholder="0,00"
          placeholderTextColor={c.textoSuave}
          keyboardType="decimal-pad"
          value={valor}
          onChangeText={setValor}
          editable={!doBanco}
          accessibilityLabel="Valor do lançamento"
        />

        {/* Descrição */}
        <Text style={[s.rotulo, { color: c.textoSuave }]}>Descrição</Text>
        <TextInput
          style={[s.input, { backgroundColor: c.superficie, color: c.texto, borderColor: c.borda }]}
          placeholder="Ex: Mercado, Salário…"
          placeholderTextColor={c.textoSuave}
          value={descricao}
          onChangeText={setDescricao}
          accessibilityLabel="Descrição do lançamento"
        />

        {/* Data */}
        <Text style={[s.rotulo, { color: c.textoSuave }]}>Data (AAAA-MM-DD)</Text>
        <TextInput
          style={[s.input, { backgroundColor: c.superficie, color: c.texto, borderColor: c.borda }]}
          placeholder="2026-11-15"
          placeholderTextColor={c.textoSuave}
          value={data}
          onChangeText={setData}
          editable={!doBanco}
          accessibilityLabel="Data do lançamento"
        />

        {/* Conta */}
        <Text style={[s.rotulo, { color: c.textoSuave }]}>{tipo === "transferencia" ? "Da conta" : "Conta"}</Text>
        <View style={s.row}>
          {contas.map((ct) => (
            <Pressable key={ct.id}
              style={[s.chip, { borderColor: c.borda, backgroundColor: contaId === ct.id ? c.primario : c.superficie }]}
              onPress={() => setContaId(ct.id)} disabled={editando}
              accessibilityRole="radio" accessibilityState={{ checked: contaId === ct.id, disabled: editando }}>
              <Text style={{ color: contaId === ct.id ? c.sobrePrimario : c.textoSuave, fontWeight: "600", fontSize: 13 }}>
                {ct.nome}
              </Text>
            </Pressable>
          ))}
        </View>

        {tipo === "transferencia" && !editando && (
          <>
            <Text style={[s.rotulo, { color: c.textoSuave }]}>Para a conta</Text>
            {contas.length < 2 ? (
              <Text style={{ color: c.textoSuave, fontSize: 13 }}>Crie uma segunda conta para transferir entre elas.</Text>
            ) : (
              <View style={s.row}>
                {contas.filter((ct) => ct.id !== contaId).map((ct) => (
                  <Pressable key={ct.id}
                    style={[s.chip, { borderColor: c.borda, backgroundColor: destinoId === ct.id ? c.primario : c.superficie }]}
                    onPress={() => setDestinoId(ct.id)}
                    accessibilityRole="radio" accessibilityState={{ checked: destinoId === ct.id }}>
                    <Text style={{ color: destinoId === ct.id ? c.sobrePrimario : c.textoSuave, fontWeight: "600", fontSize: 13 }}>
                      {ct.nome}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

        {/* Categoria */}
        <Text style={[s.rotulo, { color: c.textoSuave }]}>Categoria</Text>
        <View style={[s.row, { flexWrap: "wrap" }]}>
          {categorias.map((cat) => (
            <Pressable key={cat.id}
              style={[s.chip, { borderColor: c.borda, backgroundColor: categoriaId === cat.id ? c.primario : c.superficie }]}
              onPress={() => setCategoriaId(cat.id)}
              accessibilityRole="radio" accessibilityState={{ checked: categoriaId === cat.id }}>
              <Text style={{ color: categoriaId === cat.id ? c.sobrePrimario : c.textoSuave, fontSize: 13 }}>
                {cat.icone} {cat.nome}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Salvar */}
        <Pressable
          style={[s.botao, { backgroundColor: salvando ? c.textoSuave : c.primario, marginTop: 24 }]}
          onPress={salvar}
          disabled={salvando}
          accessibilityRole="button"
          accessibilityLabel="Salvar lançamento"
        >
          <Text style={{ color: c.sobrePrimario, fontWeight: "700", fontSize: 16 }}>
            {salvando ? "Salvando…" : "Salvar"}
          </Text>
        </Pressable>
        {editando && original && !doBanco && (
          <Pressable style={[s.botao, { borderWidth: 1, borderColor: c.erro, marginTop: 12 }]} onPress={excluir} disabled={salvando}
            accessibilityRole="button" accessibilityLabel="Excluir lançamento">
            <Text style={{ color: c.erro, fontWeight: "700", fontSize: 16 }}>Excluir</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeScreen>
  );
}

const s = StyleSheet.create({
  scroll: { paddingTop: 16, paddingBottom: 48 },
  rotulo: { fontSize: 12, fontWeight: "600", marginBottom: 6, marginTop: 16 },
  input: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 50, borderWidth: 1 },
  botao: { borderRadius: 50, paddingVertical: 16, alignItems: "center" },
});
