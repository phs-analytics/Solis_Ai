# Política de Privacidade — Solis

**Versão 1.0 — 15 de novembro de 2026**

## Resumo

O Solis é um app de organização financeira pessoal.
**Os seus dados ficam só no seu aparelho.** Não criamos conta, não enviamos nada para servidores nossos (não temos servidor) e não compartilhamos suas informações com terceiros. As únicas conexões externas são opcionais e você liga se quiser (seção 4).

---

## 1. Quem somos

Solis é desenvolvido por **phs-analytics** como projeto de código aberto.
Contato: `336734781+phs-analytics@users.noreply.github.com`
Repositório: <https://github.com/phs-analytics/Solis_Ai>

---

## 2. Dados que coletamos (e os que não coletamos)

### Dados que ficam só no seu aparelho

| Dado | Para quê |
|---|---|
| Contas, lançamentos e categorias que você cadastra | Funcionar o app |
| Configurações do app (tema, senha mestra) | Preferências pessoais |
| Data e hora em que você aceitou estes termos | Conformidade legal (LGPD art. 7º) |
| Perfil (nome, pronomes, gênero, nascimento, perfil de investidor) e dívidas que você cadastra | Personalizar o app e a Solis AI; fica no banco cifrado |
| Foto de perfil (opcional) | Mostrar no seu Perfil. É copiada para a pasta privada do app, que outros apps não acessam; não fica dentro do banco cifrado e não entra no backup `.solis` |

### O que **não** coletamos

- Nome, CPF, e-mail, telefone ou qualquer dado de identificação.
- Localização, câmera, microfone ou contatos.
- Dados de uso, eventos de analytics ou logs de erro enviados para fora do aparelho.

**Princípio:** se não precisamos de um dado para o app funcionar, não pedimos.

---

## 3. Banco de dados cifrado

Todos os seus dados são armazenados em um banco SQLite cifrado com **SQLCipher** (AES-256).
A chave é derivada da sua senha mestra e guardada no **Android Keystore** do seu aparelho — um chip de segurança que impede a extração da chave mesmo com acesso físico ao aparelho.

---

## 4. Dados de mercado (Etapa 6+)

O app consulta serviços externos para exibir indicadores e cotações. A opção "Buscar cotações online" vem **ligada**; você pode desligá-la a qualquer momento em Mais.

| Serviço | O que é enviado | Para quê | Base legal |
|---|---|---|---|
| Banco Central do Brasil (`api.bcb.gov.br`) | Nada (consulta pública) | Selic e CDI | Legítimo interesse público |
| IBGE (`servicodados.ibge.gov.br`) | Nada (consulta pública) | IPCA mensal | Legítimo interesse público |
| Banco Central do Brasil, "Taxas de juros por instituição financeira" (`olinda.bcb.gov.br`) | Nada (consulta pública; a tabela inteira é baixada e o filtro por banco é feito no seu celular) | Comparar juros de empréstimo, cartão e cheque especial | Legítimo interesse público |
| Notícias do gov.br (RSS público) | Nada (só leitura; o app abre apenas links gov.br) | Notícias sobre dívidas, renegociação e direitos | Legítimo interesse público |
| **brapi.dev** | Códigos de ativos (ex.: PETR4) que você abre, favorita ou tem na carteira, e o texto que você digita na busca de Mercado; a sua chave da brapi, se você cadastrar uma | Cotação, lista "Em alta" e histórico de preços | **Legítimo interesse** (ligado por padrão; você desliga em Mais) |

> **brapi.dev** é um serviço terceiro brasileiro de dados de mercado. Com as cotações online ligadas, os códigos dos seus ativos (ex.: "PETR4", "VALE3") são enviados ao servidor da brapi.dev para retornar o preço atual. Esses códigos **não identificam você pessoalmente**, mas revelam quais ativos você acompanha. A política de privacidade da brapi.dev está em <https://brapi.dev>.
>
> Para não enviar nenhum dado à brapi.dev, desligue "Buscar cotações online" em Mais. A carteira continua mostrando os valores que vieram do seu banco.
>
> A chave da brapi (opcional) fica só no armazenamento seguro do celular e é enviada apenas à brapi.dev.
>
> A mesma opção "Buscar cotações online" também controla o download, no máximo uma vez por dia, das taxas de juros do Banco Central e das notícias do gov.br. Nenhum dado seu vai nessas consultas. As dívidas que você cadastrar no Solis ficam apenas no banco de dados cifrado do seu celular e nunca são enviadas a ninguém.

