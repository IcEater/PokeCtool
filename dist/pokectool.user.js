// ==UserScript==
// @name         Poke'Ctool
// @namespace    https://github.com/IcEater/PokeCtool
// @version      0.1.0
// @description  在 Poke'Catch 的宝可梦图标上直接显示当前口味数据（属性增/减），无需点开详情。
// @author       IcEater
// @license      MIT
// @homepageURL  https://github.com/IcEater/PokeCtool
// @supportURL   https://github.com/IcEater/PokeCtool/issues
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.pages.dev/*
// @match        https://ranni0225.github.io/some-random-bugs/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  "use strict";

  // --- constants.js ---
  const SAVE_KEY = "gachamon-save-v1";
  const PREF_ENABLED_KEY = "pokectool:taste-overlay-enabled";
  const STYLE_ID = "pct-taste-overlay-style";
  const TAG_CONTAINER_CLASS = "pct-taste-tags";
  const HOST_POSITION_CLASS = "pct-taste-host";
  const TAG_SIG_ATTR = "pctTasteSig";
  const TASTE_ORDER = ["atk", "def", "spa", "spd", "spe"];
  const TASTE_STAT_META = {
    atk: { zh: "攻击", short: "攻", flavorZh: "辣", hex: "#ff5a4e" },
    def: { zh: "防御", short: "防", flavorZh: "酸", hex: "#ffd23f" },
    spa: { zh: "特攻", short: "特攻", flavorZh: "涩", hex: "#4ea3ff" },
    spd: { zh: "特防", short: "特防", flavorZh: "苦", hex: "#4fd16b" },
    spe: { zh: "速度", short: "速", flavorZh: "甜", hex: "#ff8ad1" },
  };
  const TASTE_CAP_EFFECT = 0.2;
  const TASTE_CAP_EPSILON = 1e-4;
  const TASTE_MAX_LEVEL = 25;
  const TASTE_LINEAR_WEIGHT = 0.4;
  const TASTE_QUADRATIC_WEIGHT = 0.6;
  const CARD_ROOT_SELECTORS = [
    "#team-slots",
    "#pc-grid",
    "#evt-team",
    "#evt-pc",
    "#evt-lend",
    "#pen-grid",
  ];
  const CARD_SELECTOR = [
    "#team-slots .slot.filled[data-uid]",
    "#evt-team .slot.filled[data-uid]",
    "#pc-grid .pc-cell[data-uid]",
    "#evt-pc .pc-cell[data-uid]",
    "#evt-lend .pc-cell[data-uid]",
    "#pen-grid .pc-cell[data-uid]",
  ].join(", ");
  const HOST_IDS = ["screen-team", "screen-pension", "evt-pick"];

  // --- save.js ---
  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }
  
  /**
   * 解包 fmt: 2 压缩存档格式，提取每个个体至少包含 uid 与 taste 的对象列表。
   * 对于非压缩存档直接原样返回。
   */
  function unpackSaveData(rawObj) {
    if (!isPlainObject(rawObj)) return null;
    if (rawObj.fmt !== 2 || !isPlainObject(rawObj.mz)) return rawObj;
  
    const out = { ...rawObj };
    const rows = Array.isArray(rawObj.mz.m) ? rawObj.mz.m : [];
    out.mons = rows.map((row) => {
      if (!Array.isArray(row)) return row;
      const mon = {};
      if (row[0] != null) mon.uid = row[0];
      if (row[1] != null) mon.id = row[1];
      if (isPlainObject(row[7])) Object.assign(mon, row[7]);
      return mon;
    });
    return out;
  }
  
  /**
   * 只读读取 localStorage 中的游戏存档，并通过原始字符串做简单缓存避免重复 JSON.parse。
   */
  let lastRawSave = null;
  let lastParsedSave = null;
  function readSaveState(force = false) {
    let raw = null;
    try {
      raw = window.localStorage?.getItem?.(SAVE_KEY) || null;
    } catch {
      return null;
    }
    if (!raw) {
      lastRawSave = null;
      lastParsedSave = null;
      return null;
    }
    if (!force && raw === lastRawSave) {
      return lastParsedSave;
    }
    try {
      const parsed = JSON.parse(raw);
      lastRawSave = raw;
      lastParsedSave = unpackSaveData(parsed);
      return lastParsedSave;
    } catch {
      return null;
    }
  }
  
  /**
   * 将存档中所有可见来源的宝可梦（主列表、地下队伍、好友借用）按 uid 建索引。
   */
  function buildMonsByUid(saveState) {
    const map = new Map();
    if (!saveState || typeof saveState !== "object") return map;
  
    const addList = (list) => {
      if (!Array.isArray(list)) return;
      for (const mon of list) {
        if (mon && mon.uid != null && !map.has(String(mon.uid))) {
          map.set(String(mon.uid), mon);
        }
      }
    };
  
    addList(saveState.mons);
    addList(saveState.under?.mons);
  
    const copies = saveState.fl?.copies;
    if (isPlainObject(copies)) {
      for (const mon of Object.values(copies)) {
        if (mon && mon.uid != null && !map.has(String(mon.uid))) {
          map.set(String(mon.uid), mon);
        }
      }
    }
  
    return map;
  }

  // --- taste.js ---
  /**
   * 计算单个属性口味等级对应的原始增益比例（0 ~ 0.2）。
   */
  function computeTasteEffectRaw(level) {
    const clamped = Math.min(Math.max(Number(level) || 0, 0), TASTE_MAX_LEVEL);
    const ratio = clamped / TASTE_MAX_LEVEL;
    return (
      TASTE_CAP_EFFECT *
      (TASTE_QUADRATIC_WEIGHT * (1 - (1 - ratio) * (1 - ratio)) +
        TASTE_LINEAR_WEIGHT * ratio)
    );
  }
  function computeTasteEffectPercent(level) {
    const raw = computeTasteEffectRaw(level);
    return Math.round(Math.round(raw * 1e6) / 1e3) / 10;
  }
  function formatTastePercent(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }
  
  const summaryMemo = new WeakMap();
  
  /**
   * 计算某只宝可梦图标上需要展示的口味标签摘要。
   * 无口味数据的个体返回 null。
   */
  function getTasteSummary(pokemon) {
    if (!pokemon || typeof pokemon !== "object") return null;
    const taste = pokemon.taste;
    if (!taste || typeof taste !== "object" || !TASTE_STAT_META[taste.h]) {
      return null;
    }
  
    const up = taste.up && typeof taste.up === "object" ? taste.up : {};
    const memoKey = [
      taste.h,
      Number(up.atk) || 0,
      Number(up.def) || 0,
      Number(up.spa) || 0,
      Number(up.spd) || 0,
      Number(up.spe) || 0,
    ].join("|");
  
    const cached = summaryMemo.get(pokemon);
    if (cached && cached.key === memoKey) {
      return cached.summary;
    }
  
    const upKeys = TASTE_ORDER.filter((stat) => Number(up[stat]) > 0).sort(
      (a, b) => Number(up[b]) - Number(up[a])
    );
  
    const totalEffect = upKeys.reduce(
      (sum, stat) => sum + computeTasteEffectRaw(up[stat]),
      0
    );
    const totalPct = Math.round(Math.round(totalEffect * 1e6) / 1e3) / 10;
    const isPartial = totalEffect < TASTE_CAP_EFFECT - TASTE_CAP_EPSILON;
    const remainText = isPartial
      ? formatTastePercent(Math.max(0.1, Math.round((20 - totalPct) * 10) / 10))
      : "";
  
    const partialTitle = isPartial
      ? `宝可方块增益未喂满：当前 +${formatTastePercent(totalPct)}% / 20%，还差 ${remainText}%`
      : `宝可方块增益已满：+${formatTastePercent(totalPct)}%`;
  
    const items = [];
    if (upKeys.length > 0) {
      for (const stat of upKeys) {
        const pctText = formatTastePercent(computeTasteEffectPercent(up[stat]));
        const meta = TASTE_STAT_META[stat];
        items.push({
          stat,
          kind: "up",
          partial: isPartial,
          text: `${meta.zh}+${pctText}%`,
          title: `${meta.zh}（${meta.flavorZh}味）+${pctText}% · ${partialTitle}`,
        });
      }
    } else {
      items.push({
        stat: "",
        kind: "up",
        partial: true,
        text: "增益+0%",
        title: partialTitle,
      });
    }
  
    const downMeta = TASTE_STAT_META[taste.h];
    items.push({
      stat: taste.h,
      kind: "dn",
      partial: false,
      text: `${downMeta.zh}-20%`,
      title: `${downMeta.zh}（${downMeta.flavorZh}味）-20%`,
    });
  
    const summary = {
      items,
      sig: `${isPartial ? `P:${remainText}` : "F"}|${items
        .map((item) => `${item.kind}:${item.stat}:${item.text}`)
        .join("|")}`,
    };
  
    summaryMemo.set(pokemon, { key: memoKey, summary });
    return summary;
  }

  // --- styles.js ---
  const OVERLAY_CSS = `
  .${HOST_POSITION_CLASS} {
    position: relative;
  }
  
  .${TAG_CONTAINER_CLASS} {
    position: absolute;
    top: 2px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.5px;
    max-width: calc(100% - 4px);
    pointer-events: none;
    user-select: none;
  }
  
  .slot.filled > .${TAG_CONTAINER_CLASS} {
    position: absolute;
    top: 4px;
    z-index: 2;
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: center;
    gap: 2.5px;
    max-width: calc(100% - 12px);
  }
  
  .pct-taste-tag {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    font-size: 8.5px;
    font-weight: 800;
    line-height: 1;
    padding: 1.5px 3.5px;
    border-radius: 4px;
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, -apple-system, sans-serif;
    background: rgba(9, 13, 24, 0.92);
    pointer-events: none;
    user-select: none;
    white-space: nowrap;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.65);
  }
  
  .pc-cell .pct-taste-tag {
    font-size: 7.5px;
    padding: 1px 3px;
  }
  
  .pct-taste-tag.is-up {
    color: #4ade80;
    border: 1px solid rgba(74, 222, 128, 0.72);
  }
  
  .pct-taste-tag.is-up.is-partial {
    color: #fbbf24;
    border: 1px dashed rgba(251, 191, 36, 0.92);
    background: rgba(34, 24, 6, 0.92);
    pointer-events: auto;
    cursor: inherit;
  }
  
  .pct-taste-tag.is-dn {
    color: #f87171;
    border: 1px solid rgba(248, 113, 113, 0.72);
  }
  
  :root[data-theme="light"] .pct-taste-tag {
    background: rgba(17, 24, 39, 0.9);
  }
  
  :root[data-theme="light"] .pct-taste-tag.is-up.is-partial {
    color: #b45309;
    border: 1px dashed #d97706;
    background: rgba(255, 251, 235, 0.96);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.25);
  }
  
  @media (max-width: 640px) {
    .pct-taste-tag {
      font-size: 7.5px;
      padding: 1px 2.5px;
    }
  
    .pc-cell > .${TAG_CONTAINER_CLASS} {
      top: auto;
      bottom: 15px;
      flex-direction: row;
      flex-wrap: nowrap;
      gap: 1px;
      max-width: calc(100% - 2px);
    }
  
    .pc-cell .pct-taste-tag {
      font-size: 7px;
      padding: 0.5px 2px;
    }
  
    .evt-pick .mini .slot.filled > .${TAG_CONTAINER_CLASS} {
      top: auto;
      bottom: 14px;
      flex-wrap: nowrap;
      gap: 1px;
      max-width: calc(100% - 2px);
      overflow: hidden;
    }
  
    .evt-pick .mini .slot.filled .pct-taste-tag {
      font-size: 6.5px;
      padding: 0.5px 1.5px;
    }
  }
  `;
  function ensureOverlayStyles() {
    const existing = document.getElementById(STYLE_ID);
    if (existing) {
      if (existing.textContent !== OVERLAY_CSS) {
        existing.textContent = OVERLAY_CSS;
      }
      return;
    }
    const styleEl = document.createElement("style");
    styleEl.id = STYLE_ID;
    styleEl.textContent = OVERLAY_CSS;
    (document.head || document.documentElement)?.appendChild(styleEl);
  }

  // --- overlay.js ---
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
  function initTasteOverlay() {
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

  initTasteOverlay();
})();
