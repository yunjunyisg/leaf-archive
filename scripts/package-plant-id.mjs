import { prepareWorldFlora } from '../apps/plant-id/knowledge/prepare-world-flora.mjs';
import { mkdtemp, cp, mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const target = path.resolve(process.argv[2] || 'plant-id-web-v1.0.0.tar.gz'),
  temp = await mkdtemp(path.join(os.tmpdir(), 'plant-id-package-'));
const lfExtensions = new Set([
  '.sh',
  '.service',
  '.conf',
  '.example',
  '.mjs',
  '.js',
  '.html',
  '.css',
  '.json',
  '.yml',
  '.yaml',
  '.md',
  '.txt',
  '.svg',
]);
try {
  await mkdir(path.dirname(target), { recursive: true });
  for (const name of [
    'server.mjs',
    'accounts.mjs',
    'library-routes.mjs',
    'public-pages.mjs',
    'observations.mjs',
    'chats.mjs',
    'plant-sources.mjs',
    'cultivar-comparison.mjs',
    'archive-taxonomy.mjs',
    'materials.mjs',
    'material-sources.mjs',
    'book-source.mjs',
    'book-index.mjs',
    'source-catalog.mjs',
    'model.mjs',
    'references.mjs',
    'knowledge.mjs',
    'knowledge',
    'dsh',
    'persona.txt',
    'package.json',
    'README.md',
    '.env.example',
    'public',
    'deploy',
    'source-preset',
  ])
    await cp(path.join('apps/plant-id', name), path.join(temp, name), {
      recursive: true,
      filter: (source) =>
        !['node_modules', 'world-flora.sqlite', 'world-flora.sqlite.gz'].includes(path.basename(source)),
    });
  await prepareWorldFlora(path.join(temp, 'knowledge'));
  async function list(dir = '') {
    const files = [];
    for (const item of await readdir(path.join(temp, dir), { withFileTypes: true })) {
      const name = path.posix.join(dir, item.name);
      if (item.isDirectory()) files.push(...(await list(name)));
      else if (item.isFile()) files.push(name);
      else throw Error('不允许打包符号链接');
    }
    return files;
  }
  const files = (await list()).sort();
  await writeFile(
    path.join(temp, 'SHA256SUMS'),
    (
      await Promise.all(
        files.map(async (name) => {
          const filePath = path.join(temp, name);
          let content = await readFile(filePath);
          if (lfExtensions.has(path.posix.extname(name))) {
            const normalized = Buffer.from(content.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
            if (!normalized.equals(content)) {
              content = normalized;
              await writeFile(filePath, content);
            }
          }
          return createHash('sha256').update(content).digest('hex') + '  ' + name;
        }),
      )
    ).join('\n') + '\n',
  );
  const result = spawnSync('tar', ['-czf', target, '-C', temp, '.'], { stdio: 'inherit' });
  if (result.status !== 0) throw Error('打包失败');
  console.log(target);
} finally {
  await rm(temp, { recursive: true, force: true });
}
