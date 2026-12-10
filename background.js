/**
 * Visual Diff AI Reporter — MV3 service worker
 * Toggles the visual inspector on the active tab and keeps the action badge in sync.
 * The content script is injected on demand (activeTab + scripting), never on every page.
 */

const BADGE_COLOR = "#d7fb57";
const BADGE_TEXT_COLOR = "#0a0b09";

async function inject(tabId) {
  try {
    await chrome.scripting.insertCSS({ target: { tabId, allFrames: false }, files: ["editor.css"] });
  } catch (error) {
    // CSS may already be present, or the page may reject injection. The script still works.
    console.debug("[Visual Diff] insertCSS:", error.message);
  }

  await chrome.scripting.executeScript({ target: { tabId, allFrames: false }, files: ["content.js"] });
}

async function setBadge(tabId, active) {
  try {
    await chrome.action.setBadgeText({ tabId, text: active ? "ON" : "" });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ tabId, color: BADGE_TEXT_COLOR });
    }
    await chrome.action.setTitle({
      tabId,
      title: active ? "Visual Diff AI Reporter — inspetor ativo" : "Visual Diff AI Reporter — ativar inspetor",
    });
  } catch (error) {
    console.debug("[Visual Diff] badge:", error.message);
  }
}

async function toggleOnTab(tab) {
  if (!tab?.id) return;
  const url = tab.url || "";
  if (url.startsWith("chrome://") || url.startsWith("edge://") || url.startsWith("about:") || url.startsWith("chrome-extension://")) {
    console.warn("[Visual Diff] Página restrita pelo Chrome.");
    return;
  }

  try {
    await inject(tab.id);
    const response = await chrome.tabs.sendMessage(tab.id, { type: "VD_TOGGLE" });
    const active = Boolean(response?.active);
    await setBadge(tab.id, active);
  } catch (error) {
    console.warn("[Visual Diff] Não foi possível ativar nesta aba:", error.message);
    await setBadge(tab.id, false);
  }
}

chrome.action.onClicked.addListener((tab) => {
  void toggleOnTab(tab);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-inspector") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await toggleOnTab(tab);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "VD_STATE" && sender.tab?.id) {
    void setBadge(sender.tab.id, Boolean(message.active));
    return;
  }
  if (message?.type === "VD_INFO") {
    console.info("[Visual Diff] content script", message.version);
    return;
  }
  if (message?.type === "VD_DOWNLOAD") {
    if (!chrome.downloads) {
      sendResponse({ ok: false, error: "downloads API indisponível" });
      return true;
    }
    const filename = sanitizeFilename(message.filename) || "visual-edits-report.md";
    const url = "data:text/markdown;charset=utf-8," + encodeURIComponent(String(message.content ?? ""));
    chrome.downloads
      .download({ url, filename, saveAs: false, conflictAction: "uniquify" })
      .then((id) => sendResponse({ ok: typeof id === "number", id }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }
  return undefined;
});

function sanitizeFilename(name) {
  if (typeof name !== "string") return "";
  return name.replace(/[\\/:*?"<>|]+/g, "-").replace(/^\.+/, "").slice(0, 180);
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") void setBadge(tabId, false);
});
