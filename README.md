# Visual Diff AI Reporter

![Visual Diff AI Reporter](cover.png)

Extensão para **Google Chrome (Manifest V3)** que transforma qualquer página web em um
canvas de edição visual. Você seleciona elementos, altera texto, tipografia, cores e
espaçamentos vendo o resultado em tempo real, registra notas de contexto e exporta um
relatório **Markdown** com o diff exato **antes/depois** — pronto para ser entregue a um
agente de IA de código (Cursor, Claude Code, Copilot, etc.) aplicar no código-fonte.

Não há build, servidor, conta ou analytics: é JS/HTML/CSS puro, executado 100% no navegador.

- **Versão:** 1.0.0
- **Chrome mínimo:** 102
- **Idioma da interface:** pt-BR
- **Licença/distribuição:** gratuita, para uso pessoal e profissional

---

## O que a extensão faz

1. Injeta um inspetor visual na aba ativa **sob demanda** (só quando você ativa).
2. Deixa você passar o mouse e clicar em qualquer elemento da página para carregá-lo no painel.
3. Permite editar **conteúdo e estilo** do elemento ao vivo (com o site funcionando normalmente).
4. Guarda um **snapshot original** de cada elemento antes da primeira edição.
5. Registra cada mudança como um item de diff: seletor CSS, HTML renderizado, arquivo/regra
   de origem quando detectável, propriedade, valor **antes** e **depois**.
6. Permite anexar **notas/comentários** a elementos, servindo de contexto extra para a IA.
7. Exporta tudo em um único arquivo **`.md`** (`visual-edits-report.md`), organizado por
   elemento, com instruções explícitas para o agente aplicar as mudanças.
8. Deixa **desfazer** mudanças individualmente ou **restaurar toda a página** ao estado original.

A interface do painel vive em um **Shadow DOM fechado**, então o CSS do site hospedeiro nunca
vaza para a UI (e vice-versa). A extensão ignora seus próprios cliques/hover e bloqueia a
navegação da página enquanto o modo de inspeção está ativo.

---

## Como usar (fluxo típico)

1. Abra qualquer página `http(s)://`.
2. Ative a extensão pelo **ícone da barra** ou pelo atalho `Ctrl+Shift+E` / `Cmd+Shift+E`.
   O painel abre à direita e o badge fica **ON**.
