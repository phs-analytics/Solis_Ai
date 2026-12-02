/**
 * Config plugin: a miniatura do Solis na tela de apps recentes fica em branco (Android 13+),
 * para os saldos não aparecerem. Capturas de tela dentro do app continuam funcionando.
 */
const { withMainActivity } = require("@expo/config-plugins");

const LINHA = "if (android.os.Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)";

function inserir(codigo) {
  if (codigo.includes("setRecentsScreenshotEnabled")) return codigo;
  const ancora = /(\n(\s*)super\.onCreate\([^)]*\)[^\n]*)/;
  // Sem a âncora o build falha, em vez de sair um APK sem a proteção.
  if (!ancora.test(codigo)) throw new Error("withEsconderNosRecentes: super.onCreate não encontrado no MainActivity");
  return codigo.replace(ancora, `$1\n$2${LINHA}`);
}

/** @type {import('@expo/config-plugins').ConfigPlugin} */
const withEsconderNosRecentes = (config) =>
  withMainActivity(config, (mod) => {
    if (mod.modResults.language !== "kt") throw new Error("withEsconderNosRecentes: MainActivity esperado em Kotlin");
    mod.modResults.contents = inserir(mod.modResults.contents);
    return mod;
  });

module.exports = withEsconderNosRecentes;
module.exports.inserir = inserir;
