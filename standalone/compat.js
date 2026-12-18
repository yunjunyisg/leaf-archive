(function () {
 if (!Array.prototype.at) {
  Array.prototype.at = function (index) {
   var i = Math.trunc(index) || 0;
   if (i < 0) i += this.length;
   if (i < 0 || i >= this.length) return undefined;
   return this[i];
  };
 }
 if (!String.prototype.at) {
  String.prototype.at = function (index) {
   var i = Math.trunc(index) || 0;
   if (i < 0) i += this.length;
   if (i < 0 || i >= this.length) return undefined;
   return this.charAt(i);
  };
 }
 if (!String.prototype.replaceAll) {
  String.prototype.replaceAll = function (search, replacement) {
   if (search instanceof RegExp) {
    if (!search.global) throw new TypeError('replaceAll called with a non-global RegExp');
    return this.replace(search, replacement);
   }
   return this.split(String(search)).join(String(replacement));
  };
 }
 if (!Object.hasOwn) {
  Object.hasOwn = function (obj, prop) {
   return Object.prototype.hasOwnProperty.call(Object(obj), prop);
  };
 }
 var replaceChildrenPolyfill = function () {
  while (this.firstChild) this.removeChild(this.firstChild);
  for (var i = 0; i < arguments.length; i++) {
   var node = arguments[i];
   this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
  }
 };
 if (typeof Element !== 'undefined' && !Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = replaceChildrenPolyfill;
 }
 if (typeof DocumentFragment !== 'undefined' && !DocumentFragment.prototype.replaceChildren) {
  DocumentFragment.prototype.replaceChildren = replaceChildrenPolyfill;
 }
 if (typeof Document !== 'undefined' && !Document.prototype.replaceChildren) {
  Document.prototype.replaceChildren = replaceChildrenPolyfill;
 }
 if (typeof window !== 'undefined' && !window.structuredClone) {
  window.structuredClone = function clone(value, seen) {
   if (value === null || typeof value !== 'object') return value;
   if (!seen) seen = new WeakMap();
   if (seen.has(value)) return seen.get(value);
   if (value instanceof Date) return new Date(value.getTime());
   if (value instanceof RegExp) return new RegExp(value.source, value.flags);
   if (Array.isArray(value)) {
    var arr = [];
    seen.set(value, arr);
    for (var i = 0; i < value.length; i++) arr[i] = clone(value[i], seen);
    return arr;
   }
   if (value instanceof Map) {
    var map = new Map();
    seen.set(value, map);
    value.forEach(function (v, k) { map.set(clone(k, seen), clone(v, seen)); });
    return map;
   }
   if (value instanceof Set) {
    var set = new Set();
    seen.set(value, set);
    value.forEach(function (v) { set.add(clone(v, seen)); });
    return set;
   }
   var out = {};
   seen.set(value, out);
   var keys = Object.keys(value);
   for (var j = 0; j < keys.length; j++) out[keys[j]] = clone(value[keys[j]], seen);
   return out;
  };
 }
 if (typeof AbortSignal !== 'undefined') {
  if (!AbortSignal.timeout && typeof AbortController !== 'undefined') {
   AbortSignal.timeout = function (ms) {
    var controller = new AbortController();
    setTimeout(function () { controller.abort(); }, ms);
    return controller.signal;
   };
  }
  if (!AbortSignal.any && typeof AbortController !== 'undefined') {
   AbortSignal.any = function (signals) {
    var controller = new AbortController();
    var onAbort = function () { controller.abort(); };
    for (var i = 0; i < signals.length; i++) {
     var s = signals[i];
     if (!s) continue;
     if (s.aborted) {
      controller.abort();
      break;
     }
     s.addEventListener('abort', onAbort, { once: true });
    }
    return controller.signal;
   };
  }
 }
 if (typeof crypto !== 'undefined' && !crypto.randomUUID && crypto.getRandomValues) {
  crypto.randomUUID = function () {
   var bytes = new Uint8Array(16);
   crypto.getRandomValues(bytes);
   bytes[6] = (bytes[6] & 0x0f) | 0x40;
   bytes[8] = (bytes[8] & 0x3f) | 0x80;
   var hex = [];
   for (var i = 0; i < 16; i++) hex.push((bytes[i] + 0x100).toString(16).slice(1));
   return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') + '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10, 16).join('');
  };
 }
 if (typeof window !== 'undefined' && typeof window.createImageBitmap !== 'function') {
  window.createImageBitmap = function (blob) {
   return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
     img.close = function () { URL.revokeObjectURL(url); };
     resolve(img);
    };
    img.onerror = function () {
     URL.revokeObjectURL(url);
     reject(new Error('无法读取图片'));
    };
    img.src = url;
   });
  };
 }
 if (typeof document !== 'undefined' && (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal)) {
  var patchDialog = function (node) {
   if (!node || node.tagName !== 'DIALOG' || node._compatPatched) return;
   node._compatPatched = true;
   Object.defineProperty(node, 'open', {
    configurable: true,
    get: function () { return node.hasAttribute('open'); },
    set: function (val) {
     if (val) node.setAttribute('open', '');
     else node.removeAttribute('open');
    }
   });
   node.show = function () { node.setAttribute('open', ''); };
   node.showModal = function () {
    node.setAttribute('open', '');
    node.setAttribute('data-compat-modal', '1');
   };
   node.close = function (returnValue) {
    if (returnValue !== undefined) node.returnValue = returnValue;
    var wasOpen = node.hasAttribute('open');
    node.removeAttribute('open');
    node.removeAttribute('data-compat-modal');
    if (wasOpen) node.dispatchEvent(new Event('close'));
   };
  };
  var initDialogs = function () {
   var dialogs = document.querySelectorAll('dialog');
   for (var i = 0; i < dialogs.length; i++) patchDialog(dialogs[i]);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDialogs);
  else initDialogs();
  document.addEventListener('keydown', function (event) {
   if (event.key !== 'Escape') return;
   var openModals = document.querySelectorAll('dialog[data-compat-modal="1"]');
   if (openModals.length) {
    var top = openModals[openModals.length - 1];
    top.close();
   }
  });
 }
})();

