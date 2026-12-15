const PENCIL_WAITING_IDS = [0, 5, 14, 18, 21, 31, 42, 54, 63, 72, 77, 84];
const WATERCOLOR_WAITING_IDS = [86, 88, 92, 96, 102, 108, 113, 123, 127, 130, 134, 141];

export function currentPaperStyle() {
 return document.documentElement.getAttribute('data-paper') === 'watercolor' ? 'watercolor' : 'pencil';
}

export function waitingIconsForPaper(style = currentPaperStyle()) {
 const ids = style === 'watercolor' ? WATERCOLOR_WAITING_IDS : PENCIL_WAITING_IDS;
 return ids.map((n) => '/plant-id/waiting-icons/plant-' + n + '.webp');
}

export function pickWaitingIcon(index = 0, style = currentPaperStyle()) {
 const list = waitingIconsForPaper(style);
 return list[Math.abs(index) % list.length];
}

export function greetingPeriod() {
 const h = new Date().getHours();
 if (h < 6) return '夜深了';
 if (h < 11) return '早安';
 if (h < 14) return '午好';
 if (h < 18) return '午后好';
 return '晚上好';
}

function emptyIconSrc(kind, style) {
 if (style === 'watercolor') {
  if (kind === 'notebook') return '/plant-id/waiting-icons/plant-102.webp';
  if (kind === 'chat') return '/plant-id/waiting-icons/plant-92.webp';
  return '/plant-id/waiting-icons/plant-88.webp';
 }
 if (kind === 'notebook') return '/plant-id/waiting-icons/plant-31.webp';
 if (kind === 'chat') return '/plant-id/waiting-icons/plant-54.webp';
 return '/plant-id/waiting-icons/plant-0.webp';
}

export function createBotanicalIllustration(kind) {
 const style = currentPaperStyle();
 const wrap = document.createElement('div');
 wrap.className = 'id-botanical-art';
 wrap.dataset.emptyKind = kind || 'default';
 wrap.setAttribute('aria-hidden', 'true');
 const img = document.createElement('img');
 img.src = emptyIconSrc(kind, style);
 img.alt = '';
 img.width = 96;
 img.height = 96;
 img.loading = 'lazy';
 img.decoding = 'async';
 wrap.appendChild(img);
 return wrap;
}

export function createEmptyCard(kind, title, text, actionNode) {
 const box = document.createElement('div');
 box.className = 'id-empty-card';
 box.appendChild(createBotanicalIllustration(kind));
 const heading = document.createElement('h3');
 heading.textContent = title;
 const desc = document.createElement('p');
 desc.className = 'muted';
 desc.textContent = text;
 box.appendChild(heading);
 box.appendChild(desc);
 if (actionNode) box.appendChild(actionNode);
 return box;
}

export function createWaitingStage() {
 const texts = ['正在细看叶片脉络与整体株型…', '正在比对相近种属与易混特征…', '正在整理区分要点与补拍建议…'];
 const box = document.createElement('section');
 box.className = 'twinkle-stage';
 box.setAttribute('aria-live', 'polite');
 const field = document.createElement('div');
 field.className = 'twinkle-field';
 const caption = document.createElement('div');
 caption.className = 'twinkle-caption';
 const stageText = document.createElement('strong');
 stageText.textContent = texts[0];
 const sub = document.createElement('small');
 sub.textContent = '识别通常需要十几秒，小植物们先出来陪你等一会儿';
 caption.append(stageText, sub);
 box.append(field, caption);
 let icons = waitingIconsForPaper(), iconIdx = Math.floor(Math.random() * icons.length), stageIdx = 0;
 const img = document.createElement('img');
 img.className = 'twinkle-icon';
 img.alt = '';
 img.src = icons[iconIdx];
 field.append(img);
 img.addEventListener('animationiteration', () => {
  icons = waitingIconsForPaper();
  iconIdx = (iconIdx + 1 + Math.floor(Math.random() * (icons.length - 1))) % icons.length;
  img.src = icons[iconIdx];
  stageIdx = (stageIdx + 1) % texts.length;
  stageText.textContent = texts[stageIdx];
 });
 const onPaperChange = () => {
  icons = waitingIconsForPaper();
  iconIdx = iconIdx % icons.length;
  img.src = icons[iconIdx];
 };
 window.addEventListener('leaf-paper-change', onPaperChange);
 return {
  node: box,
  stop() {
   window.removeEventListener('leaf-paper-change', onPaperChange);
   box.remove();
  }
 };
}

export function syncIdStyleArt(root = document) {
 const style = currentPaperStyle();
 for (const img of root.querySelectorAll('#dropzone > img')) {
  img.src = style === 'watercolor'
   ? '/plant-id/waiting-icons/plant-88.webp'
   : '/plant-id/waiting-icons/plant-0.webp';
 }
 for (const img of root.querySelectorAll('#auth .id-auth-art img')) {
  img.src = style === 'watercolor'
   ? '/plant-id/waiting-icons/plant-123.webp'
   : '/plant-id/waiting-icons/plant-84.webp';
 }
 for (const wrap of root.querySelectorAll('.id-botanical-art[data-empty-kind]')) {
  const img = wrap.querySelector('img');
  if (img) img.src = emptyIconSrc(wrap.dataset.emptyKind, style);
 }
}

if (typeof window !== 'undefined' && !window.__plantIdStyleArtBound) {
 window.__plantIdStyleArtBound = true;
 window.addEventListener('leaf-paper-change', () => syncIdStyleArt());
 document.addEventListener('DOMContentLoaded', () => syncIdStyleArt());
}
