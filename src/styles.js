import {
  HOST_POSITION_CLASS,
  STYLE_ID,
  TAG_CONTAINER_CLASS,
} from "./constants.js";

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

export function ensureOverlayStyles() {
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