3. Passe o mouse pela página: o elemento sob o cursor é contornado com um rótulo.
4. Clique no elemento que quer alterar — o painel carrega seletor, HTML e propriedades.
5. Edite na aba **Edit**. Cada alteração vira uma linha na aba **Changes**.
6. Use a aba **Comments** para registrar intenções que não são só CSS (ex.: "trocar por um
   SVG de check", "manter contraste AA").
7. Revise a aba **Changes**, desfaça o que não quiser (undo individual) ou **restaure a página**.
8. Clique em **Exportar relatório (.md)**. O arquivo é salvo na pasta de downloads padrão.
9. Entregue o `.md` ao seu agente de IA junto do repositório do site.

Para desligar: clique no **X**, pressione `Esc`, ou use o atalho novamente. Desligar remove o
inspetor e restaura o comportamento normal da página.

---

## Abas do painel

### Edit
- Cabeçalho do elemento: tag, classes e selo **selecionado**.
- **Seletor CSS** gerado automaticamente, com botão de copiar.
- Linha **Origem do estilo** (arquivo/regra "mapped") quando o CSS é acessível.
- **Conteúdo (`innerText`)** — edita o texto preservando a estrutura do elemento:
  se o elemento tem filhos, altera o primeiro nó de texto; senão, substitui o texto.
- **Tipografia (`computed`):** `font-size` (px), `font-weight` (select 300–800),
  `line-height` (número/px/%) e **align** (left/center/right/justify).
- **Cores:** `color` e `background-color`, com **color picker** e campo **hex** sincronizados.
- **Espaçamento:** `padding` T/R/B/L e `margin` top/bottom (px).
- Tudo é aplicado com `style.setProperty(prop, valor, "important")`, refletindo na hora.

### Comments
- A nota é **vinculada ao elemento selecionado** (mostra `<tag> seletor`).
- Textarea para escrever a instrução e botão **Adicionar**.
- Lista das notas da sessão, cada uma com o seletor e botão de remover.
- As notas entram no relatório como **contexto adicional** de cada elemento.

### Changes
- Contador total de alterações (badge na aba).
- Cada linha mostra propriedade, valor antigo → novo (com escape de pipes para Markdown),
  e um botão de **undo** que reverte só aquela alteração.
- **Snapshot original:** o primeiro estado de cada elemento (style inline + texto) é
  preservado antes de qualquer edição; o undo restaura a partir dele.
- Botão **Restaurar página original:** reverte o DOM de todos os elementos tocados e limpa
  a sessão (mudanças + notas).

---

## O relatório `.md`

O arquivo `visual-edits-report.md` é gerado localmente e baixado pelo navegador
(via `chrome.downloads`, com fallback para link `data:`). A estrutura é:

1. **Cabeçalho** — nome da extensão/versão, URL, título da página, viewport, contagem de
   alterações e notas, data/hora da captura.
2. **Resumo das alterações** — tabela `# | Elemento | Propriedade | Antes | Depois`.
3. **Alterações por elemento** — uma seção por seletor contendo:
   - seletor CSS,
   - **HTML renderizado** do elemento (bloco `html`),
   - **origem do estilo** (arquivo/regra, ou "estilo inline"),
   - tabela de diff daquele elemento,
   - **instrução adicional** (a nota associada, se houver).
4. **Instruções para o agente** — regras explícitas: localizar cada seletor, alterar
   **somente** as propriedades listadas, preservar classes/DOM/media query e usar o valor
   "Depois" como conteúdo final em mudanças de `innerText`.

Exemplo reduzido:

````md
# Visual Edits Report

## 1. Sessão
| Campo | Valor |
| --- | --- |
| URL | `https://exemplo.com/` |
| Viewport | `1440 × 900 px` |
| Alterações | `1` |

## 2. Resumo das alterações
| # | Elemento | Propriedade | Antes | Depois |
| --- | --- | --- | --- | --- |
| 1 | `h1.hero-title` | `color` | `rgb(17, 17, 17)` | `#0F172A` |

## 3. Alterações por elemento

### 3.1 `h1.hero-title`
**Elemento / Seletor**
`h1.hero-title`

**Estrutura HTML renderizada**
```html
<h1 class="hero-title">Construa mais rápido</h1>
```

**Origem do estilo**
`/assets/app.css:42` → seletor `.hero-title`

**Alterações solicitadas (diff)**
| # | Propriedade | Antes | Depois |
| --- | --- | --- | --- |
| 1 | `color` | `rgb(17, 17, 17)` | `#0F172A` |

**Instrução adicional**
> Manter contraste AA no fundo claro.
````

> Dica: entregue o `.md` inteiro ao agente; ele foi escrito para ser lido por máquina,
> com tabelas e blocos de código delimitados.

---

## Instalação

### Opção A — pasta do projeto (desenvolvedor)
1. Abra `chrome://extensions`.
2. Ative **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione esta pasta.
4. Fixe o ícone na barra de ferramentas (opcional) e abra uma página `http(s)://`.

### Opção B — zip
1. Baixe `visual-diff-ai-reporter-v1.0.0.zip`.
2. Descompacte.
3. Siga os passos 1–4 acima apontando para a pasta descompactada.

### Atualizando
Substitua os arquivos na pasta carregada e clique em **Recarregar** no card da extensão em
`chrome://extensions`. Recarregue também a aba em que o inspetor estava ativo.

---

## Atalhos

| Ação | Windows/Linux | macOS |
| --- | --- | --- |
| Ativar/desativar inspetor | `Ctrl+Shift+E` | `Cmd+Shift+E` |
| Desativar inspetor (com ele aberto) | `Esc` | `Esc` |

O atalho pode ser alterado em `chrome://extensions/shortcuts`.

---

## Arquitetura e arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `manifest.json` | Manifest V3, permissões, action, comando de teclado, recursos web acessíveis. |
| `background.js` | Service worker: alterna o inspetor na aba ativa, injeta o content script sob demanda, mantém o badge `ON` e faz o download do `.md` via `chrome.downloads`. |
| `content.js` | Núcleo: inspetor (pointermove/click em captura), painel em Shadow DOM fechado, snapshot, engine de diff, source map de CSS, notas, undo/reset, geração e exportação do Markdown. |
| `editor.css` | Estilos dos overlays de hover/seleção e do cursor de edição, injetados sem afetar o layout do site. |
| `panel.css` | Reset + UI do painel, carregado apenas dentro do ShadowRoot. |
| `icons/` | `icon16.png`, `icon48.png`, `icon128.png` da action. |

### Como o diff é montado
- **Snapshot:** na primeira edição de um elemento, são guardados `outerHTML` resumido,
  `innerText` e o `style` inline original, indexados pelo seletor.
- **Source map:** varre `document.styleSheets` (ignorando folhas bloqueadas por CORS) e testa
  `element.matches(rule.selectorText)`; a regra vencedora e o `href` do arquivo são anexados
  a cada mudança quando disponíveis.
- **Log de alterações:** `{ id, selector, tag, classes, html, property, oldValue, newValue,
  source, time }`; edições consecutivas da mesma propriedade no mesmo elemento são
  **coalescidas** em um único item.
- **Undo:** restaura o valor antigo daquela propriedade (ou o texto original) e remove o item.
- **Reset:** reaplica o snapshot de cada elemento e limpa mudanças/notas, devolvendo a página
  ao estado em que estava quando o inspetor tocou cada elemento pela primeira vez.

---

## Permissões e por quê

| Permissão | Uso |
| --- | --- |
| `activeTab` | Acessar a aba apenas quando você ativa a extensão (sem acesso permanente a todos os sites). |
| `scripting` | Injetar `editor.css` + `content.js` na aba ativa sob demanda. |
| `downloads` | Salvar o relatório `.md` de forma confiável via `chrome.downloads`. |

Não há `host_permissions` amplas, `storage` remoto, `cookies` ou qualquer request de rede.

---

## Privacidade e segurança

- **Nada sai do navegador.** Nenhum HTML, texto, nota ou métrica é enviado a servidores.
- **Sem analytics, telemetria, conta ou login.**
- O relatório é montado em memória e baixado localmente.
- O painel é isolado em Shadow DOM fechado; o site não acessa a UI da extensão.
- A extensão reconhece seus próprios elementos via `event.composedPath()` e não os trata
  como parte da página.
- Enquanto o inspetor está ativo, a navegação por link/clique na página é bloqueada para
  evitar perda acidental da sessão.

---

## Limitações conhecidas

- Páginas internas do Chrome (`chrome://`, `edge://`, `about:`), a Chrome Web Store e o
  visualizador de PDF **não permitem injeção** — a extensão avisa e não ativa.
- Regras de CSS de folhas **bloqueadas por CORS** não aparecem na linha "Origem do estilo";
  o diff continua funcionando, só sem o arquivo de origem.
- A sessão vive na aba; **recarregar a página** limpa mudanças e notas (o DOM e o snapshot
  pertencem àquele documento).
- O inspetor trabalha no **frame principal** (`allFrames: false`).
- Alterações são aplicadas como estilo inline `!important`; o relatório traduz isso para a
  propriedade CSS correspondente, mas a decisão final de onde aplicar é do agente/dev.

---

## Solução de problemas

- **Não baixa o `.md`:** verifique se a permissão *Downloads* está concedida para o Chrome e
  se não há bloqueio de download múltiplo. Se o service worker falhar, a extensão cai
  automaticamente para um link `data:`. Confira erros em `chrome://extensions` →
  *service worker*.
- **Painel não abre:** confirme que a página é `http(s)://` (não `chrome://`). Recarregue a
  extensão e a aba.
- **Atalho não responde:** outro atalho do Chrome pode estar usando `Ctrl/Cmd+Shift+E`;
  redefina em `chrome://extensions/shortcuts`.
- **Mudanças "sumiram":** a página foi recarregada — a sessão é por documento, por design.

---

## Estrutura do repositório

```
.
├── manifest.json
├── background.js
├── content.js
├── editor.css
├── panel.css
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

Este repositório contém **apenas o build pronto para carregar** (o conteúdo de `dist`),
sem dependências, bundler ou instalação de pacotes.