### Conexão bancária com o Meu Pluggy (opcional, desligada por padrão)

| Serviço | O que é enviado | O que volta | Base legal |
|---|---|---|---|
| **Pluggy** (`api.pluggy.ai`) | Seu Client ID, Client Secret e os itemIds que você cadastrou | Saldos, lançamentos e investimentos dos bancos que **você** conectou no Meu Pluggy | **Consentimento** (você cadastra as credenciais em Mais → Conexão bancária) |

- O Solis não manda seus lançamentos, sua senha nem outros dados para a Pluggy; só baixa o que ela já tem.
- **A Pluggy, porém, recebe e guarda os dados dos bancos que você conecta no site dela**, segundo a política dela (<https://www.pluggy.ai/legal>), que prevê uso de parceiros e armazenamento fora do Brasil. Essa relação é entre você e a Pluggy.
- As credenciais ficam no armazenamento seguro do Android; os dados baixados, no banco cifrado. "Desconectar" apaga as credenciais; "Apagar todos os dados" apaga tudo.
- Passo a passo e riscos: [GUIDE_PLUGGY.md](GUIDE_PLUGGY.md).

---

## 5. Seus direitos (LGPD — Lei 13.709/2018)

| Direito | Como exercer |
|---|---|
| Acessar seus dados | Todos estão no app, visíveis para você |
| Exportar seus dados | Mais → Exportar backup (arquivo `.solis` cifrado; abre só com a sua senha). Você escolhe onde guardar, como o seu Google Drive; o Solis não envia o arquivo para lugar nenhum. Quem tiver o arquivo pode tentar adivinhar a senha sem limite de tentativas; por isso a senha tem no mínimo 12 caracteres. |
| Excluir seus dados | Mais → Apagar todos os dados (apaga o banco, a foto, as chaves, as preferências e o modelo da Solis AI, e volta ao cadastro) |
| Saber quais fornecedores processam seus dados | Seção 4 acima (brapi.dev, ligada por padrão; Pluggy, só se você conectar) |
| Parar de enviar códigos à brapi.dev | Desligue "Buscar cotações online" em Mais |
| Revogar todo consentimento | Desinstale o app — os dados são apagados pelo Android |

---

## 6. Idade mínima

O Solis é indicado para maiores de **13 anos**.
Menores de 18 anos devem usar o app com ciência dos pais ou responsáveis.
Não coletamos dados que nos permitam identificar a idade do usuário.

---

## 7. Inteligência Artificial

A Solis AI roda **localmente no seu aparelho**.
- Nunca envia seus dados para servidores externos.
- Nunca retreina o modelo com seus dados sem sua permissão explícita.
- Todo conteúdo gerado pela IA é identificado como tal dentro do app.
- O histórico da conversa fica guardado no banco cifrado do aparelho. Você pode apagá-lo a qualquer momento no botão de limpar do chat.
- **Microfone (opcional):** só é usado quando você toca no botão de falar, e só depois de você permitir. A fala vira texto **no próprio aparelho** (reconhecimento offline do Android). O Solis não usa reconhecimento pela internet; se o celular não tiver o offline, o botão avisa e não grava nada. O áudio não é guardado.

---

## 8. Dependências de código aberto

O Solis usa bibliotecas de código aberto. As licenças são cumpridas e estão listadas em `LICENSES.md` no repositório.

---

## 9. Alterações nesta política

Mudanças serão publicadas no repositório e comunicadas dentro do app.
A data da versão em vigor fica registrada no seu aparelho junto com o momento em que você aceitou.

---

## 10. Contato

Dúvidas, solicitações de direitos ou reclamações de direitos autorais:
`336734781+phs-analytics@users.noreply.github.com`
