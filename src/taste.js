import {
  TASTE_CAP_EFFECT,
  TASTE_CAP_EPSILON,
  TASTE_LINEAR_WEIGHT,
  TASTE_MAX_LEVEL,
  TASTE_ORDER,
  TASTE_QUADRATIC_WEIGHT,
  TASTE_STAT_META,
} from "./constants.js";

/**
 * 计算单个属性口味等级对应的原始增益比例（0 ~ 0.2）。
 */
export function computeTasteEffectRaw(level) {
  const clamped = Math.min(Math.max(Number(level) || 0, 0), TASTE_MAX_LEVEL);
  const ratio = clamped / TASTE_MAX_LEVEL;
  return (
    TASTE_CAP_EFFECT *
    (TASTE_QUADRATIC_WEIGHT * (1 - (1 - ratio) * (1 - ratio)) +
      TASTE_LINEAR_WEIGHT * ratio)
  );
}

export function computeTasteEffectPercent(level) {
  const raw = computeTasteEffectRaw(level);
  return Math.round(Math.round(raw * 1e6) / 1e3) / 10;
}

export function formatTastePercent(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const summaryMemo = new WeakMap();

/**
 * 计算某只宝可梦图标上需要展示的口味标签摘要。
 * 无口味数据的个体返回 null。
 */
export function getTasteSummary(pokemon) {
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
