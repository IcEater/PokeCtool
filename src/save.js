import { SAVE_KEY } from "./constants.js";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * 解包 fmt: 2 压缩存档格式，提取每个个体至少包含 uid 与 taste 的对象列表。
 * 对于非压缩存档直接原样返回。
 */
export function unpackSaveData(rawObj) {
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

export function readSaveState(force = false) {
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
export function buildMonsByUid(saveState) {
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
