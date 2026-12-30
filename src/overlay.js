import {
  CARD_ROOT_SELECTORS,
  CARD_SELECTOR,
  HOST_IDS,
  HOST_POSITION_CLASS,
  PREF_ENABLED_KEY,
  SAVE_KEY,
  TAG_CONTAINER_CLASS,
  TAG_SIG_ATTR,
} from "./constants.js";
import { buildMonsByUid, readSaveState } from "./save.js";
import { ensureOverlayStyles } from "./styles.js";
import { getTasteSummary } from "./taste.js";

function loadEnabledPref() {
  try {
    const val = window.localStorage?.getItem?.(PREF_ENABLED_KEY);
    return val === null ? true : val !== "0";
  } catch {
    return true;
  }
}

function saveEnabledPref(enabled) {
  try {
    window.localStorage?.setItem?.(PREF_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hasVisibleCardHost() {
  const team = document.getElementById("screen-team");
  const pension = document.getElementById("screen-pension");
  const evtPick = document.getElementById("evt-pick");
  if (team && pension) {
    return Boolean(
      team.classList.contains("active") ||
        pension.classList.contains("active") ||
        evtPick?.classList.contains("open")
    );
  }
  return Boolean(document.querySelector(CARD_SELECTOR));
}

function ensureCardPositioning(cardEl) {
  if (cardEl.classList.contains(HOST_POSITION_CLASS)) return;
  const computedPos = window.getComputedStyle?.(cardEl)?.position;
  if (!computedPos || computedPos === "static") {
    cardEl.classList.add(HOST_POSITION_CLASS);
  }
}

function clearCardTag(cardEl) {
  const tagBox = cardEl.querySelector(`:scope > .${TAG_CONTAINER_CLASS}`);
  if (tagBox) tagBox.remove();
  if (cardEl.dataset && TAG_SIG_ATTR in cardEl.dataset) {
    delete cardEl.dataset[TAG_SIG_ATTR];
  }
}

function removeAllTags() {
  const containers = document.querySelectorAll(`.${TAG_CONTAINER_CLASS}`);
  for (const el of containers) {
    const parent = el.parentElement;
    if (parent?.dataset && TAG_SIG_ATTR in parent.dataset) {
      delete parent.dataset[TAG_SIG_ATTR];
    }
    el.remove();
  }
}

function isOwnMutationRecord(record) {
  const target = record?.target;
  if (
    target?.nodeType === 1 &&
    (target.classList?.contains(TAG_CONTAINER_CLASS) ||
      target.closest?.(`.${TAG_CONTAINER_CLASS}`))
  ) {
    return true;
  }
  if (record?.type === "childList") {
    const nodes = [...(record.addedNodes || []), ...(record.removedNodes || [])];
    if (
      nodes.length > 0 &&
      nodes.every(
        (n) => n?.nodeType === 1 && n.classList?.contains(TAG_CONTAINER_CLASS)
      )
    ) {
      return true;
    }
  }
  return false;
}

export function initTasteOverlay() {
  let enabled = loadEnabledPref();
  let rafId = 0;
  let lastMonsMap = new Map();
  let lastSaveRef = null;
  const observedRoots = new WeakSet();
  let observer = null;

  function syncTags(forceReadSave = false) {
    rafId = 0;
    if (!enabled) {
      removeAllTags();
      return;
    }
    if (!hasVisibleCardHost()) return;

    const cards = document.querySelectorAll(CARD_SELECTOR);
    if (!cards.length) return;

    ensureOverlayStyles();
    const saveState = readSaveState(forceReadSave);
    if (saveState !== lastSaveRef) {
      lastSaveRef = saveState;
      lastMonsMap = buildMonsByUid(saveState);
    }

    for (const card of cards) {
      const uid = card.dataset?.uid;
      const mon = uid != null ? lastMonsMap.get(String(uid)) : null;
      const summary = mon ? getTasteSummary(mon) : null;
      const prevSig = card.dataset?.[TAG_SIG_ATTR] || "";

      if (!summary) {
        if (prevSig || card.querySelector(`:scope > .${TAG_CONTAINER_CLASS}`)) {
          clearCardTag(card);
        }
        continue;
      }

      let tagBox = card.querySelector(`:scope > .${TAG_CONTAINER_CLASS}`);
      if (prevSig === summary.sig && tagBox) continue;

      ensureCardPositioning(card);
      if (!tagBox) {
        tagBox = document.createElement("div");
        tagBox.className = TAG_CONTAINER_CLASS;
        card.appendChild(tagBox);
      }

      tagBox.innerHTML = summary.items
        .map((item) => {
          const cls = `pct-taste-tag is-${item.kind}${
            item.partial ? " is-partial" : ""
          }`;
          const title = item.title ? ` title="${escapeHtml(item.title)}"` : "";
          return `<span class="${cls}"${title}>${escapeHtml(item.text)}</span>`;
        })
        .join("");

      if (card.dataset) {
        card.dataset[TAG_SIG_ATTR] = summary.sig;
      }
    }
  }

  function scheduleSync(forceReadSave = false) {
    if (forceReadSave) {
      lastSaveRef = null;
    }
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => syncTags(forceReadSave));
  }

  function observeRoots() {
    if (!observer) return;
    if (document.body && !observedRoots.has(document.body)) {
      observedRoots.add(document.body);
      observer.observe(document.body, { childList: true });
    }
    for (const selector of CARD_ROOT_SELECTORS) {
      const el = document.querySelector(selector);
      if (el && !observedRoots.has(el)) {
        observedRoots.add(el);
        observer.observe(el, { childList: true, subtree: true });
      }
    }
    for (const id of HOST_IDS) {
      const el = document.getElementById(id);
      if (el && !observedRoots.has(el)) {
        observedRoots.add(el);
        observer.observe(el, { attributes: true, attributeFilter: ["class"] });
      }
    }
  }

  if (typeof MutationObserver === "function") {
    observer = new MutationObserver((records) => {
      if (records.length > 0 && records.every(isOwnMutationRecord)) return;
      if (records.some((r) => r.target === document.body)) {
        observeRoots();
      }
      scheduleSync(false);
    });
    observeRoots();
  }

  // 监听同标签页存档写入（喂食宝可方块后立即刷新）
  try {
    const origSetItem = Storage.prototype.setItem;
    if (typeof origSetItem === "function" && !origSetItem.__pctWrapped) {
      const wrappedSetItem = function (key, value) {
        const result = origSetItem.call(this, key, value);
        if (String(key) === SAVE_KEY && this === window.localStorage) {
          scheduleSync(true);
        }
        return result;
      };
      wrappedSetItem.__pctWrapped = true;
      Storage.prototype.setItem = wrappedSetItem;
    }
  } catch {
    // ignore if Storage.prototype is non-writable
  }

  // 监听跨标签页存档变更
  window.addEventListener("storage", (event) => {
    if (event.key === SAVE_KEY) {
      scheduleSync(true);
    }
  });

  // 暴露简易控制台接口，方便调试或开关
  window.__POKECTOOL__ = {
    refresh: () => scheduleSync(true),
    isEnabled: () => enabled,
    setEnabled: (next) => {
      enabled = Boolean(next);
      saveEnabledPref(enabled);
      scheduleSync(true);
    },
  };

  scheduleSync(true);
}
