import { pickBotanicalArt } from '/welcome-plants.js';

const pageCache = new Map();

function normalizeViewPath(pathname) {
 if (pathname === '/classification' || pathname === '/classification/') return '/classification';
 if (pathname === '/origins' || pathname === '/origins/') return '/origins';
 if (pathname === '/collection' || pathname === '/collection/' || pathname === '/') return '/collection';
 return null;
}

export function syncStyleArt(root = document) {
 const images = root.querySelectorAll('[data-art-seed]');
 for (const img of images) {
  const art = pickBotanicalArt(img.dataset.artSeed || 'leaf');
  if (img.getAttribute('src') !== art.src) img.src = art.src;
  if (img.dataset.artAlt !== 'none') img.alt = art.alt;
 }
}

export function createArchiveShell({ canNavigate, beforeSwap, onSwap }) {
 let switching = false;

 window.addEventListener('leaf-paper-change', () => syncStyleArt());

 async function loadPageParts(viewPath) {
  if (pageCache.has(viewPath)) return pageCache.get(viewPath);
  const response = await fetch(viewPath, { credentials: 'same-origin' });
  if (!response.ok) throw new Error('页面加载失败');
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const mainEl = doc.querySelector('.main > main');
  if (!mainEl) throw new Error('页面结构异常');
  const taxonEditor = doc.querySelector('#taxonEditor');
  const entry = {
   title: doc.title,
   page: doc.body.dataset.page || '',
   mainHtml: mainEl.innerHTML,
   taxonEditorHtml: taxonEditor ? taxonEditor.outerHTML : ''
  };
  pageCache.set(viewPath, entry);
  return entry;
 }

 async function navigate(targetHref, { push = true } = {}) {
  const targetUrl = new URL(targetHref, location.href);
  if (targetUrl.origin !== location.origin) {
   location.href = targetUrl.href;
   return;
  }
  const viewPath = normalizeViewPath(targetUrl.pathname);
  if (!viewPath) {
   location.href = targetUrl.href;
   return;
  }
  if (canNavigate && !canNavigate()) return;
  if (switching) return;
  switching = true;
  try {
   const parts = await loadPageParts(viewPath);
   if (beforeSwap) beforeSwap();
   if (parts.page) document.body.dataset.page = parts.page;
   else delete document.body.dataset.page;
   document.title = parts.title;
   const mainContainer = document.querySelector('.main > main');
   mainContainer.innerHTML = parts.mainHtml;
   if (parts.taxonEditorHtml && !document.querySelector('#taxonEditor')) {
    const holder = document.createElement('div');
    holder.innerHTML = parts.taxonEditorHtml;
    const dialog = holder.firstElementChild;
    if (dialog) document.body.append(dialog);
   }
   if (push && targetUrl.href !== location.href) {
    history.pushState(null, '', targetUrl.href);
   }
   if (onSwap) await onSwap(targetUrl, parts.page);
   syncStyleArt();
   window.scrollTo({ top: 0, behavior: 'auto' });
  } catch {
   location.href = targetUrl.href;
  } finally {
   switching = false;
  }
 }

 document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = event.target instanceof Element ? event.target.closest('a[data-page-link], a.origin-detail-link') : null;
  if (!target) return;
  const url = new URL(target.getAttribute('href'), location.href);
  if (url.origin !== location.origin || !normalizeViewPath(url.pathname)) return;
  event.preventDefault();
  void navigate(url.href);
 });

 window.addEventListener('popstate', () => {
  if (normalizeViewPath(location.pathname)) {
   void navigate(location.href, { push: false });
  }
 });

 return { navigate, syncStyleArt };
}
