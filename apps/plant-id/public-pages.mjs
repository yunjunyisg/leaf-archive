import { readFileSync } from 'node:fs';
import { localPhotos, localPhotoFiles } from './plant-sources.mjs';
const filingFooter =
  '<footer class="site-filing"><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">蜀ICP备2026066760号</a></footer>';
export function createPublicPages({ materials, references, hash }) {
  const files = new Map([
    ['', ['index.html', 'text/html; charset=utf-8']],
    ['compat.js', ['compat.js', 'text/javascript; charset=utf-8']],
    ['opening.js', ['opening.js', 'text/javascript; charset=utf-8']],
    ['opening-pencil.webp', ['opening-pencil.webp', 'image/webp']],
    ['botanical-art.js', ['botanical-art.js', 'text/javascript; charset=utf-8']],
    ['nav-shell.js', ['nav-shell.js', 'text/javascript; charset=utf-8']],
    ['auth.js', ['auth.js', 'text/javascript; charset=utf-8']],
    ['app.js', ['app.js', 'text/javascript; charset=utf-8']],
    ['style.css', ['style.css', 'text/css; charset=utf-8']],
    ['theme-polish.css', ['theme-polish.css', 'text/css; charset=utf-8']],
    ['icon.svg', ['icon.svg', 'image/svg+xml']],
    ['apps', ['apps.html', 'text/html; charset=utf-8']],
    ['history', ['index.html', 'text/html; charset=utf-8']],
    ['chats', ['index.html', 'text/html; charset=utf-8']],
    ['contribute', ['contribute.html', 'text/html; charset=utf-8']],
    ['contribute.js', ['contribute.js', 'text/javascript; charset=utf-8']],
    ['account', ['account.html', 'text/html; charset=utf-8']],
    ['account.js', ['account.js', 'text/javascript; charset=utf-8']],
    ['ask.js', ['ask.js', 'text/javascript; charset=utf-8']],
  ]);
  files.set('admin', ['admin.html', 'text/html; charset=utf-8']);
  files.set('admin/sources', ['admin.html', 'text/html; charset=utf-8']);
  files.set('admin/reviews', ['admin.html', 'text/html; charset=utf-8']);
  files.set('admin/books', ['admin.html', 'text/html; charset=utf-8']);
  files.set('admin-reviews.js', ['admin-reviews.js', 'text/javascript; charset=utf-8']);
  files.set('admin.js', ['admin.js', 'text/javascript; charset=utf-8']);
  files.set('forest-paper.png', ['forest-paper.png', 'image/png']);
  files.set('forest-paper-wide.webp', ['forest-paper-wide.webp', 'image/webp']);
  files.set('forest-paper-tall.webp', ['forest-paper-tall.webp', 'image/webp']);
  files.set('rain-paper.webp', ['rain-paper.webp', 'image/webp']);
  for (const n of [0, 5, 14, 18, 21, 31, 42, 54, 63, 72, 77, 84, 86, 88, 92, 96, 102, 108, 113, 123, 127, 130, 134, 141])
    files.set('waiting-icons/plant-' + n + '.webp', ['waiting-icons/plant-' + n + '.webp', 'image/webp']);
  for (const file of localPhotoFiles) files.set(file, [file, 'image/jpeg']);
  function comparisonPhoto(names, images) {
    if (!images.length || images.length >= 3) return null;
    const taxa = [...new Set(names.filter(Boolean))];
    if (taxa.length !== 1) return null;
    const book = materials.bookPhotos(taxa[0])[0];
    const local = localPhotos(taxa[0])[0];
    const stored = book && materials.bookImage(book.id);
    const bytes = stored
      ? Buffer.from(stored.bytes)
      : local
        ? readFileSync(new URL('./public' + local.src.slice('/plant-id'.length), import.meta.url))
        : null;
    return bytes && bytes.length <= 10 * 1024 * 1024 - images.reduce((sum, image) => sum + image.bytes.length, 0)
      ? { name: taxa[0], mime: stored?.mime || 'image/jpeg', bytes }
      : null;
  }
  const publicResources = new Map();
  async function plantGallery(name, rank, signal) {
    const photos = [...materials.bookPhotos(name), ...localPhotos(name)].slice(0, 4);
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(3500)]);
    try {
      const result = await references.gallery(name, rank, deadline);
      return { photos, reading: result.reading, unavailable: false };
    } catch {
      return { photos, unavailable: !photos.length };
    }
  }
  function selectionFrom(params) {
    return {
      chatId: params.get('chatId'),
      threadId: params.get('threadId'),
      turnId: params.get('turnId'),
      candidateIndex: params.has('candidateIndex') ? Number(params.get('candidateIndex')) : undefined,
    };
  }
  function uniqueSources(facts) {
    return [...new Map(facts.filter((fact) => fact.url).map(({ title, url }) => [url, { title, url }])).values()];
  }
  function publicResponse(request, path) {
    const [file, type] = files.get(path),
      html = type.startsWith('text/html');
    const app = html && /\bPlantIdClient\/|\bElectron\/|; wv\)/.test(request.headers.get('User-Agent') || '');
    const key = path + (app ? ':client' : '');
    let resource = publicResources.get(key);
    if (!resource) {
      let content = readFileSync(
        new URL('./public/' + file, import.meta.url),
        type.startsWith('image/') && type !== 'image/svg+xml' ? null : 'utf8',
      );
      if (app) content = content.replace('class="id-app"', 'class="id-app id-native"');
      if (path === 'history') {
        content = content
          .replace('data-view="identify"', 'data-view="history"')
          .replace('<title>植物识别', '<title>识别记录')
          .replaceAll('href="/plant-id/" aria-current="page"', 'href="/plant-id/"')
          .replaceAll(
            'class="id-nav-item" href="/plant-id/history"',
            'class="id-nav-item" href="/plant-id/history" aria-current="page"',
          )
          .replace('id="history" class="history" hidden', 'id="history" class="history"')
          .replace('id="identify-view"', 'id="identify-view" hidden');
      }
      if (path === 'chats') {
        content = content
          .replace('data-view="identify"', 'data-view="chats"')
          .replace('<title>植物识别', '<title>植物会话')
          .replaceAll('href="/plant-id/" aria-current="page"', 'href="/plant-id/"')
          .replaceAll(
            'class="id-nav-item" href="/plant-id/chats"',
            'class="id-nav-item" href="/plant-id/chats" aria-current="page"',
          )
          .replace('id="chats" class="history" hidden', 'id="chats" class="history"')
          .replace('id="identify-view"', 'id="identify-view" hidden');
      }
      // Avoid a duplicate from proxies configured to insert text before </body>.
      if (html) content = content.replace(/<\/body>(?=\s*(?:<\/html>)?\s*$)/i, app ? '' : filingFooter);
      resource = { content, etag: '"' + hash(content) + '"' };
      publicResources.set(key, resource);
    }
    const isImageAsset = type.startsWith('image/');
    const headers = {
      'Content-Type': type,
      'Cache-Control': path.startsWith('admin') && html ? 'private, no-store' : isImageAsset ? 'public, max-age=86400' : 'no-cache',
      ETag: resource.etag,
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...(html ? { Vary: 'User-Agent' } : {}),
    };
    const validators = (request.headers.get('If-None-Match') || '')
      .split(',')
      .map((value) => value.trim().replace(/^W\//, ''));
    if (validators.includes('*') || validators.includes(resource.etag))
      return new Response(null, { status: 304, headers });
    return new Response(request.method === 'HEAD' ? null : resource.content, { headers });
  }
  return { files, publicResponse, plantGallery, selectionFrom, uniqueSources, comparisonPhoto };
}
