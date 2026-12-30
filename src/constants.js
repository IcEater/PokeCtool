export const SAVE_KEY = "gachamon-save-v1";
export const PREF_ENABLED_KEY = "pokectool:taste-overlay-enabled";

export const STYLE_ID = "pct-taste-overlay-style";
export const TAG_CONTAINER_CLASS = "pct-taste-tags";
export const HOST_POSITION_CLASS = "pct-taste-host";
export const TAG_SIG_ATTR = "pctTasteSig";

export const TASTE_ORDER = ["atk", "def", "spa", "spd", "spe"];

export const TASTE_STAT_META = {
  atk: { zh: "攻击", short: "攻", flavorZh: "辣", hex: "#ff5a4e" },
  def: { zh: "防御", short: "防", flavorZh: "酸", hex: "#ffd23f" },
  spa: { zh: "特攻", short: "特攻", flavorZh: "涩", hex: "#4ea3ff" },
  spd: { zh: "特防", short: "特防", flavorZh: "苦", hex: "#4fd16b" },
  spe: { zh: "速度", short: "速", flavorZh: "甜", hex: "#ff8ad1" },
};

export const TASTE_CAP_EFFECT = 0.2;
export const TASTE_CAP_EPSILON = 1e-4;
export const TASTE_MAX_LEVEL = 25;
export const TASTE_LINEAR_WEIGHT = 0.4;
export const TASTE_QUADRATIC_WEIGHT = 0.6;

export const CARD_ROOT_SELECTORS = [
  "#team-slots",
  "#pc-grid",
  "#evt-team",
  "#evt-pc",
  "#evt-lend",
  "#pen-grid",
];

export const CARD_SELECTOR = [
  "#team-slots .slot.filled[data-uid]",
  "#evt-team .slot.filled[data-uid]",
  "#pc-grid .pc-cell[data-uid]",
  "#evt-pc .pc-cell[data-uid]",
  "#evt-lend .pc-cell[data-uid]",
  "#pen-grid .pc-cell[data-uid]",
].join(", ");

export const HOST_IDS = ["screen-team", "screen-pension", "evt-pick"];
