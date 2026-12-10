/**
 * Visual Diff AI Reporter — injected content script.
 * Vanilla JS ES6+. The whole editor UI lives in a closed Shadow DOM.
 * Nothing from the host page leaks into the panel, and nothing from the panel leaks into the page.
 */
(() => {
  "use strict";

  if (window.__VISUAL_DIFF_AI_REPORTER__) {
    window.__VISUAL_DIFF_AI_REPORTER__.ping?.();
    return;
  }

  const VERSION = "1.0.0";
  const PANEL_URL = chrome.runtime.getURL("panel.css");
  const svg = (inner, size = 10) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICONS = {
    lock: (s = 10) => svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', s),
    x: (s = 10) => svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', s),
    copy: (s = 10) => svg('<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>', s),
    pointer: (s = 16) => svg('<path d="M14 4.1 12 6"/><path d="m5.1 8-2.9-.8"/><path d="m6 12-1.9 2"/><path d="M7.2 2.2 8 5.1"/><path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/>', s),
    fileCode: (s = 9) => svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>', s),
    alignLeft: (s = 10) => svg('<line x1="21" x2="3" y1="6" y2="6"/><line x1="15" x2="3" y1="12" y2="12"/><line x1="17" x2="3" y1="18" y2="18"/>', s),
    alignCenter: (s = 10) => svg('<line x1="21" x2="3" y1="6" y2="6"/><line x1="17" x2="7" y1="12" y2="12"/><line x1="19" x2="5" y1="18" y2="18"/>', s),
    alignRight: (s = 10) => svg('<line x1="21" x2="3" y1="6" y2="6"/><line x1="21" x2="9" y1="12" y2="12"/><line x1="21" x2="7" y1="18" y2="18"/>', s),
    alignJustify: (s = 10) => svg('<line x1="3" x2="21" y1="6" y2="6"/><line x1="3" x2="21" y1="12" y2="12"/><line x1="3" x2="21" y1="18" y2="18"/>', s),
    chevron: (s = 10) => svg('<path d="m6 9 6 6 6-6"/>', s),
    message: (s = 14) => svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', s),
    trash: (s = 9) => svg('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>', s),
    undo: (s = 10) => svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>', s),
    rotate: (s = 9) => svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', s),
    plus: (s = 9) => svg('<path d="M5 12h14"/><path d="M12 5v14"/>', s),
    arrowDown: (s = 10) => svg('<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>', s),
    arrowRight: (s = 8) => svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', s),
    cornerDownLeft: (s = 7) => svg('<path d="m9 10-5 5 5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>', s),
  };
  const SKIP_TAGS = new Set(["HTML", "HEAD", "SCRIPT", "STYLE", "LINK", "META", "TITLE", "BODY"]);
  const STYLE_PROPS = ["font-size", "font-weight", "line-height", "text-align", "color", "background-color", "padding-top", "padding-right", "padding-bottom", "padding-left", "margin-top", "margin-bottom"];

  const state = {
    active: false,
    tab: "edit",
    selected: null,
    hovered: null,
    changes: [],
    notes: [],
    snapshots: new Map(),
    elements: new Map(),
    sourceCache: new Map(),
    seq: 0,
  };

  let host = null;
  let shadow = null;
  let ui = {};
  let hoverOutline = null;
  let hoverLabel = null;
  let selectedOutline = null;
  let selectedLabel = null;
  let toastTimer = null;
  let exporting = false;

  /* ---------------------------------- utils --------------------------------- */

  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const pad = (value) => String(value).padStart(2, "0");
  const clock = () => {
    const date = new Date();
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };
  const escapeHtml = (value) =>
    String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const trim = (value, max = 420) => (value.length > max ? `${value.slice(0, max)}…` : value);

  function generateSelector(element) {
    if (!element || element.nodeType !== 1) return "";
    if (element.id) return `#${CSS.escape(element.id)}`;
    const parts = [];
    let node = element;
    let depth = 0;
    while (node && node.nodeType === 1 && node !== document.documentElement && depth < 6) {
      let part = node.tagName.toLowerCase();
      const classes = Array.from(node.classList).slice(0, 2).filter(Boolean);
      part += classes.map((name) => `.${CSS.escape(name)}`).join("");
      const parent = node.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter((child) => child.tagName === node.tagName);
        if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      if (node.id) break;
      node = node.parentElement;
      depth += 1;
    }
    return parts.join(" > ");
  }

  function summarize(element) {
    const clone = element.cloneNode(true);
    clone.removeAttribute("style");
    const markup = clone.outerHTML.replace(/\s+/g, " ").trim();
    return trim(markup);
  }

  function ensureSnapshot(element) {
    const selector = generateSelector(element);
    state.elements.set(selector, element);
    if (!state.snapshots.has(selector)) {
      state.snapshots.set(selector, {
        selector,
        inlineStyle: element.getAttribute("style"),
        text: element.innerText,
        html: summarize(element),
        at: clock(),
      });
    }
    return state.snapshots.get(selector);
  }

  function normalizeColor(value) {
    if (!value) return "transparent";
    if (value === "transparent") return "transparent";
    if (value.startsWith("#")) return value.toUpperCase();
    const nums = value.match(/[\d.]+/g);
    if (!nums || nums.length < 3) return value;
    if (nums.length > 3 && Number(nums[3]) === 0) return "transparent";
    return `#${nums
      .slice(0, 3)
      .map((channel) => clamp(Math.round(Number(channel)), 0, 255).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`;
  }

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function rgbToHex(value) {
    return normalizeColor(value).startsWith("#") ? normalizeColor(value) : "#FFFFFF";
  }

  function safeMatches(element, selector) {
    try {
      const cleaned = selector.replace(/::(before|after|first-letter|first-line|selection|placeholder|marker)/g, "");
      return element.matches(cleaned);
    } catch {
      return false;
    }
  }

  function sheetLabel(sheet) {
    if (!sheet) return "inline <style>";
    if (sheet.href) {
      try {
        const url = new URL(sheet.href);
        const parts = url.pathname.split("/").filter(Boolean);
        return parts.slice(-2).join("/") || url.hostname;
      } catch {
        return sheet.href;
      }
    }
    const owner = sheet.ownerNode;
    if (owner?.id) return `inline <style#${owner.id}>`;
    return "inline <style>";
  }

  function walkRules(rules, sheet, bucket, offset = 0) {
    if (!rules) return;
    for (let index = 0; index < rules.length; index += 1) {
      const rule = rules[index];
      try {
        if (rule.cssRules && rule.type !== 1) {
          walkRules(rule.cssRules, sheet, bucket, offset + index + 1);
          continue;
        }
        if (rule.selectorText) bucket.push({ rule, sheet, index: offset + index + 1 });
      } catch {
        /* cross-origin or invalid rule */
      }
    }
  }

  function cssSourceFor(element, property) {
    const cacheKey = `${generateSelector(element)}::${property}`;
    if (state.sourceCache.has(cacheKey)) return state.sourceCache.get(cacheKey);

    const inline = element.style?.getPropertyValue(property);
    if (inline) {
      return finalizeSource({
        file: "index.html",
        selector: `${element.tagName.toLowerCase()}[style]`,
        line: "inline",
        kind: "inline",
      });
    }

    const candidates = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue; // CORS-protected file: skipped safely.
      }
      const bucket = [];
      walkRules(rules, sheet, bucket);
      for (const entry of bucket) {
        if (!entry.rule.style) continue;
        if (!entry.rule.style.getPropertyValue(property)) continue;
        if (!safeMatches(element, entry.rule.selectorText)) continue;
        candidates.push({ ...entry, file: sheetLabel(sheet) });
      }
    }

    const source = candidates.length
      ? {
          file: candidates[candidates.length - 1].file,
          selector: candidates[candidates.length - 1].rule.selectorText,
          line: `~${candidates[candidates.length - 1].index}`,
          kind: /tailwind/i.test(candidates[candidates.length - 1].file) ? "tailwind" : "stylesheet",
        }
      : {
          file: "não mapeado (herdado ou utilitário)",
          selector: generateSelector(element),
          line: "—",
          kind: "stylesheet",
        };

    return finalizeSource(source);
  }

  function finalizeSource(source) {
    return source;
  }

  function targetFromEvent(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    if (path.some((node) => node === host)) return null;
    let node = event.target;
    if (!(node instanceof Element)) node = node?.parentElement;
    while (node instanceof SVGElement) node = node.parentElement;
    while (node && !(node instanceof HTMLElement)) node = node.parentElement;
    if (!node || SKIP_TAGS.has(node.tagName)) return null;
    if (node.id?.startsWith("__vd-")) return null;
    return node;
  }

  /* -------------------------------- overlays -------------------------------- */

  function createOverlayElements() {
    hoverOutline = document.createElement("div");
    hoverOutline.id = "__vd-hover-outline";
    hoverOutline.hidden = true;

    selectedOutline = document.createElement("div");
    selectedOutline.id = "__vd-selected-outline";
    selectedOutline.hidden = true;
    selectedOutline.innerHTML = '<span class="vd-corner"></span><span class="vd-corner"></span><span class="vd-corner"></span><span class="vd-corner"></span>';

    hoverLabel = document.createElement("div");
    hoverLabel.id = "__vd-hover-label";
    hoverLabel.hidden = true;

    selectedLabel = document.createElement("div");
    selectedLabel.id = "__vd-selected-label";
    selectedLabel.hidden = true;

    document.documentElement.append(hoverOutline, selectedOutline, hoverLabel, selectedLabel);
  }

  function placeBox(outline, element) {
    if (!element || !document.contains(element)) {
      outline.hidden = true;
      return null;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      outline.hidden = true;
      return null;
    }
    outline.hidden = false;
    outline.style.top = `${rect.top}px`;
    outline.style.left = `${rect.left}px`;
    outline.style.width = `${rect.width}px`;
    outline.style.height = `${rect.height}px`;
    return rect;
  }

  function placeLabel(label, rect, text, mode = "hover") {
    if (!rect) {
      label.hidden = true;
      return;
    }
    label.hidden = false;
    label.innerHTML = text;
    const width = Math.min(label.offsetWidth || 180, window.innerWidth - 12);
    let top = rect.top - 22;
    if (top < 4) top = rect.bottom + 4;
    let left = rect.left;
    if (left + width > window.innerWidth - 6) left = Math.max(4, window.innerWidth - width - 6);
    label.style.top = `${top}px`;
    label.style.left = `${left}px`;
    if (mode === "selected") label.style.color = "#0a0b09";
  }

  function updateOutlines() {
    if (!state.active) {
      hoverOutline.hidden = true;
      selectedOutline.hidden = true;
      hoverLabel.hidden = true;
      selectedLabel.hidden = true;
      return;
    }
    if (state.hovered && state.hovered !== state.selected) {
      const rect = placeBox(hoverOutline, state.hovered);
      if (rect) {
        const classes = Array.from(state.hovered.classList).slice(0, 2).map((name) => `.${name}`).join("");
        placeLabel(
          hoverLabel,
          rect,
          `<b>${state.hovered.tagName.toLowerCase()}</b>${escapeHtml(classes)} <i>·</i> ${Math.round(rect.width)}×${Math.round(rect.height)}`,
        );
      }
    } else {
      hoverOutline.hidden = true;
      hoverLabel.hidden = true;
    }

    if (state.selected && document.contains(state.selected)) {
      const rect = placeBox(selectedOutline, state.selected);
      placeLabel(selectedLabel, rect, `editing ${state.selected.tagName.toLowerCase()}`, "selected");
    } else {
      selectedOutline.hidden = true;
      selectedLabel.hidden = true;
    }
  }

  /* --------------------------------- shadow UI ------------------------------- */

  function buildPanel() {
    host = document.createElement("div");
    host.id = "__vd-ai-host";
    host.style.cssText =
      "all:initial !important;position:fixed !important;inset:0 !important;z-index:2147483646 !important;pointer-events:none !important;display:block !important;";
    shadow = host.attachShadow({ mode: "closed" });

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = PANEL_URL;

    const shell = document.createElement("div");
    shell.className = "vd-shell";
    shell.hidden = true;
    shell.innerHTML = `
      <div class="vd-head">
        <div class="vd-brand">
          <span class="vd-logo" aria-hidden="true"><i></i><i></i></span>
          <div>
            <div class="vd-title">Visual Diff <span>AI</span></div>
            <div class="vd-sub">AI Reporter · v${VERSION}</div>
          </div>
        </div>
        <div class="vd-head-actions">
          <span class="vd-live"><i></i> Inspector on</span>
          <button type="button" class="vd-icon-btn" title="UI isolada via Shadow DOM" aria-label="UI isolada via Shadow DOM">${ICONS.lock(10)}</button>
          <button type="button" class="vd-icon-btn" data-act="close" title="Desativar inspetor" aria-label="Desativar inspetor">${ICONS.x(10)}</button>
        </div>
      </div>
      <div class="vd-tabs" role="tablist">
        <button type="button" class="vd-tab is-active" data-tab="edit" role="tab">Edit</button>
        <button type="button" class="vd-tab" data-tab="notes" role="tab">Comments <b data-count-notes></b></button>
        <button type="button" class="vd-tab" data-tab="changes" role="tab">Changes <b data-count-changes></b></button>
        <span class="vd-tabs-note">Shadow DOM</span>
      </div>
      <div class="vd-body">
        <section class="vd-panel" data-panel="edit">
          <div class="vd-empty" data-empty>
            <span class="vd-empty-icon">${ICONS.pointer(16)}</span>
            <strong>Selecione um elemento</strong>
            <p>Passe o mouse pela página ao lado e clique em qualquer elemento para carregar suas propriedades.</p>
          </div>
          <div class="vd-form" data-form hidden>
            <div class="vd-element-row">
              <span class="vd-tag" data-el-tag>&lt;div&gt;</span>
              <span class="vd-classes" data-el-classes></span>
              <span class="vd-selected-dot"><i></i>selecionado</span>
            </div>
            <label class="vd-label">Seletor <span>CSS selector</span></label>
            <div class="vd-code-row"><code data-el-selector></code><button type="button" class="vd-code-copy" data-act="copy-selector" title="Copiar seletor" aria-label="Copiar seletor">${ICONS.copy(10)}</button></div>
            <div class="vd-source"><span class="vd-source-icon">${ICONS.fileCode(9)}</span><span data-el-source></span><b>mapped</b></div>

            <label class="vd-label">Conteúdo <span>innerText</span></label>
            <textarea class="vd-input vd-textarea" data-field="content" rows="2" spellcheck="false" placeholder="Texto do elemento…"></textarea>

            <div class="vd-divider"></div>
            <label class="vd-label">Tipografia <span>computed</span></label>
            <div class="vd-grid-2">
              <div><span class="vd-mini-label">Font size</span><div class="vd-unit"><input class="vd-input" type="number" min="1" max="400" data-prop="font-size" data-unit="px" /><span>px</span></div></div>
              <div><span class="vd-mini-label">Weight</span><div class="vd-select-wrap"><select class="vd-input" data-prop="font-weight">
                <option>300</option><option>400</option><option>500</option><option>600</option><option>700</option><option>800</option>
              </select><span class="vd-select-chevron">${ICONS.chevron(10)}</span></div></div>
              <div><span class="vd-mini-label">Line height</span><input class="vd-input" data-prop="line-height" data-unit="" /></div>
              <div><span class="vd-mini-label">Align</span><div class="vd-align">
                ${[["left", ICONS.alignLeft(10)], ["center", ICONS.alignCenter(10)], ["right", ICONS.alignRight(10)], ["justify", ICONS.alignJustify(10)]].map(([align, icon]) => `<button type="button" data-align="${align}" title="${align}" aria-label="Alinhar ${align}">${icon}</button>`).join("")}
              </div></div>
            </div>

            <div class="vd-divider"></div>
            <label class="vd-label">Cores <span>hex + picker</span></label>
            <div class="vd-grid-2">
              <div><span class="vd-mini-label">Color</span><div class="vd-color"><input type="color" data-color="color" /><input type="text" data-hex="color" spellcheck="false" /><span class="vd-color-chevron">${ICONS.chevron(9)}</span></div></div>
              <div><span class="vd-mini-label">Background</span><div class="vd-color"><input type="color" data-color="background-color" /><input type="text" data-hex="background-color" spellcheck="false" /><span class="vd-color-chevron">${ICONS.chevron(9)}</span></div></div>
            </div>

            <div class="vd-divider"></div>
            <label class="vd-label">Espaçamento · padding <span>px</span></label>
            <div class="vd-grid-4">
              ${[["T", "padding-top"], ["R", "padding-right"], ["B", "padding-bottom"], ["L", "padding-left"]].map(([label, prop]) => `<div class="vd-mini"><span>${label}</span><input class="vd-input" type="number" data-prop="${prop}" data-unit="px" /></div>`).join("")}
            </div>
            <label class="vd-label vd-label-gap">Margem <span>px</span></label>
            <div class="vd-grid-2">
              <div class="vd-mini"><span>T</span><input class="vd-input" type="number" data-prop="margin-top" data-unit="px" /></div>
              <div class="vd-mini"><span>B</span><input class="vd-input" type="number" data-prop="margin-bottom" data-unit="px" /></div>
            </div>
          </div>
        </section>

        <section class="vd-panel" data-panel="notes" hidden>
          <div class="vd-note-box">
            <div class="vd-note-target" data-note-target>Selecione um elemento</div>
            <textarea class="vd-input vd-textarea" data-note-input rows="3" placeholder="Ex.: substituir este ícone por um SVG de check e manter o contraste AA…"></textarea>
            <div class="vd-note-actions">
              <span>${ICONS.cornerDownLeft(7)} vinculada ao elemento</span>
              <button type="button" class="vd-btn vd-btn-lime vd-btn-sm" data-act="add-note" disabled>${ICONS.plus(9)} Adicionar</button>
            </div>
          </div>
          <div class="vd-section-head"><span>Notas da sessão</span><b data-notes-total>0</b></div>
          <div data-notes-list></div>
        </section>

        <section class="vd-panel" data-panel="changes" hidden>
          <div class="vd-section-head"><span>Alterações</span><b data-changes-total>0</b></div>
          <div data-changes-list></div>
          <div class="vd-snapshot-note"><span>${ICONS.fileCode(8)} Snapshot original</span><p>O primeiro estado de cada elemento é preservado antes de qualquer edição. Undo individual restaura o DOM.</p></div>
          <button type="button" class="vd-btn vd-btn-ghost vd-w-full" data-act="reset">${ICONS.rotate(9)} Restaurar página original</button>
        </section>
      </div>
      <div class="vd-foot">
        <div class="vd-foot-meta"><span><i></i> <b data-foot-host>local</b></span><span class="vd-foot-sec">${ICONS.lock(7)} local session</span></div>
        <button type="button" class="vd-btn vd-btn-lime vd-export" data-act="export">${ICONS.fileCode(12)}<span>Exportar relatório (.md)</span><span class="vd-export-arrow">${ICONS.arrowDown(10)}</span></button>
      </div>
      <div class="vd-toast" data-toast aria-live="polite"></div>
    `;

    shadow.append(link, shell);
    document.documentElement.appendChild(host);
    ui = {
      shell,
      form: shell.querySelector("[data-form]"),
      empty: shell.querySelector("[data-empty]"),
      panelEdit: shell.querySelector('[data-panel="edit"]'),
      panelNotes: shell.querySelector('[data-panel="notes"]'),
      panelChanges: shell.querySelector('[data-panel="changes"]'),
      content: shell.querySelector('[data-field="content"]'),
      noteInput: shell.querySelector("[data-note-input]"),
      noteTarget: shell.querySelector("[data-note-target]"),
      addNote: shell.querySelector('[data-act="add-note"]'),
      changesList: shell.querySelector("[data-changes-list]"),
      notesList: shell.querySelector("[data-notes-list]"),
      footHost: shell.querySelector("[data-foot-host]"),
      toast: shell.querySelector("[data-toast]"),
    };
    ui.footHost.textContent = location.hostname || "página local";
    bindShadowEvents();
    renderAll();
  }

  function toast(message) {
    if (!ui.toast) return;
    ui.toast.textContent = message;
    ui.toast.classList.add("vd-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove("vd-visible"), 2200);
  }

  function renderTabs() {
    shadow.querySelectorAll(".vd-tab").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.tab === state.tab);
    });
    ui.panelEdit.hidden = state.tab !== "edit";
    ui.panelNotes.hidden = state.tab !== "notes";
    ui.panelChanges.hidden = state.tab !== "changes";
    const noteCount = shadow.querySelector("[data-count-notes]");
    const changeCount = shadow.querySelector("[data-count-changes]");
    noteCount.textContent = state.notes.length || "";
    changeCount.textContent = state.changes.length || "";
    noteCount.hidden = !state.notes.length;
    changeCount.hidden = !state.changes.length;
  }

  function setFieldValue(selector, value) {
    const field = shadow.querySelector(selector);
    if (field && shadow.activeElement !== field) field.value = value;
  }

  function renderSelection() {
    if (!state.selected || !document.contains(state.selected)) {
      ui.empty.hidden = false;
      ui.form.hidden = true;
      ui.noteTarget.textContent = "Selecione um elemento";
      ui.addNote.disabled = true;
      return;
    }
    const element = state.selected;
    ui.empty.hidden = true;
    ui.form.hidden = false;
    ensureSnapshot(element);
    const selector = generateSelector(element);
    const computed = getComputedStyle(element);
    shadow.querySelector("[data-el-tag]").textContent = `<${element.tagName.toLowerCase()}>`;
    shadow.querySelector("[data-el-classes]").textContent = Array.from(element.classList).slice(0, 2).join(" ") || "sem classe";
    shadow.querySelector("[data-el-selector]").textContent = selector;
    shadow.querySelector("[data-el-source]").innerHTML = renderSource(cssSourceFor(element, "font-size"));
    ui.noteTarget.textContent = `<${element.tagName.toLowerCase()}> ${selector}`;
    ui.addNote.disabled = !ui.noteInput.value.trim();

    setFieldValue('[data-field="content"]', element.innerText);
    setFieldValue('[data-prop="font-size"]', Math.round(parseFloat(computed.fontSize) || 0));
    setFieldValue('[data-prop="font-weight"]', computed.fontWeight);
    setFieldValue('[data-prop="line-height"]', computed.lineHeight === "normal" ? "normal" : Math.round(parseFloat(computed.lineHeight)));
    setFieldValue('[data-prop="padding-top"]', Math.round(parseFloat(computed.paddingTop) || 0));
    setFieldValue('[data-prop="padding-right"]', Math.round(parseFloat(computed.paddingRight) || 0));
    setFieldValue('[data-prop="padding-bottom"]', Math.round(parseFloat(computed.paddingBottom) || 0));
    setFieldValue('[data-prop="padding-left"]', Math.round(parseFloat(computed.paddingLeft) || 0));
    setFieldValue('[data-prop="margin-top"]', Math.round(parseFloat(computed.marginTop) || 0));
    setFieldValue('[data-prop="margin-bottom"]', Math.round(parseFloat(computed.marginBottom) || 0));

    const color = normalizeColor(computed.color);
    const background = normalizeColor(computed.backgroundColor);
    shadow.querySelector('[data-color="color"]').value = rgbToHex(computed.color);
    shadow.querySelector('[data-color="background-color"]').value = rgbToHex(computed.backgroundColor);
    setFieldValue('[data-hex="color"]', color);
    setFieldValue('[data-hex="background-color"]', background);
    shadow.querySelectorAll("[data-align]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.align === computed.textAlign);
    });
    shadow.querySelectorAll("[data-prop]").forEach((input) => {
      if (input.type !== "color" && !input.matches("[data-hex]") && !input.matches("[data-field]")) {
        input.setAttribute("aria-label", input.dataset.prop);
      }
    });
  }

  function renderSource(source) {
    return `${escapeHtml(source.file)} · <b>${escapeHtml(String(source.selector))}</b> <span>${escapeHtml(String(source.line))}</span>`;
  }

  function renderNotes() {
    shadow.querySelector("[data-notes-total]").textContent = state.notes.length;
    if (!state.notes.length) {
      ui.notesList.innerHTML = `<div class="vd-empty vd-empty-sm"><span class="vd-empty-icon">${ICONS.message(14)}</span><strong>Nenhuma instrução ainda.</strong><p>Suas notas entram no relatório como contexto para o agente.</p></div>`;
      return;
    }
    ui.notesList.innerHTML = [...state.notes]
      .reverse()
      .map(
        (note, index) => `<article class="vd-note">
          <div class="vd-note-head"><code>${escapeHtml(note.selector)}</code><button type="button" class="vd-icon-btn" data-delete-note="${note.id}" title="Remover" aria-label="Remover nota">${ICONS.trash(9)}</button></div>
          <p>${escapeHtml(note.text)}</p>
          <small>nota #${state.notes.length - index} · ${note.time}</small>
        </article>`,
      )
      .join("");
  }

  function renderChangeRow(change, index) {
    return `<article class="vd-change">
      <div class="vd-change-head">
        <span class="vd-change-index">${pad(index + 1)}</span>
        <code>${escapeHtml(change.property)}</code>
        <small>${change.time}</small>
        <button type="button" class="vd-icon-btn" data-undo="${change.id}" title="Desfazer esta alteração" aria-label="Desfazer alteração">${ICONS.undo(10)}</button>
      </div>
      <div class="vd-diff"><s>${escapeHtml(trim(change.oldValue, 30))}</s><span class="vd-diff-arrow">${ICONS.arrowRight(8)}</span><b>${escapeHtml(trim(change.newValue, 30))}</b></div>
      <div class="vd-change-selector">${escapeHtml(change.selector)}</div>
    </article>`;
  }

  function renderChanges() {
    shadow.querySelector("[data-changes-total]").textContent = state.changes.length;
    ui.changesList.innerHTML = state.changes.length
      ? [...state.changes].reverse().map((change, index) => renderChangeRow(change, state.changes.length - 1 - index)).join("")
      : `<div class="vd-empty vd-empty-sm"><span class="vd-empty-icon">${ICONS.fileCode(14)}</span><strong>Nenhuma alteração ainda</strong><p>Edite um texto, cor ou espaçamento. Cada mudança vira um item no diff com before/after exatos.</p></div>`;
  }

  function renderAll() {
    if (!shadow) return;
    renderTabs();
    renderSelection();
    renderNotes();
    renderChanges();
    const noteTarget = state.selected ? `<${state.selected.tagName.toLowerCase()}> ${generateSelector(state.selected)}` : "Selecione um elemento";
    ui.noteTarget.textContent = noteTarget;
  }

  /* --------------------------------- changes -------------------------------- */

  function logChange(property, oldValue, newValue, source) {
    const element = state.selected;
    if (!element) return;
    const snapshot = ensureSnapshot(element);
    const selector = snapshot.selector;
    const last = state.changes[state.changes.length - 1];
    if (last && last.selector === selector && last.property === property) {
      last.newValue = newValue;
      last.time = clock();
    } else {
      state.changes.push({
        id: uid("vd"),
        selector,
        elementId: selector,
        tag: element.tagName.toLowerCase(),
        classes: Array.from(element.classList).slice(0, 3).join(" "),
        html: snapshot.html,
        property,
        oldValue,
        newValue,
        source: source || cssSourceFor(element, property),
        time: clock(),
      });
    }
    renderTabs();
    renderChanges();
  }

  function applyStyle(property, value, unit) {
    const element = state.selected;
    if (!element || value === "" || value === null) return;
    const raw = unit ? `${value}${unit}` : `${value}`;
    if (property === "line-height" && !/^[\d.]+(px|%)?$/.test(raw)) return;
    const computed = getComputedStyle(element);
    const before = STYLE_PROPS.includes(property) ? normalizeColor(computed.getPropertyValue(property)) : computed.getPropertyValue(property);
    element.style.setProperty(property, raw, "important");
    const after = property === "color" || property === "background-color" ? value.toUpperCase() : raw;
    logChange(property, before || "(herdado)", after);
    updateOutlines();
  }

  function setText(element, value) {
    const textNodes = Array.from(element.childNodes).filter((node) => node.nodeType === 3 && node.textContent.trim());
    if (!element.children.length) {
      element.textContent = value;
      return;
    }
    if (textNodes[0]) textNodes[0].textContent = value;
    else element.prepend(document.createTextNode(value));
  }

  function applyContent(value) {
    const element = state.selected;
    if (!element) return;
    const before = element.innerText;
    setText(element, value);
    logChange("innerText", before, value, { file: "conteúdo do DOM", selector: generateSelector(element), line: "text node" });
    renderSelection();
    updateOutlines();
  }

  function undoChange(id) {
    const change = state.changes.find((entry) => entry.id === id);
    if (!change) return;
    const element = state.elements.get(change.selector) || document.querySelector(change.selector);
    if (element) {
      if (change.property === "innerText") setText(element, change.oldValue);
      else element.style.setProperty(change.property, change.oldValue);
    }
    state.changes = state.changes.filter((entry) => entry.id !== id);
    renderSelection();
    renderChanges();
    renderTabs();
    updateOutlines();
    toast(`Undo · ${change.property}`);
  }

  function resetSession({ silent = false } = {}) {
    state.snapshots.forEach((snapshot, selector) => {
      const element = state.elements.get(selector) || document.querySelector(selector);
      if (!element) return;
      if (snapshot.inlineStyle === null) element.removeAttribute("style");
      else element.setAttribute("style", snapshot.inlineStyle);
      if (snapshot.text !== undefined) setText(element, snapshot.text);
    });
    state.changes = [];
    state.notes = [];
    state.snapshots.clear();
    state.elements.clear();
    state.sourceCache.clear();
    renderAll();
    updateOutlines();
    if (!silent) {
      if (state.selected) state.selected = null;
      renderSelection();
      toast("Página original restaurada");
    }
  }

  /* -------------------------------- markdown -------------------------------- */

  function buildMarkdown() {
    const groups = new Map();
    state.changes.forEach((change) => {
      if (!groups.has(change.selector)) groups.set(change.selector, []);
      groups.get(change.selector).push(change);
    });
    const viewport = `${window.innerWidth} × ${window.innerHeight}`;
    const lines = [
      "# Visual Edits Report",
      "",
      "> Gerado por **Visual Diff AI Reporter** · Chrome Manifest V3  ",
      "> Relatório técnico de before/after para consumo direto por agentes de código.",
      "",
      "## 1. Contexto da sessão",
      "",
      "| Campo | Valor |",
      "| --- | --- |",
      `| URL | \`${location.href}\` |`,
      `| Title | ${location.title || "—"} |`,
      `| Viewport | \`${viewport} px\` |`,
      `| Alterações | \`${state.changes.length}\` |`,
      `| Notas | \`${state.notes.length}\` |`,
      `| Capturado em | \`${new Date().toLocaleString("pt-BR")}\` |`,
      "",
      "## 2. Resumo das alterações",
      "",
      "| # | Elemento | Propriedade | Antes | Depois |",
      "| --- | --- | --- | --- | --- |",
      ...state.changes.map((change, index) => `| ${index + 1} | \`${change.tag}.${change.classes.split(" ").join(".")}\` | \`${change.property}\` | \`${String(change.oldValue).replace(/\|/g, "\\|")}\` | \`${String(change.newValue).replace(/\|/g, "\\|")}\` |`),
      "",
      "## 3. Alterações por elemento",
      "",
    ];

    if (!groups.size) lines.push("_Nenhuma alteração registrada nesta sessão._", "");

    let groupIndex = 0;
    groups.forEach((group, selector) => {
      groupIndex += 1;
      const first = group[0];
      const note = state.notes.find((entry) => entry.selector === selector);
      lines.push(
        `### 3.${groupIndex} \`${first.tag}${first.classes ? `.${first.classes.split(" ").join(".")}` : ""}\``,
        "",
        `**Elemento / Seletor**`,
        "",
        `\`${selector}\``,
        "",
        "**Estrutura HTML renderizada**",
        "",
        "```html",
        first.html || "<element></element>",
        "```",
        "",
        "**Origem do estilo**",
        "",
        first.source.kind === "inline"
          ? `Estilo inline em \`${first.source.file}\` → \`${first.source.selector}\``
          : `\`${first.source.file}${first.source.line ? `:${first.source.line}` : ""}\` → seletor \`${first.source.selector}\``,
        "",
        "**Alterações solicitadas (diff)**",
        "",
        "| # | Propriedade | Antes | Depois |",
        "| --- | --- | --- | --- |",
        ...group.map(
          (change, index) =>
            `| ${index + 1} | \`${change.property}\` | \`${String(change.oldValue).replace(/\|/g, "\\|")}\` | \`${String(change.newValue).replace(/\|/g, "\\|")}\` |`,
        ),
        "",
        "**Instrução adicional**",
        "",
        note ? `> ${note.text}` : "> —",
        "",
        "---",
        "",
      );
    });

    lines.push(
      "## 4. Instruções para o agente",
      "",
      "1. Localize cada seletor no código-fonte e altere **somente** as propriedades listadas.",
      "2. Preserve classes, estrutura do DOM e a media query de origem.",
      "3. Em alterações `innerText`, use o valor marcado como **Depois** como conteúdo final.",
      "",
      `_Visual Diff AI Reporter · ${state.changes.length} alteração(ões) · gerado localmente._`,
    );
    return lines.join("\n");
  }

  function fallbackDownload(markdown) {
    const url = "data:text/markdown;charset=utf-8," + encodeURIComponent(markdown);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "visual-edits-report.md";
    anchor.rel = "noopener";
    anchor.style.display = "none";
    exporting = true;
    (document.body || document.documentElement).appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => {
      exporting = false;
    }, 0);
  }

  function downloadReport() {
    const markdown = buildMarkdown();
    const done = () => toast("Relatório .md exportado");
    try {
      chrome.runtime
        .sendMessage({ type: "VD_DOWNLOAD", filename: "visual-edits-report.md", content: markdown })
        .then((response) => {
          if (response && response.ok) {
            done();
            return;
          }
          fallbackDownload(markdown);
          done();
        })
        .catch(() => {
          fallbackDownload(markdown);
          done();
        });
    } catch {
      fallbackDownload(markdown);
      done();
    }
  }

  /* ------------------------------- interactions ------------------------------ */

  function select(element) {
    if (!element) return;
    state.selected = element;
    ensureSnapshot(element);
    state.tab = "edit";
    renderAll();
    updateOutlines();
  }

  function bindShadowEvents() {
    shadow.addEventListener("pointerdown", (event) => event.stopPropagation());
    shadow.addEventListener("click", (event) => event.stopPropagation());

    shadow.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-tab]");
      if (tab) {
        state.tab = tab.dataset.tab;
        renderTabs();
        return;
      }
      const align = event.target.closest("[data-align]");
      if (align) {
        applyStyle("text-align", align.dataset.align);
        renderSelection();
        return;
      }
      const undo = event.target.closest("[data-undo]");
      if (undo) {
        undoChange(undo.dataset.undo);
        return;
      }
      const removeNote = event.target.closest("[data-delete-note]");
      if (removeNote) {
        state.notes = state.notes.filter((note) => note.id !== removeNote.dataset.deleteNote);
        renderNotes();
        renderTabs();
        return;
      }
      const action = event.target.closest("[data-act]")?.dataset.act;
      if (action === "close") setActive(false);
      if (action === "export") downloadReport();
      if (action === "reset") resetSession();
      if (action === "add-note") addNote();
      if (action === "copy-selector" && state.selected) {
        navigator.clipboard.writeText(generateSelector(state.selected)).then(() => toast("Seletor copiado"));
      }
    });

    shadow.addEventListener("input", (event) => {
      const target = event.target;
      if (target.matches("[data-field='content']")) {
        applyContent(target.value);
        return;
      }
      if (target.matches("[data-color]")) {
        applyStyle(target.dataset.color, target.value.toUpperCase());
        const hex = shadow.querySelector(`[data-hex="${target.dataset.color}"]`);
        if (hex) hex.value = target.value.toUpperCase();
        return;
      }
      if (target.matches("[data-prop]") && target.type !== "color") {
        const unit = target.dataset.unit || "";
        if (target.value === "") return;
        applyStyle(target.dataset.prop, target.value, unit);
        renderSelection();
        return;
      }
      if (target.matches("[data-note-input]")) {
        ui.addNote.disabled = !target.value.trim();
      }
    });

    shadow.addEventListener("change", (event) => {
      const target = event.target;
      if (target.matches("[data-hex]")) {
        const value = target.value.startsWith("#") ? target.value : `#${target.value}`;
        if (/^#[0-9a-f]{6}$/i.test(value)) {
          applyStyle(target.dataset.hex, value.toUpperCase());
          target.value = value.toUpperCase();
        } else if (state.selected) {
          target.value = normalizeColor(getComputedStyle(state.selected).getPropertyValue(target.dataset.hex));
        }
      }
    });
  }

  function addNote() {
    if (!state.selected || !ui.noteInput.value.trim()) return;
    const selector = generateSelector(state.selected);
    state.notes.push({
      id: uid("note"),
      selector,
      tag: state.selected.tagName.toLowerCase(),
      text: ui.noteInput.value.trim(),
      time: clock(),
    });
    ui.noteInput.value = "";
    ui.addNote.disabled = true;
    renderNotes();
    renderTabs();
    toast("Nota vinculada ao elemento");
  }

  function onPointerMove(event) {
    if (!state.active) return;
    const element = targetFromEvent(event);
    if (!element) {
      state.hovered = null;
      updateOutlines();
      return;
    }
    if (element === state.hovered) return;
    state.hovered = element;
    updateOutlines();
  }

  function onClick(event) {
    if (!state.active) return;
    if (exporting) return;
    if (isDownloadAnchor(event)) return;
    if (typeof event.composedPath === "function" && event.composedPath().includes(host)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const element = targetFromEvent(event);
    if (element) select(element);
  }

  function onClickCapture(event) {
    if (!state.active) return;
    if (exporting) return;
    if (isDownloadAnchor(event)) return;
    if (typeof event.composedPath === "function" && event.composedPath().includes(host)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  function isDownloadAnchor(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    return path.some((node) => node instanceof HTMLAnchorElement && node.hasAttribute("download"));
  }

  function onKeyDown(event) {
    if (!state.active) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setActive(false);
      chrome.runtime.sendMessage({ type: "VD_STATE", active: false }).catch(() => {});
    }
  }

  function onViewportChange() {
    if (!state.active) return;
    updateOutlines();
  }

  function setActive(active) {
    state.active = active;
    if (host) ui.shell.hidden = !active;
    if (!active) {
      state.hovered = null;
      document.documentElement.classList.remove("__vd-active");
    } else {
      document.documentElement.classList.add("__vd-active");
      renderAll();
    }
    updateOutlines();
    try {
      const request = chrome.runtime.sendMessage({ type: "VD_STATE", active });
      if (request && typeof request.catch === "function") request.catch(() => {});
    } catch {
      /* extension context invalidated */
    }
    return state.active;
  }

  function toggle() {
    return setActive(!state.active);
  }

  function bindPageEvents() {
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClickCapture, true);
    document.addEventListener("submit", onClickCapture, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "VD_TOGGLE") {
        const active = toggle();
        sendResponse({ active });
      }
      return false;
    });
  }

  createOverlayElements();
  buildPanel();
  bindPageEvents();
  setActive(false);

  const ping = () => {
    try {
      const request = chrome.runtime.sendMessage({ type: "VD_INFO", version: VERSION });
      if (request && typeof request.catch === "function") request.catch(() => {});
    } catch {
      /* extension context invalidated */
    }
  };

  window.__VISUAL_DIFF_AI_REPORTER__ = { version: VERSION, toggle, ping };
  ping();
})();