// 两个独立安装包共用同源外观偏好，只保存样式名。
(function () {
 var key = 'leaf.paper.v1';
 var root = document.documentElement;
 var preloaded = {};
 function preload(urls) {
  if (typeof Image === 'undefined') return;
  for (var i = 0; i < urls.length; i++) {
   var url = urls[i];
   if (preloaded[url]) continue;
   preloaded[url] = true;
   var img = new Image();
   img.decoding = 'async';
   img.src = url;
   if (typeof img.decode === 'function') img.decode().catch(function () {});
  }
 }
 function warmPapers() {
  var variant = window.matchMedia && (window.matchMedia('(min-aspect-ratio:4/3)').matches ? 'wide' :
   window.matchMedia('(max-aspect-ratio:3/4)').matches ? 'tall' : '');
  function paper(url) {
   return variant ? url.replace(/\.png$/, '-' + variant + '.webp') : url;
  }
  var isId = typeof location !== 'undefined' && location.pathname.indexOf('/plant-id') === 0;
  preload(isId
   ? ['/plant-id/rain-paper.webp', '/plant-id/forest-paper.png'].map(paper)
   : ['/orchid-paper.webp', '/meadow-paper.png'].map(paper));
 }
 function syncLauncherArts(style) {
  var archiveImg = document.querySelector('.ui-entry-archive img');
  if (archiveImg) {
   archiveImg.src = style === 'watercolor' ? '/welcome/plant-88.webp' : '/welcome/plant-0.webp';
  }
  var idImg = document.querySelector('.ui-entry-recognition img');
  if (idImg) {
   idImg.src = style === 'watercolor' ? '/plant-id/waiting-icons/plant-123.webp' : '/plant-id/icon.svg';
  }
 }
 function apply(value) {
  var style = value === 'watercolor' ? 'watercolor' : 'pencil';
  root.setAttribute('data-paper', style);
  var buttons = document.querySelectorAll('[data-paper-option]');
  for (var i = 0; i < buttons.length; i++) {
   buttons[i].setAttribute('aria-pressed', String(buttons[i].getAttribute('data-paper-option') === style));
  }
  syncLauncherArts(style);
  try {
   window.dispatchEvent(new CustomEvent('leaf-paper-change', { detail: { style: style } }));
  } catch (_) {}
 }
 function restore() {
  try { apply(localStorage.getItem(key)); }
  catch (_) { apply(root.getAttribute('data-paper')); }
 }
 restore();
 warmPapers();
 document.addEventListener('DOMContentLoaded', function () {
  apply(root.getAttribute('data-paper'));
  warmPapers();
 });
 document.addEventListener('click', function (event) {
  var target = event.target;
  var button = target && typeof target.closest === 'function' ? target.closest('[data-paper-option]') : null;
  if (!button) return;
  var style = button.getAttribute('data-paper-option');
  apply(style);
  var note = document.getElementById('paper-note');
  try {
   localStorage.setItem(key, style);
   if (note) note.textContent = '已保存，同一浏览器中的两个应用都会使用此样式。';
  } catch (_) {
   if (note) note.textContent = '当前无法保存偏好，本页已切换。';
  }
 });
 window.addEventListener('storage', function (event) {
  if (event.key === key || event.key === null) restore();
 });
 window.addEventListener('pageshow', function (event) {
  if (event.persisted) restore();
 });
})();
