import { syncIdStyleArt } from '/plant-id/botanical-art.js';

const registry = new Map();
const scriptByGroup = {
 index: '/plant-id/app.js',
 contribute: '/plant-id/contribute.js',
 admin: '/plant-id/admin.js',
 account: '/plant-id/account.js',
};

function groupForPath(pathname) {
 const clean = pathname.replace(/\/+$/, '') || '/';
 if (clean === '/plant-id' || clean === '/plant-id/history' || clean === '/plant-id/chats') return 'index';
 if (clean === '/plant-id/contribute') return 'contribute';
 if (clean === '/plant-id/account') return 'account';
 if (clean === '/plant-id/admin' || clean === '/plant-id/admin/books' || clean === '/plant-id/admin/reviews' || clean === '/plant-id/admin/sources') return 'admin';
 return null;
}

function navHrefForPath(pathname) {
 const clean = pathname.replace(/\/+$/, '') || '/';
 if (clean === '/plant-id') return '/plant-id/';
 if (clean.startsWith('/plant-id/admin')) return '/plant-id/admin';
 return clean;
}

function updateNavHighlight(pathname) {
 const target = navHrefForPath(pathname);
 for (const nav of document.querySelectorAll('.id-rail nav, .id-mobile-nav')) {
  for (const link of nav.querySelectorAll('a.id-nav-item')) {
   const href = link.getAttribute('href');
   if (href === target) link.setAttribute('aria-current', 'page');
   else link.removeAttribute('aria-current');
  }
 }
}

function syncPaperButtons() {
 const style = document.documentElement.getAttribute('data-paper') === 'watercolor' ? 'watercolor' : 'pencil';
 for (const button of document.querySelectorAll('[data-paper-option]')) {
  button.setAttribute('aria-pressed', String(button.getAttribute('data-paper-option') === style));
 }
}

function removePageContentNodes() {
 const nodes = [...document.body.children];
 for (const node of nodes) {
  if (
   node.tagName === 'SCRIPT' ||
   node.matches('.id-rail, .topbar, .id-mobile-nav, .site-filing')
  ) continue;
  node.remove();
 }
}

function extractPageContentNodes(doc) {
 const out = [];
 for (const node of [...doc.body.children]) {
  if (node.tagName === 'SCRIPT' || node.matches('.id-rail, .topbar, .id-mobile-nav, .site-filing')) continue;
  out.push(document.importNode(node, true));
 }
 return out;
}

let activeGroup = groupForPath(location.pathname);
let navigating = false;

export function registerPlantIdPage(group, handlers) {
 registry.set(group, handlers);
 if (activeGroup === group && !handlers._mountedOnce) {
  handlers._mountedOnce = true;
  if (handlers.mount) handlers.mount(new URL(location.href));
  syncIdStyleArt();
 }
}

export async function navigatePlantId(href, { push = true } = {}) {
 const url = new URL(href, location.href);
 if (url.origin !== location.origin) {
  location.href = url.href;
  return;
 }
 const nextGroup = groupForPath(url.pathname);
 if (!nextGroup) {
  location.href = url.href;
  return;
 }
 if (navigating) return;
 navigating = true;
 try {
  if (nextGroup === activeGroup && registry.get(activeGroup)?.switchView) {
   if (push && url.href !== location.href) history.pushState(null, '', url.href);
   updateNavHighlight(url.pathname);
   await registry.get(activeGroup).switchView(url);
   syncIdStyleArt();
   syncPaperButtons();
   window.scrollTo({ top: 0, behavior: 'auto' });
   return;
  }

  const response = await fetch(url.href, { credentials: 'same-origin' });
  const contentType = response.headers.get('Content-Type') || '';
  if (!response.ok || !contentType.includes('text/html') || response.redirected) {
   location.href = url.href;
   return;
  }
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (!doc.body || !doc.body.classList.contains('id-app')) {
   location.href = url.href;
   return;
  }

  const prev = registry.get(activeGroup);
  if (prev?.unmount) prev.unmount();

  removePageContentNodes();
  const anchor = document.querySelector('.id-mobile-nav') || document.querySelector('.site-filing') || null;
  for (const node of extractPageContentNodes(doc)) {
   document.body.insertBefore(node, anchor);
  }
  if (doc.body.dataset.view) document.body.dataset.view = doc.body.dataset.view;
  document.title = doc.title;
  activeGroup = nextGroup;
  if (push && url.href !== location.href) history.pushState(null, '', url.href);
  updateNavHighlight(url.pathname);

  let importedNow = false;
  if (!registry.has(nextGroup)) {
   importedNow = true;
   await import(scriptByGroup[nextGroup]);
  }
  const next = registry.get(nextGroup);
  if (!importedNow && next?.mount) {
   next._mountedOnce = true;
   await next.mount(url);
  }
  syncIdStyleArt();
  window.scrollTo({ top: 0, behavior: 'auto' });
 } catch {
  location.href = url.href;
 } finally {
  navigating = false;
 }
}

if (typeof window !== 'undefined' && !window.__plantIdShellBound) {
 window.__plantIdShellBound = true;
 document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  const rawHref = link.getAttribute('href');
  if (!rawHref || rawHref.startsWith('#')) return;
  const url = new URL(rawHref, location.href);
  if (url.origin !== location.origin) return;
  if (!groupForPath(url.pathname)) return;
  event.preventDefault();
  void navigatePlantId(url.href, { push: true });
 });
 window.addEventListener('popstate', () => {
  if (groupForPath(location.pathname)) {
   void navigatePlantId(location.href, { push: false });
  }
 });
}
