/**
 * @leaf-archive/dsh-plant-knowledge — browser/client UI half.
 *
 * Brings the Plant-ID (识植助手) visual identity and interactive structured
 * identification card interface directly into DeepSeek Harness (DSH):
 *  1. Session-scoped botanical palette (light & dark schemes), active only on
 *     识植助手 sessions or when viewing the 识植卡片 tab.
 *  2. Dedicated `conversation.view` tab ("识植卡片") next to 对话 / 轨迹 / 上下文,
 *     rendering candidates, probability bars, 2-column evidence/distinguish grid,
 *     collapsible plant sources, observation breakdown, and next-shot tips.
 *  3. Slim `conversation.input.dock` summary bar in 识植助手 chat view for
 *     instant one-click card inspection.
 *  4. Per-message `conversation.chat.assistant-actions` ("识植卡片") button +
 *     modal card viewer directly inside the chat stream.
 */
window.__ModuleLoader__.load({
  id: "@leaf-archive/dsh-plant-knowledge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    let ReactDOM = null;
    try {
      ReactDOM = require("react-dom");
    } catch {
      ReactDOM = null;
    }
    const h = React.createElement;

    const STYLE_ID = "leaf-archive-plant-id-css";
    const BODY_ATTR = "data-dsh-plant-id";
    const PAPER_ATTR = "data-dsh-plant-paper";
    const PAPER_KEY = "dsh.plant-id.paper.v1";
    const TOKEN_SOURCE = "leaf-archive-plant-id";
    const VIEW_ID = "plant-id-cards";

    const PENCIL_TOKENS = {
      "--dsw-alias-bg-base": { light: "#eef5ef", dark: "#0f211b" },
      "--dsw-alias-bg-layer-1": { light: "#f9fcf9", dark: "#162d25" },
      "--dsw-alias-bg-layer-2": { light: "#e5efe7", dark: "#1d382e" },
      "--dsw-alias-bg-layer-3": { light: "#fbfdfb", dark: "#224236" },
      "--dsw-alias-bg-overlay": { light: "#ffffff", dark: "#173027" },
      "--dsw-alias-border-l1": { light: "rgba(23, 76, 55, 0.14)", dark: "rgba(182, 224, 196, 0.14)" },
      "--dsw-alias-border-l2": { light: "rgba(23, 76, 55, 0.24)", dark: "rgba(182, 224, 196, 0.24)" },
      "--dsw-alias-brand-primary": { light: "#174c37", dark: "#97d9a7" },
      "--dsw-alias-label-primary": { light: "#18382d", dark: "#eaf4ee" },
      "--dsw-alias-label-secondary": { light: "#52695d", dark: "#a9c5b6" },
      "--dsw-alias-state-success-primary": { light: "#1f6c4c", dark: "#8dd9a4" },
      "--dsw-specific-bubble": { light: "#e4f0d8", dark: "rgba(42, 95, 69, 0.48)" },
      "--dsw-specific-sidebar-fill": { light: "#ebf2ec", dark: "#0c1b16" },
    };

    const WATERCOLOR_TOKENS = {
      "--dsw-alias-bg-base": { light: "#faf6ea", dark: "#1e1b14" },
      "--dsw-alias-bg-layer-1": { light: "#fdfaf2", dark: "#27231a" },
      "--dsw-alias-bg-layer-2": { light: "#f2ebd7", dark: "#312c21" },
      "--dsw-alias-bg-layer-3": { light: "#fffdf7", dark: "#383226" },
      "--dsw-alias-bg-overlay": { light: "#fffcf4", dark: "#2a251c" },
      "--dsw-alias-border-l1": { light: "rgba(104, 93, 62, 0.15)", dark: "rgba(220, 204, 165, 0.16)" },
      "--dsw-alias-border-l2": { light: "rgba(104, 93, 62, 0.26)", dark: "rgba(220, 204, 165, 0.26)" },
      "--dsw-alias-brand-primary": { light: "#444e32", dark: "#d2d9a8" },
      "--dsw-alias-label-primary": { light: "#3a3629", dark: "#f4efe2" },
      "--dsw-alias-label-secondary": { light: "#6b6350", dark: "#c4baa2" },
      "--dsw-alias-state-success-primary": { light: "#55683d", dark: "#b9cf8e" },
      "--dsw-specific-bubble": { light: "#efe9d4", dark: "rgba(88, 92, 58, 0.44)" },
      "--dsw-specific-sidebar-fill": { light: "#f4eee0", dark: "#181610" },
    };

    const CSS = `
body[${BODY_ATTR}] {
  --pid-ink: #18382d;
  --pid-green: #174c37;
  --pid-green-soft: #e7f0d7;
  --pid-mint: #deedb6;
  --pid-muted: #5b6e63;
  --pid-line: #d6e2da;
  --pid-paper: #f4f7f5;
  --pid-card: #ffffff;
  --pid-accent-bg: #f0f5e8;
  --pid-warn: #a6482e;
}
body[${BODY_ATTR}="dark"] {
  --pid-ink: #eaf4ee;
  --pid-green: #97d9a7;
  --pid-green-soft: rgba(151, 217, 167, 0.16);
  --pid-mint: #244b3c;
  --pid-muted: #a6c1b3;
  --pid-line: rgba(182, 224, 196, 0.18);
  --pid-paper: #0f211b;
  --pid-card: #162d25;
  --pid-accent-bg: rgba(39, 86, 63, 0.42);
  --pid-warn: #f09e86;
}
body[${BODY_ATTR}][${PAPER_ATTR}="watercolor"] {
  --pid-ink: #3a3629;
  --pid-green: #444e32;
  --pid-green-soft: #eee6cf;
  --pid-mint: #e7dfc4;
  --pid-muted: #6f6752;
  --pid-line: rgba(124, 112, 78, 0.22);
  --pid-paper: #faf6ea;
  --pid-card: rgba(255, 252, 244, 0.92);
  --pid-accent-bg: #f3ecda;
  --pid-warn: #b56552;
}
body[${BODY_ATTR}="dark"][${PAPER_ATTR}="watercolor"] {
  --pid-ink: #f4efe2;
  --pid-green: #d2d9a8;
  --pid-green-soft: rgba(210, 217, 168, 0.16);
  --pid-mint: #3a3526;
  --pid-muted: #c4baa2;
  --pid-line: rgba(220, 204, 165, 0.2);
  --pid-paper: #1e1b14;
  --pid-card: rgba(42, 37, 28, 0.92);
  --pid-accent-bg: rgba(74, 72, 48, 0.46);
  --pid-warn: #e6a28f;
}
.pid-paper-toggle {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.65);
  border: 1px solid var(--pid-line, #d6e2da);
  gap: 2px;
}
body[${BODY_ATTR}="dark"] .pid-paper-toggle {
  background: rgba(255, 255, 255, 0.06);
}
.pid-paper-toggle button {
  border: none;
  background: transparent;
  color: var(--pid-muted, #5b6e63);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  line-height: 1.4;
}
.pid-paper-toggle button[aria-pressed="true"] {
  background: var(--pid-green, #174c37);
  color: #ffffff;
}
body[${BODY_ATTR}="dark"] .pid-paper-toggle button[aria-pressed="true"] {
  color: #16261d;
}

/* Gentle typography spacing in chat view when Plant-ID theme is active */
body[${BODY_ATTR}] [class*="markdown"] h3,
body[${BODY_ATTR}] [class*="markdown"] h4 {
  color: var(--pid-green);
  margin-top: 1em;
  margin-bottom: 0.45em;
}
body[${BODY_ATTR}] [class*="markdown"] li {
  margin-bottom: 0.35em;
  line-height: 1.72;
}

/* Header pill & buttons */
.pid-header-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, #c9d8ce);
  background: var(--dsw-alias-bg-layer-2, #ecf3ee);
  color: var(--dsw-alias-brand-primary, #174c37);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  line-height: 1.4;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s, transform 0.12s;
}
.pid-header-pill:hover {
  border-color: var(--dsw-alias-brand-primary, #174c37);
  transform: translateY(-0.5px);
}
.pid-theme-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2, #c9d8ce);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #52695d);
  cursor: pointer;
  font-size: 12px;
  padding: 0;
}
.pid-theme-btn[aria-pressed="true"] {
  background: #174c37;
  color: #deedb6;
  border-color: #174c37;
}

/* Input dock quick banner */
.pid-dock {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 12px;
  margin-bottom: 6px;
  border-radius: 999px;
  border: 1px solid var(--pid-line, rgba(23, 76, 55, 0.22));
  background: rgba(255, 255, 255, 0.72);
  -webkit-backdrop-filter: blur(12px) saturate(125%);
  backdrop-filter: blur(12px) saturate(125%);
  color: var(--dsw-alias-label-primary, #18382d);
  font-size: 12.5px;
  box-shadow: 0 4px 16px rgba(23, 76, 55, 0.06);
}
body[data-dsh-plant-id="dark"] .pid-dock {
  background: rgba(24, 48, 38, 0.72);
  border-color: var(--pid-line, rgba(151, 217, 167, 0.24));
}
body[${BODY_ATTR}][${PAPER_ATTR}="watercolor"] .pid-dock {
  background: rgba(253, 249, 238, 0.82);
}
.pid-dock-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 220px;
}
.pid-dock-badge {
  flex-shrink: 0;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--pid-green, #174c37);
  color: #f4f8ef;
  font-size: 11px;
  font-weight: 600;
}
body[data-dsh-plant-id="dark"] .pid-dock-badge {
  color: #16261d;
}
.pid-dock-summary {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pid-dock-btn {
  flex-shrink: 0;
  border: 1px solid var(--pid-green, #174c37);
  background: var(--pid-green, #174c37);
  color: #ffffff;
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
body[data-dsh-plant-id="dark"] .pid-dock-btn {
  color: #16261d;
}
.pid-dock-btn:hover { opacity: 0.9; }

/* Assistant message action button */
.pid-msg-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid rgba(23, 76, 55, 0.24);
  background: rgba(23, 76, 55, 0.07);
  color: #174c37;
  border-radius: 7px;
  padding: 2px 8px;
  height: 26px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
body[data-dsh-plant-id="dark"] .pid-msg-btn {
  border-color: rgba(151, 217, 167, 0.28);
  background: rgba(151, 217, 167, 0.12);
  color: #97d9a7;
}
.pid-msg-btn:hover { background: rgba(23, 76, 55, 0.14); }

/* Full Plant-ID Card View (mirrors apps/plant-id/public/style.css) */
.pid-view-wrap {
  height: 100%;
  overflow: auto;
  padding: 20px clamp(14px, 3vw, 28px) 36px;
  background: var(--pid-paper, #f4f7f5);
  color: var(--pid-ink, #18382d);
  font-family: system-ui, -apple-system, "Microsoft YaHei UI", "PingFang SC", sans-serif;
  box-sizing: border-box;
}
.pid-container {
  max-width: 780px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pid-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 14px 18px;
  background: var(--pid-card, #ffffff);
  border: 1px solid var(--pid-line, #d6e2da);
  border-radius: 16px;
}
.pid-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.pid-brand-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--pid-ink, #18382d);
}
.pid-brand-sub {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: var(--pid-muted, #5b6e63);
}
.pid-actions-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pid-btn {
  border: 1px solid var(--pid-line, #d6e2da);
  background: rgba(255, 255, 255, 0.72);
  color: var(--pid-ink, #18382d);
  border-radius: 999px;
  padding: 5px 13px;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
body[data-dsh-plant-id="dark"] .pid-btn {
  background: rgba(255, 255, 255, 0.08);
}
.pid-btn:hover:not(:disabled) {
  border-color: var(--pid-green, #174c37);
}
.pid-btn:disabled { opacity: 0.45; cursor: default; }
.pid-btn-primary {
  background: var(--pid-green, #174c37);
  border-color: var(--pid-green, #174c37);
  color: #ffffff;
}
body[data-dsh-plant-id="dark"] .pid-btn-primary {
  color: #16261d;
}
.pid-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
}

.pid-result-card {
  background: var(--pid-card, #ffffff);
  border: 1px solid var(--pid-line, #d6e2da);
  border-radius: 18px;
  padding: 22px 24px;
  box-shadow: 0 10px 30px rgba(23, 76, 55, 0.05);
  min-width: 0;
  overflow-wrap: anywhere;
  box-sizing: border-box;
}
.pid-result-card * {
  box-sizing: border-box;
}
.pid-summary-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--pid-line, #d6e2da);
  min-width: 0;
}
.pid-eyebrow {
  margin: 0 0 6px;
  font-size: 12.5px;
  font-weight: 650;
  color: var(--pid-green, #174c37);
}
.pid-summary-title {
  margin: 0;
  font-size: 18px;
  line-height: 1.55;
  color: var(--pid-ink, #18382d);
  overflow-wrap: anywhere;
}
.pid-rank-pill {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 100%;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--pid-green-soft, #e7f0d7);
  color: var(--pid-green, #174c37);
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
  box-sizing: border-box;
}
.pid-rank-reason {
  margin: 10px 0 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--pid-muted, #5b6e63);
  overflow-wrap: anywhere;
}
.pid-notice-box {
  margin-top: 10px;
  padding: 9px 13px;
  border-radius: 10px;
  background: rgba(166, 72, 46, 0.08);
  border: 1px solid rgba(166, 72, 46, 0.22);
  color: var(--pid-warn, #a6482e);
  font-size: 12.5px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.pid-name-review {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--pid-paper, #f4f7f5);
  border: 1px solid var(--pid-line, #d6e2da);
  font-size: 13.5px;
  line-height: 1.65;
}

.pid-candidate {
  padding: 18px 0;
  border-bottom: 1px solid var(--pid-line, #d6e2da);
}
.pid-candidate:last-of-type {
  border-bottom: none;
}
.pid-cand-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}
.pid-cand-name {
  margin: 0 0 3px;
  font-size: 18px;
  font-weight: 700;
  color: var(--pid-ink, #18382d);
}
.pid-cand-sci {
  font-size: 13px;
  color: var(--pid-muted, #5b6e63);
}
.pid-cand-sci em {
  font-style: italic;
}
.pid-prob {
  font-size: 26px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--pid-green, #174c37);
  flex-shrink: 0;
}
.pid-progress-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--pid-line, #d6e2da);
  overflow: hidden;
  margin-top: 12px;
}
.pid-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #174c37, #488e66);
  transition: width 0.35s ease;
}
.pid-desc {
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 1.72;
  color: var(--pid-ink, #18382d);
}
.pid-evidence {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 12px;
}
@media (max-width: 640px) {
  .pid-evidence { grid-template-columns: 1fr; }
}
.pid-ev-box {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--pid-paper, #f4f7f5);
  border: 1px solid var(--pid-line, #d6e2da);
  font-size: 13.5px;
  line-height: 1.68;
}
.pid-ev-box h4 {
  margin: 0 0 5px;
  font-size: 13px;
  font-weight: 650;
  color: var(--pid-green, #174c37);
}
.pid-ev-box p { margin: 0; }

.pid-sources {
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--pid-muted, #5b6e63);
}
.pid-sources summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--pid-ink, #18382d);
}
.pid-sources a {
  color: var(--pid-green, #174c37);
  text-decoration: underline;
  overflow-wrap: anywhere;
}

.pid-other-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 0;
  border-top: 1px solid var(--pid-line, #d6e2da);
  font-size: 14px;
  color: var(--pid-muted, #5b6e63);
}
.pid-obs-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}
@media (max-width: 700px) {
  .pid-obs-grid { grid-template-columns: 1fr; }
}
.pid-obs-box {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--pid-paper, #f4f7f5);
  border: 1px solid var(--pid-line, #d6e2da);
  font-size: 13px;
  line-height: 1.65;
}
.pid-obs-box h4 {
  margin: 0 0 4px;
  font-size: 12.5px;
  color: var(--pid-green, #174c37);
}
.pid-obs-box p { margin: 0; }

.pid-followup {
  margin-top: 16px;
  padding: 14px 18px;
  border-radius: 12px;
  background: var(--pid-accent-bg, #f0f5e8);
  border: 1px solid rgba(23, 76, 55, 0.16);
  font-size: 13.5px;
  line-height: 1.72;
}
.pid-followup h3 {
  margin: 0 0 8px;
  font-size: 15px;
  color: var(--pid-green, #174c37);
}
.pid-followup ul {
  margin: 0;
  padding-left: 18px;
}
.pid-footnote {
  margin: 14px 0 0;
  font-size: 12px;
  line-height: 1.65;
  color: var(--pid-muted, #5b6e63);
}
.pid-quick-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}
.pid-quick-chip {
  border: 1px solid var(--pid-line, #d6e2da);
  background: var(--pid-card, #ffffff);
  color: var(--pid-ink, #18382d);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12.5px;
  cursor: pointer;
}
.pid-quick-chip:hover {
  border-color: var(--pid-green, #174c37);
  background: var(--pid-green-soft, #e7f0d7);
}

/* Modal drawer for per-message inspection (frosted glass matches web v1.0.57) */
.pid-modal-scrim {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(18, 40, 31, 0.28);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}
.pid-modal-panel {
  width: min(820px, 96vw);
  max-height: 90vh;
  overflow-y: auto;
  overflow-x: hidden;
  box-sizing: border-box;
  border-radius: 22px;
  background: rgba(250, 253, 249, 0.84);
  -webkit-backdrop-filter: blur(18px) saturate(135%);
  backdrop-filter: blur(18px) saturate(135%);
  color: var(--pid-ink, #18382d);
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow: 0 24px 64px rgba(18, 42, 31, 0.22);
  padding: 18px;
}
body[data-dsh-plant-id="dark"] .pid-modal-panel {
  background: rgba(22, 42, 34, 0.86);
  border-color: rgba(182, 224, 196, 0.2);
}
body[${BODY_ATTR}][${PAPER_ATTR}="watercolor"] .pid-modal-panel {
  background: rgba(253, 249, 238, 0.86);
  border-color: rgba(255, 252, 244, 0.76);
}
`;

    function ensureStyle() {
      if (typeof document === "undefined") return;
      let tag = document.getElementById(STYLE_ID);
      if (!tag) {
        tag = document.createElement("style");
        tag.id = STYLE_ID;
        tag.dataset.plugin = "@leaf-archive/dsh-plant-knowledge";
        document.head.appendChild(tag);
      }
      tag.textContent = CSS;
    }

    function PlantLogo({ size = 28 }) {
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 64 64",
          "aria-hidden": true,
          style: { flexShrink: 0, borderRadius: "8px" },
        },
        h("rect", { width: 64, height: 64, rx: 17, fill: "#174c37" }),
        h("path", {
          d: "M17 43C13 20 35 16 47 17c1 19-7 34-26 28M20 46l22-24m-14 16-1-11m7 5 9-1",
          fill: "none",
          stroke: "#deedb6",
          strokeWidth: 2.8,
          strokeLinecap: "round",
          strokeLinejoin: "round",
        })
      );
    }

    function LeafMini({ size = 14 }) {
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
        },
        h("path", { d: "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" }),
        h("path", { d: "M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" })
      );
    }

    function linkifyText(text) {
      const str = String(text || "");
      const parts = str.split(/(https?:\/\/[^\s)）\]>」]+)/g);
      return parts.map((part, idx) => {
        if (/^https?:\/\//i.test(part)) {
          return h(
            "a",
            {
              key: idx,
              href: part,
              target: "_blank",
              rel: "noopener noreferrer",
            },
            part
          );
        }
        return part;
      });
    }

    function stripMd(s) {
      return String(s || "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*\n]+)\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\*{1,2}/g, "")
        .trim();
    }

    /**
     * Parses both clean Markdown and squished / bold-wrapped Plant-ID replies.
     */
    function parsePlantIdResponse(rawText) {
      const text = String(rawText || "").replace(/\r\n/g, "\n").trim();
      if (!text) return { isPlantId: false };

      const hasMarkers =
        /观察结果\s*[·•]\s*请继续核对|候选植物|本轮观察与待确认特征|下一步[，,]\s*拍清这些特征/.test(text) ||
        (/植物描述\s*[：:]/.test(text) && /为什么可能\s*[：:]/.test(text) && /\d{1,3}\s*%/.test(text));
      if (!hasMarkers) return { isPlantId: false };

      // Extract sections
      const sectionRegex = /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*{0,2})(观察结果\s*[·•]\s*请继续核对|名称核对|候选植物|本轮观察与待确认特征|下一步[，,]\s*拍清这些特征)[^\n]*\n?/g;
      const matches = [...text.matchAll(sectionRegex)];
      const sections = {};
      if (matches.length > 0) {
        if (matches[0].index > 0) {
          sections._preamble = text.slice(0, matches[0].index).trim();
        }
        for (let i = 0; i < matches.length; i++) {
          const key = matches[i][1].replace(/\s+/g, "");
          const start = matches[i].index + matches[i][0].length;
          const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
          sections[key] = text.slice(start, end).trim();
        }
      }

      const obsHeader = sections["观察结果·请继续核对"] || sections._preamble || text;
      const obsLines = obsHeader.split("\n").map((l) => l.trim()).filter(Boolean);

      // Extract blockquote notice (e.g. "> 说明：... 未经插件资料库核对 ...")
      const noticeLines = obsLines.filter((l) => /^>/.test(l)).map((l) => stripMd(l.replace(/^>\s*/, "")));
      const obsBodyLines = obsLines.filter((l) => !/^>/.test(l));
      const obsBody = obsBodyLines.join("\n");

      const explicitConclusion = obsBody.match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*{0,2})一句话结论(?:\*{0,2})\s*[：:]\s*([^\n]+)/);
      const rankMatch = obsBody.match(/当前判定层级(?:\*{0,2})\s*[：:]\s*([^\n]+)/);
      const nameReviewMatch = (sections["名称核对"] || obsBody).match(/(?:^|\n)\s*(?:[-*•]\s*)?(?:\*{0,2})名称核对(?:（[^）]*）)?(?:\*{0,2})\s*[：:]\s*([^\n]+)/);

      let rankBadge = "";
      let rankReason = "";
      if (rankMatch) {
        const cleanRank = stripMd(rankMatch[1]);
        const reasonSplit = cleanRank.match(/^(.*?)(?:[。；;]\s*依据(?:是|为)?\s*[：:]?\s*|\s*[·•—–-]\s+)(.+)$/);
        if (reasonSplit) {
          rankBadge = reasonSplit[1].trim();
          rankReason = reasonSplit[2].trim();
        } else {
          const shortSplit = cleanRank.match(/^([^，,。；;]{1,18})[，,。；;]\s*(.+)$/);
          if (shortSplit && cleanRank.length > 22) {
            rankBadge = shortSplit[1].trim();
            rankReason = shortSplit[2].trim();
          } else {
            rankBadge = cleanRank;
          }
        }
      }

      let conclusion = explicitConclusion ? stripMd(explicitConclusion[1]) : "";
      let summaryNote = "";
      if (!conclusion && obsBodyLines.length > 0) {
        let firstPara = stripMd(obsBodyLines[0]);
        // Remove inline "当前判定层级：..." clause from firstPara so it doesn't duplicate the pill/reason
        firstPara = firstPara.replace(/[；;。]?\s*当前判定层级[：:][\s\S]*$/, "").trim();
        if (firstPara) {
          conclusion = firstPara;
        }
        if (obsBodyLines.length > 1) {
          summaryNote = obsBodyLines.slice(1).map(stripMd).filter(Boolean).join("\n");
        }
      } else if (explicitConclusion && !rankReason && obsBodyLines.length > 1) {
        const extra = obsBodyLines
          .filter((l) => !/一句话结论|当前判定层级|名称核对/.test(l))
          .map(stripMd)
          .filter(Boolean);
        if (extra.length) summaryNote = extra.join("\n");
      }

      // Candidates block: either dedicated section or scan full text
      let candBlock = sections["候选植物"] || text;
      if (!sections["候选植物"]) {
        candBlock = candBlock.split(/(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*{0,2})(?:本轮观察与待确认特征|下一步[，,]\s*拍清这些特征)/)[0];
      }

      // Match numbered candidates: "#### 1. Name — 22%" OR "**1. Name — 32%**" OR "3. Name — 22% ..."
      const candRegex = /(?:^|\n)\s*(?:#{1,5}\s*)?(?:\*{0,2})(\d+)[.、]\s*([^\n]+?)\s*[—–-]{1,2}\s*(\d{1,3})\s*%(?:\*{0,2})([^\n]*)([\s\S]*?)(?=(?:\n\s*(?:#{1,5}\s*)?(?:\*{0,2})\d+[.、]\s*[^\n]+?[—–-]{1,2}\s*\d{1,3}\s*%|\n\s*(?:[-*•]\s*)?(?:\*{0,2})其他可能[^\n]*\d{1,3}\s*%|\n\s*(?:#{1,4}\s*)?(?:\*{0,2})(?:本轮观察|下一步)|$))/g;
      const candidates = [];
      for (const m of candBlock.matchAll(candRegex)) {
        const headerRaw = stripMd(m[2]);
        const prob = Math.max(0, Math.min(100, Number(m[3])));
        const bodyRaw = [stripMd(m[4]), m[5] || ""].join("\n").trim();

        // Split Chinese / Latin / Rank from headerRaw
        let displayName = headerRaw;
        let scientificName = "";
        let rankLabel = "";
        const parenMatch = headerRaw.match(/^(.+?)[（(]([^）)]+)[）)](.*)$/);
        if (parenMatch) {
          const tail = parenMatch[3].trim();
          const beforeParen = parenMatch[1].trim();
          const inside = parenMatch[2].trim();
          if (tail) {
            // e.g. "其他蓟类（大翅蓟属 Onopordum、蓝刺头属 Echinops 等）＋ 证据不足"
            displayName = headerRaw;
          } else {
            displayName = beforeParen;
            const parts = inside.split(/\s*[·•]\s*/);
            const latinOutside = displayName.match(/^(.+?)\s+([A-Z][a-zA-Z-]+(?:\s+(?:×\s*)?[a-z-]+)?)$/);
            if (latinOutside) {
              displayName = latinOutside[1].trim();
              scientificName = latinOutside[2].trim();
              rankLabel = parts.join(" · ");
            } else {
              scientificName = parts[0] || "";
              rankLabel = parts.slice(1).join(" · ");
            }
          }
        } else {
          const latinMatch = headerRaw.match(/^([\u4e00-\u9fff·\s]+?)\s+([A-Z][a-zA-Z-]+(?:\s+[a-z-]+)?)$/);
          if (latinMatch) {
            displayName = latinMatch[1].trim();
            scientificName = latinMatch[2].trim();
          }
        }

        // Split fields inside bodyRaw (handles BOTH multi-line AND squished single-paragraph!)
        const fieldRegex = /(?:^|\n|\s*)(?:[-*•]\s*)?(?:\*{0,2})(植物描述|为什么可能|怎么区分|查阅植物资料)(?:\*{0,2})\s*[：:]\s*/g;
        const fieldHits = [...bodyRaw.matchAll(fieldRegex)];
        const fields = { description: "", evidence: "", distinguish: "", sources: "" };
        for (let fi = 0; fi < fieldHits.length; fi++) {
          const fname = fieldHits[fi][1];
          const fStart = fieldHits[fi].index + fieldHits[fi][0].length;
          const fEnd = fi + 1 < fieldHits.length ? fieldHits[fi + 1].index : bodyRaw.length;
          const val = stripMd(bodyRaw.slice(fStart, fEnd));
          if (fname === "植物描述") fields.description = val;
          else if (fname === "为什么可能") fields.evidence = val;
          else if (fname === "怎么区分") fields.distinguish = val;
          else if (fname === "查阅植物资料") fields.sources = val;
        }
        if (fieldHits.length === 0 && bodyRaw) {
          fields.description = stripMd(bodyRaw);
        }

        candidates.push({
          index: Number(m[1]),
          displayName,
          scientificName,
          rankLabel,
          probability: prob,
          ...fields,
        });
      }

      // Extract standalone "其他可能 / 证据不足" bullet row (only if not already a numbered candidate)
      let otherProb = null;
      let otherLabel = "其他可能 / 证据不足";
      const hasNumberedOther = candidates.some((c) => /其他.*(?:可能|证据不足)/.test(c.displayName));
      if (!hasNumberedOther) {
        const otherMatch = candBlock.match(/(?:^|\n)\s*(?:[-*•]\s*)(?:\*{0,2})([^\n]*?(?:其他可能|证据不足)[^\n]*?)\s*[—–\-：:]\s*(\d{1,3})\s*%([^\n]*)/);
        if (otherMatch) {
          otherLabel = stripMd(otherMatch[1]);
          otherProb = Number(otherMatch[2]);
        }
      }

      if (!conclusion && candidates.length > 0) {
        conclusion = `当前最倾向：${candidates[0].displayName}${candidates[0].scientificName ? `（${candidates[0].scientificName}）` : ""}（${candidates[0].probability}%）`;
      }

      // Observation & pending features
      const obsSection = sections["本轮观察与待确认特征"] || "";
      const obsVisible = obsSection.match(/照片中可见(?:\*{0,2})[：:]\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?(?:\*{0,2})(?:用户描述|待确认)|$)/);
      const obsDesc = obsSection.match(/用户描述(?:\*{0,2})[：:]\s*([\s\S]*?)(?=\n\s*(?:[-*•]\s*)?(?:\*{0,2})待确认|$)/);
      const obsPending = obsSection.match(/待确认(?:\*{0,2})[：:]\s*([\s\S]*?)$/);

      // Next shot suggestions
      let nextSection = sections["下一步，拍清这些特征"] || sections["下一步,拍清这些特征"] || "";
      let footnote = "";
      const footMatch = text.match(/(?:^|\n)\s*(?:\*{0,2})(?:提示[：:]\s*)?(百分比是基于现有证据的主观估计[^\n]*)/);
      if (footMatch) {
        footnote = stripMd(footMatch[1]);
        nextSection = nextSection.replace(footMatch[0], "").trim();
      }
      // Split trailing summary sentence from nextSection if present
      let nextNote = "";
      const nextLines = nextSection
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !/^\*{0,2}百分比是基于现有证据/.test(line));
      const nextItems = [];
      for (const line of nextLines) {
        if (/^(?:[-*•]|\d+[.、])\s+/.test(line)) {
          nextItems.push(stripMd(line.replace(/^(?:[-*•]|\d+[.、])\s+/, "")));
        } else {
          nextNote = nextNote ? `${nextNote} ${stripMd(line)}` : stripMd(line);
        }
      }

      return {
        isPlantId: candidates.length > 0 || Boolean(conclusion || nextItems.length),
        conclusion,
        summaryNote,
        notice: noticeLines.join(" "),
        rankBadge,
        rankReason,
        nameReview: nameReviewMatch ? stripMd(nameReviewMatch[1]) : "",
        candidates,
        otherLabel,
        otherProb,
        observations: {
          visible: obsVisible ? stripMd(obsVisible[1]) : "",
          user: obsDesc ? stripMd(obsDesc[1]) : "",
          pending: obsPending ? stripMd(obsPending[1]) : "",
        },
        nextItems,
        nextNote,
        footnote,
        rawText: text,
      };
    }

    function PlantIdResultCard({ parsed, onQuickPrompt }) {
      const [showRaw, setShowRaw] = React.useState(false);

      if (!parsed || !parsed.isPlantId) return null;

      return h(
        "div",
        { className: "pid-result-card" },
        // Top Summary Header
        h(
          "div",
          { className: "pid-summary-head" },
          h(
            "div",
            { style: { flex: "1 1 320px", minWidth: 0 } },
            h("p", { className: "pid-eyebrow" }, "观察结果 · 请继续核对"),
            h("h2", { className: "pid-summary-title" }, parsed.conclusion || "植物识别结果")
          ),
          parsed.rankBadge &&
            h("span", { className: "pid-rank-pill" }, "判定层级：", parsed.rankBadge)
        ),
        parsed.rankReason && h("p", { className: "pid-rank-reason" }, parsed.rankReason),
        parsed.summaryNote && h("p", { className: "pid-rank-reason" }, parsed.summaryNote),
        parsed.notice && h("div", { className: "pid-notice-box" }, parsed.notice),
        parsed.nameReview &&
          h(
            "div",
            { className: "pid-name-review" },
            h("strong", null, "名称核对："),
            parsed.nameReview
          ),

        // Candidate cards
        parsed.candidates.map((c, idx) =>
          h(
            "article",
            { className: "pid-candidate", key: `${c.index}-${idx}` },
            h(
              "div",
              { className: "pid-cand-head" },
              h(
                "div",
                { style: { minWidth: 0 } },
                h("h3", { className: "pid-cand-name" }, `${c.index}. ${c.displayName}`),
                (c.scientificName || c.rankLabel) &&
                  h(
                    "div",
                    { className: "pid-cand-sci" },
                    c.scientificName ? h("em", null, c.scientificName) : null,
                    c.scientificName && c.rankLabel ? " · " : "",
                    c.rankLabel || ""
                  )
              ),
              h("div", { className: "pid-prob" }, `${c.probability}%`)
            ),
            h(
              "div",
              { className: "pid-progress-track", role: "progressbar", "aria-valuenow": c.probability, "aria-valuemin": 0, "aria-valuemax": 100 },
              h("div", { className: "pid-progress-fill", style: { width: `${c.probability}%` } })
            ),
            c.description && h("p", { className: "pid-desc" }, c.description),
            (c.evidence || c.distinguish) &&
              h(
                "div",
                { className: "pid-evidence" },
                h(
                  "div",
                  { className: "pid-ev-box" },
                  h("h4", null, "为什么可能"),
                  h("p", null, c.evidence || "待补充观察依据")
                ),
                h(
                  "div",
                  { className: "pid-ev-box" },
                  h("h4", null, "怎么区分"),
                  h("p", null, c.distinguish || "待核对关键特征")
                )
              ),
            c.sources &&
              h(
                "details",
                { className: "pid-sources", open: /https?:\/\//i.test(c.sources) },
                h("summary", null, "查阅植物资料与公开出处"),
                h("p", { style: { margin: "6px 0 0" } }, linkifyText(c.sources))
              )
          )
        ),

        // Other / insufficient evidence row
        parsed.otherProb !== null &&
          h(
            "div",
            { className: "pid-other-row" },
            h("span", null, parsed.otherLabel),
            h("strong", null, `${parsed.otherProb}%`)
          ),

        // Observations & pending features
        (parsed.observations.visible || parsed.observations.user || parsed.observations.pending) &&
          h(
            "div",
            { className: "pid-obs-grid" },
            h(
              "div",
              { className: "pid-obs-box" },
              h("h4", null, "照片中可见"),
              h("p", null, parsed.observations.visible || "未提供本轮照片")
            ),
            h(
              "div",
              { className: "pid-obs-box" },
              h("h4", null, "用户描述"),
              h("p", null, parsed.observations.user || "无")
            ),
            h(
              "div",
              { className: "pid-obs-box" },
              h("h4", null, "待确认特征"),
              h("p", null, parsed.observations.pending || "暂无")
            )
          ),

        // Next-shot follow-up box
        (parsed.nextItems.length > 0 || parsed.nextNote) &&
          h(
            "div",
            { className: "pid-followup" },
            h("h3", null, "下一步，拍清这些特征"),
            parsed.nextItems.length > 0 &&
              h(
                "ul",
                null,
                parsed.nextItems.map((item, i) => h("li", { key: i }, item))
              ),
            parsed.nextNote && h("p", { style: { margin: "8px 0 0", fontSize: "13px" } }, parsed.nextNote)
          ),

        // Quick action chips (when inside tab view with composer access)
        typeof onQuickPrompt === "function" &&
          h(
            "div",
            { className: "pid-quick-row" },
            h(
              "button",
              {
                type: "button",
                className: "pid-quick-chip",
                onClick: () =>
                  onQuickPrompt("我补充以下特征或新近照，请重新排序候选概率并说明改变判断的依据："),
              },
              "➕ 补充特征 / 补拍复核"
            ),
            parsed.candidates[0] &&
              h(
                "button",
                {
                  type: "button",
                  className: "pid-quick-chip",
                  onClick: () =>
                    onQuickPrompt(
                      `请用识植助手「植物养护助手」模式介绍 ${parsed.candidates[0].displayName}（${parsed.candidates[0].scientificName || ""}）的形态鉴别与养护要点。`
                    ),
                },
                `🌱 询问 ${parsed.candidates[0].displayName} 养护`
              ),
            h(
              "button",
              {
                type: "button",
                className: "pid-quick-chip",
                onClick: () => setShowRaw((v) => !v),
              },
              showRaw ? "隐藏原始文本" : "查看原始文本"
            )
          ),

        showRaw &&
          h(
            "pre",
            {
              style: {
                marginTop: "12px",
                padding: "12px",
                borderRadius: "10px",
                background: "var(--pid-paper, #f4f7f5)",
                border: "1px solid var(--pid-line, #d6e2da)",
                whiteSpace: "pre-wrap",
                fontSize: "12px",
                lineHeight: 1.6,
              },
            },
            parsed.rawText
          ),

        parsed.footnote && h("p", { className: "pid-footnote" }, parsed.footnote)
      );
    }

    function extractAssistantTurns(chatSnapshot) {
      const nodes = chatSnapshot?.legacy?.nodes || [];
      const turns = [];
      for (const node of nodes) {
        if (node?.kind !== "assistant") continue;
        const text = (node.blocks || [])
          .filter((b) => b.kind === "text")
          .map((b) => b.text)
          .join("");
        if (!text.trim()) continue;
        const parsed = parsePlantIdResponse(text);
        if (parsed.isPlantId) {
          turns.push({
            id: node.messageId || String(node.seq || turns.length),
            seq: node.seq,
            parsed,
          });
        }
      }
      return turns;
    }

    function getService(ctx, name) {
      if (ctx && ctx[name] !== undefined) return ctx[name];
      if (ctx && typeof ctx.get === "function") {
        try {
          return ctx.get(name);
        } catch {
          return undefined;
        }
      }
      return undefined;
    }

    function getSessionFeed(ctx, sessionId) {
      try {
        const sessions = getService(ctx, "sessions");
        const uiConversation = getService(ctx, "uiConversation");
        if (!sessions || !uiConversation || !sessionId) return null;
        const binding = sessions.binding(sessionId);
        if (!binding) return null;
        return uiConversation.binding(binding).target("chat");
      } catch {
        return null;
      }
    }

    function isPlantIdSessionSummary(summary) {
      if (!summary) return false;
      if (summary.agentPreset === "plant-id") return true;
      const title = String(summary.title || "");
      return /识植|植物识别|植物问答|植物鉴定/.test(title);
    }

    function apply(ctx) {
      ctx.effect(() => {
        ensureStyle();
        const theme = getService(ctx, "theme");
        const slots = getService(ctx, "slots");
        const sessions = getService(ctx, "sessions");
        const uiConversation = getService(ctx, "uiConversation");

        // Per-session theme overrides + dual paper style (pencil / watercolor)
        const manualOverride = new Map();
        const themeListeners = new Set();
        let activeReleaseTokens = null;
        let currentSkinState = false;
        let paperStyle = "pencil";
        try {
          if (typeof localStorage !== "undefined" && localStorage.getItem(PAPER_KEY) === "watercolor") {
            paperStyle = "watercolor";
          }
        } catch {}

        function tokensForPaper(style) {
          return style === "watercolor" ? WATERCOLOR_TOKENS : PENCIL_TOKENS;
        }

        function setPaperStyle(nextStyle) {
          paperStyle = nextStyle === "watercolor" ? "watercolor" : "pencil";
          try {
            if (typeof localStorage !== "undefined") localStorage.setItem(PAPER_KEY, paperStyle);
          } catch {}
          if (currentSkinState) {
            if (typeof activeReleaseTokens === "function") {
              try { activeReleaseTokens(); } catch {}
              activeReleaseTokens = null;
            }
            if (theme && typeof theme.overrideTokens === "function") {
              try {
                activeReleaseTokens = theme.overrideTokens(TOKEN_SOURCE, tokensForPaper(paperStyle));
              } catch {
                activeReleaseTokens = null;
              }
            }
            if (typeof document !== "undefined") {
              document.body.setAttribute(PAPER_ATTR, paperStyle);
            }
          }
          notifyThemeListeners();
        }

        function schemeOf() {
          try {
            const snap = theme?.getTheme?.();
            return snap?.active?.colorScheme === "dark" ? "dark" : "light";
          } catch {
            return "light";
          }
        }

        function setSkin(enabled) {
          if (typeof document === "undefined") return;
          if (enabled) {
            if (!activeReleaseTokens && theme && typeof theme.overrideTokens === "function") {
              try {
                activeReleaseTokens = theme.overrideTokens(TOKEN_SOURCE, tokensForPaper(paperStyle));
              } catch {
                activeReleaseTokens = null;
              }
            }
            document.body.setAttribute(BODY_ATTR, schemeOf());
            document.body.setAttribute(PAPER_ATTR, paperStyle);
            currentSkinState = true;
          } else {
            if (typeof activeReleaseTokens === "function") {
              try {
                activeReleaseTokens();
              } catch {}
              activeReleaseTokens = null;
            }
            document.body.removeAttribute(BODY_ATTR);
            document.body.removeAttribute(PAPER_ATTR);
            currentSkinState = false;
          }
        }

        function notifyThemeListeners() {
          for (const fn of themeListeners) fn();
        }

        function shouldEnableForSession(sessionId, hasPlantTurns = false) {
          if (!sessionId) return false;
          if (manualOverride.has(sessionId)) return manualOverride.get(sessionId);
          try {
            const summary = sessions?.list?.getSnapshot?.()?.byId?.[sessionId];
            if (isPlantIdSessionSummary(summary)) return true;
          } catch {}
          if (hasPlantTurns) return true;
          if (typeof document !== "undefined") {
            const headerText = document.body.innerText || "";
            if (/识植助手\s*人设/.test(headerText.slice(0, 800))) return true;
          }
          return false;
        }

        const offThemeChange =
          typeof ctx.on === "function"
            ? ctx.on("theme/change", () => {
                if (currentSkinState && typeof document !== "undefined") {
                  document.body.setAttribute(BODY_ATTR, schemeOf());
                }
              })
            : null;

        function activateTab(sessionId, tabId) {
          try {
            if (!sessions || !uiConversation || !sessionId) return;
            const binding = sessions.binding(sessionId);
            if (binding) {
              uiConversation.binding(binding).activate(tabId);
            }
          } catch {}
        }

        function useSessionTurns(sessionId) {
          const [turns, setTurns] = React.useState([]);
          React.useEffect(() => {
            if (!sessionId || !sessions) {
              setTurns([]);
              return;
            }
            let releaseRetain = null;
            try {
              releaseRetain = sessions.retain(sessionId, { source: "plantIdUi" });
            } catch {}
            const feed = getSessionFeed(ctx, sessionId);
            if (!feed) {
              return () => {
                if (typeof releaseRetain === "function") releaseRetain();
              };
            }
            const update = () => {
              try {
                setTurns(extractAssistantTurns(feed.getSnapshot()));
              } catch {}
            };
            update();
            const unsub = typeof feed.subscribe === "function" ? feed.subscribe(update) : null;
            return () => {
              if (typeof unsub === "function") unsub();
              if (typeof releaseRetain === "function") releaseRetain();
            };
          }, [sessionId]);
          return turns;
        }

        function resolveSessionId(propId) {
          if (propId) return String(propId);
          try {
            return sessions?.list?.getSnapshot?.()?.current || "";
          } catch {
            return "";
          }
        }

        // 1. Header Pill + Theme Toggle
        function PlantHeaderAction(props) {
          const sessionId = resolveSessionId(props?.sessionId);
          const turns = useSessionTurns(sessionId);
          const [, bump] = React.useState(0);
          React.useEffect(() => {
            const fn = () => bump((n) => n + 1);
            themeListeners.add(fn);
            return () => themeListeners.delete(fn);
          }, []);

          const active = shouldEnableForSession(sessionId, turns.length > 0);
          React.useEffect(() => {
            setSkin(active);
          }, [active, sessionId]);

          if (!active && turns.length === 0) return null;

          const top = turns[turns.length - 1]?.parsed?.candidates?.[0];
          const label = top
            ? `识植卡片 · ${top.displayName} ${top.probability}%`
            : "识植卡片";

          return h(
            "div",
            { style: { display: "inline-flex", alignItems: "center", gap: "6px" } },
            h(
              "button",
              {
                type: "button",
                className: "pid-header-pill",
                title: "切换到「识植卡片」结构化识别视图",
                onClick: () => activateTab(sessionId, VIEW_ID),
              },
              h(LeafMini, { size: 13 }),
              h("span", null, label)
            ),
            h(
              "button",
              {
                type: "button",
                className: "pid-theme-btn",
                "aria-pressed": active,
                title: active ? "关闭识植助手植物学配色" : "开启识植助手植物学配色",
                onClick: () => {
                  manualOverride.set(sessionId, !active);
                  setSkin(!active);
                  notifyThemeListeners();
                },
              },
              "🌿"
            )
          );
        }

        // 2. Composer Dock Summary Bar (visible right inside 对话 tab!)
        function PlantComposerDock(props) {
          const sessionId = resolveSessionId(props?.sessionId);
          const turns = useSessionTurns(sessionId);
          const [, bump] = React.useState(0);
          React.useEffect(() => {
            const fn = () => bump((n) => n + 1);
            themeListeners.add(fn);
            return () => themeListeners.delete(fn);
          }, []);

          const active = shouldEnableForSession(sessionId, turns.length > 0);
          React.useEffect(() => {
            setSkin(active);
          }, [active, sessionId]);

          if (turns.length === 0) return null;
          const latest = turns[turns.length - 1].parsed;
          const top = latest.candidates[0];

          return h(
            "div",
            { className: "pid-dock" },
            h(
              "div",
              { className: "pid-dock-left" },
              h("span", { className: "pid-dock-badge" }, latest.rankBadge ? `判定：${latest.rankBadge}` : "识植卡片"),
              h(
                "span",
                { className: "pid-dock-summary" },
                top
                  ? `${top.displayName}${top.scientificName ? `（${top.scientificName}）` : ""} · ${top.probability}% — ${latest.conclusion || ""}`
                  : latest.conclusion || "已解析本轮植物识别结构化结果"
              )
            ),
            h(
              "button",
              {
                type: "button",
                className: "pid-dock-btn",
                onClick: () => activateTab(sessionId, VIEW_ID),
              },
              "查看识别卡片"
            )
          );
        }

        // 3. Dedicated `conversation.view` Tab ("识植卡片")
        function PlantCardsView(props) {
          const sessionId = resolveSessionId(props?.sessionId);
          const { openView, completeViewRequest, viewRequest, inputActions } = props || {};
          const turns = useSessionTurns(sessionId);
          const [selectedIdx, setSelectedIdx] = React.useState(-1);
          const [, bumpPaper] = React.useState(0);
          React.useEffect(() => {
            const fn = () => bumpPaper((n) => n + 1);
            themeListeners.add(fn);
            return () => themeListeners.delete(fn);
          }, []);

          React.useEffect(() => {
            setSkin(true);
            return () => {
              setSkin(shouldEnableForSession(sessionId, turns.length > 0));
            };
          }, [sessionId]);

          React.useEffect(() => {
            if (viewRequest?.view === VIEW_ID && typeof completeViewRequest === "function") {
              completeViewRequest();
            }
          }, [viewRequest, completeViewRequest]);

          const safeIdx =
            turns.length === 0
              ? -1
              : selectedIdx >= 0 && selectedIdx < turns.length
              ? selectedIdx
              : turns.length - 1;
          const activeTurn = safeIdx >= 0 ? turns[safeIdx] : null;

          function handleQuickPrompt(promptText) {
            try {
              if (inputActions && typeof inputActions.setDraft === "function") {
                inputActions.setDraft(promptText);
              }
              if (typeof openView === "function") {
                openView("chat", "plant-id:quick-prompt");
              } else {
                activateTab(sessionId, "chat");
              }
            } catch {}
          }

          return h(
            "div",
            { className: "pid-view-wrap" },
            h(
              "div",
              { className: "pid-container" },
              h(
                "header",
                { className: "pid-topbar" },
                h(
                  "div",
                  { className: "pid-brand" },
                  h(PlantLogo, { size: 34 }),
                  h(
                    "div",
                    null,
                    h("h1", { className: "pid-brand-title" }, "识植助手 · 结构化识别卡片"),
                    h("p", { className: "pid-brand-sub" }, "WFO 全球名录 × MCP v1.4 公开资料核对（彩铅／水彩双风格）")
                  )
                ),
                h(
                  "div",
                  { className: "pid-actions-row" },
                  h(
                    "div",
                    { className: "pid-paper-toggle", role: "group", "aria-label": "界面风格切换" },
                    h(
                      "button",
                      {
                        type: "button",
                        "aria-pressed": paperStyle === "pencil",
                        onClick: () => setPaperStyle("pencil"),
                      },
                      "彩铅"
                    ),
                    h(
                      "button",
                      {
                        type: "button",
                        "aria-pressed": paperStyle === "watercolor",
                        onClick: () => setPaperStyle("watercolor"),
                      },
                      "水彩"
                    )
                  ),
                  turns.length > 1 &&
                    h(
                      "div",
                      { style: { display: "inline-flex", alignItems: "center", gap: "6px" } },
                      h(
                        "button",
                        {
                          type: "button",
                          className: "pid-btn",
                          disabled: safeIdx <= 0,
                          onClick: () => setSelectedIdx(safeIdx - 1),
                        },
                        "上一轮"
                      ),
                      h(
                        "span",
                        { style: { fontSize: "12.5px", color: "var(--pid-muted)" } },
                        `第 ${safeIdx + 1} / ${turns.length} 轮`
                      ),
                      h(
                        "button",
                        {
                          type: "button",
                          className: "pid-btn",
                          disabled: safeIdx >= turns.length - 1,
                          onClick: () => setSelectedIdx(safeIdx + 1),
                        },
                        "下一轮"
                      )
                    ),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "pid-btn pid-btn-primary",
                      onClick: () => {
                        if (typeof openView === "function") openView("chat", "plant-id:back");
                        else activateTab(sessionId, "chat");
                      },
                    },
                    "返回对话"
                  )
                )
              ),
              activeTurn
                ? h(PlantIdResultCard, {
                    parsed: activeTurn.parsed,
                    onQuickPrompt: handleQuickPrompt,
                  })
                : h(
                    "div",
                    { className: "pid-result-card" },
                    h("p", { className: "pid-eyebrow" }, "等待植物识别结果"),
                    h("h2", { className: "pid-summary-title" }, "当前会话还没有结构化植物识别卡片"),
                    h(
                      "p",
                      { className: "pid-rank-reason" },
                      "在「对话」标签页上传植物照片并发送提问后，本标签页会自动同步渲染候选物种卡片、概率进度条、双栏区分依据与下一步补拍建议。"
                    ),
                    h(
                      "div",
                      { className: "pid-quick-row" },
                      h(
                        "button",
                        {
                          type: "button",
                          className: "pid-quick-chip",
                          onClick: () =>
                            handleQuickPrompt("请用识植助手识别我上传的植物照片，按卡片结构给出候选概率、区分依据与补拍建议。"),
                        },
                        "📷 去对话页发起识别"
                      ),
                      h(
                        "button",
                        {
                          type: "button",
                          className: "pid-quick-chip",
                          onClick: () =>
                            handleQuickPrompt("请用识植助手核对 Drosera ordensis 的接受名、形态特征与公开资料出处。"),
                        },
                        "🔎 示例：核对银匙茅膏菜资料"
                      )
                    )
                  )
            )
          );
        }

        // 4. Per-message Assistant Action Button + Modal Drawer
        function MessageCardAction({ messageId, useChat }) {
          const [open, setOpen] = React.useState(false);
          let message = null;
          try {
            message =
              typeof useChat === "function"
                ? useChat((snapshot) =>
                    snapshot?.legacy?.nodes?.find(
                      (node) => node.kind === "assistant" && node.messageId === messageId
                    )
                  )
                : null;
          } catch {
            message = null;
          }

          const text = React.useMemo(() => {
            if (!message || message.kind !== "assistant") return "";
            return (message.blocks || [])
              .filter((b) => b.kind === "text")
              .map((b) => b.text)
              .join("");
          }, [message]);

          const parsed = React.useMemo(() => parsePlantIdResponse(text), [text]);

          React.useEffect(() => {
            if (!open) return;
            const onKey = (e) => {
              if (e.key === "Escape") setOpen(false);
            };
            window.addEventListener("keydown", onKey);
            return () => window.removeEventListener("keydown", onKey);
          }, [open]);

          if (!parsed.isPlantId) return null;

          const modal =
            open && ReactDOM && typeof ReactDOM.createPortal === "function"
              ? ReactDOM.createPortal(
                  h(
                    "div",
                    {
                      className: "pid-modal-scrim",
                      role: "dialog",
                      "aria-modal": "true",
                      "aria-label": "识植助手识别卡片",
                      onClick: (e) => {
                        if (e.target === e.currentTarget) setOpen(false);
                      },
                    },
                    h(
                      "div",
                      { className: "pid-modal-panel" },
                      h(
                        "div",
                        {
                          style: {
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "12px",
                          },
                        },
                        h(
                          "div",
                          { style: { display: "flex", alignItems: "center", gap: "8px" } },
                          h(PlantLogo, { size: 24 }),
                          h("strong", { style: { fontSize: "15px" } }, "识植助手 · 识别结果卡片")
                        ),
                        h(
                          "button",
                          {
                            type: "button",
                            className: "pid-btn",
                            onClick: () => setOpen(false),
                          },
                          "关闭 (Esc)"
                        )
                      ),
                      h(PlantIdResultCard, { parsed })
                    )
                  ),
                  document.body
                )
              : null;

          return h(
            React.Fragment,
            null,
            h(
              "button",
              {
                type: "button",
                className: "pid-msg-btn",
                title: "用识植助手结构化卡片查看本条识别结果",
                onClick: () => setOpen(true),
              },
              h(LeafMini, { size: 13 }),
              h("span", null, "识植卡片")
            ),
            modal
          );
        }

        const offs = [];
        if (slots) {
          offs.push(
            slots.inject("conversation.session.header.actions", () =>
              slots.register(
                {
                  name: "conversation.session.header.actions",
                  id: "plant-id-header-pill",
                  order: 45,
                },
                PlantHeaderAction
              )
            )
          );
          offs.push(
            slots.inject("conversation.input.dock", () =>
              slots.register(
                {
                  name: "conversation.input.dock",
                  id: "plant-id-composer-dock",
                  order: 35,
                },
                PlantComposerDock
              )
            )
          );
          offs.push(
            slots.inject("conversation.view", () =>
              slots.register(
                {
                  name: "conversation.view",
                  id: VIEW_ID,
                  order: 18,
                  label: () => "识植卡片",
                },
                PlantCardsView
              )
            )
          );
          offs.push(
            slots.inject("conversation.chat.assistant-actions", () =>
              slots.register(
                {
                  name: "conversation.chat.assistant-actions",
                  id: "plant-id-card-action",
                  order: 28,
                },
                MessageCardAction
              )
            )
          );
        }

        return () => {
          for (const off of offs) {
            if (typeof off === "function") off();
          }
          if (typeof offThemeChange === "function") offThemeChange();
          setSkin(false);
          const tag = typeof document !== "undefined" ? document.getElementById(STYLE_ID) : null;
          if (tag) tag.remove();
        };
      }, "@leaf-archive/dsh-plant-knowledge: ui");
    }

    exports.inject = ["slots", "theme", "sessions", "uiConversation"];
    exports.apply = apply;
    return module.exports;
  },
});
