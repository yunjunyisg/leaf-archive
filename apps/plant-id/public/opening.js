// 只随首次文档加载执行，站内切换页面不重建开屏。
(() => {
 const seen = 'plant-id.opening.v1';
 try {
  if (sessionStorage.getItem(seen)) return;
  sessionStorage.setItem(seen, '1');
 } catch {}
 const navigation = performance.getEntriesByType?.('navigation')[0];
 const previous = document.referrer ? new URL(document.referrer) : null;
 if (document.body.dataset.view !== 'identify' || location.search || location.hash ||
     ['back_forward', 'reload'].includes(navigation?.type) ||
     (previous?.origin === location.origin && previous.pathname.startsWith('/plant-id/') && previous.pathname !== '/plant-id/apps') ||
     matchMedia('(prefers-reduced-motion: reduce)').matches) return;

 const opening = document.createElement('dialog');
 if (!opening.showModal) return;
 opening.id = 'id-opening';
 opening.setAttribute('aria-label', '识植助手');
 opening.innerHTML = `
  <button type="button" autofocus>跳过</button>
  <div class="opening-art">
   <img alt="" fetchpriority="high">
   <svg viewBox="0 0 244 244" fill="none" aria-hidden="true">
    <path class="opening-focus" stroke="var(--focus-ink)" stroke-linecap="round" stroke-width="1.6"
      d="M39 12H26Q12 12 12 26V39M205 12H218Q232 12 232 26V39M12 205V218Q12 232 26 232H39M205 232H218Q232 232 232 218V205"/>
    <g fill="white" stroke="var(--dew-ink)" stroke-width=".7">
     <path transform="translate(50 80)" d="M0-9Q1 0 7 0Q1 1 0 9Q-1 1-7 0Q-1 0 0-9Z"/>
     <path transform="translate(179 46)" d="M0-7Q1 0 6 0Q1 1 0 7Q-1 1-6 0Q-1 0 0-7Z"/>
     <path transform="translate(198 160)" d="M0-10Q1 0 8 0Q1 1 0 10Q-1 1-8 0Q-1 0 0-10Z"/>
    </g>
   </svg>
  </div>
  <strong>识植助手</strong><small>PLANT IDENTIFICATION</small><i></i>`;
 const image = opening.querySelector('img');
 const watercolor = document.documentElement.dataset.paper === 'watercolor';
 let timer;
 function finish() {
  clearTimeout(timer);
  window.removeEventListener('pagehide', finish);
  if (opening.open) opening.close();
  opening.remove();
 }
 opening.querySelector('button').onclick = finish;
 opening.oncancel = finish;
 image.onerror = finish;
 window.addEventListener('pagehide', finish);
 document.body.append(opening);
 opening.showModal();
 timer = setTimeout(finish, 2850);
 image.src = watercolor ? '/plant-id/waiting-icons/plant-88.webp' : '/plant-id/opening-pencil.webp';
})();
