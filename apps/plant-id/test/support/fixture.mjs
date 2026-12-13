import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import { createPlantId } from '../../server.mjs';
const origin = 'https://gloriouscarnivorousplants.top',
  answer = {
    summary: '可能是蒲公英属，需要核对叶片。',
    observations: { visible: ['黄色头状花序'], described: [], uncertain: ['叶片未拍清'] },
    candidates: [
      {
        name: '蒲公英属',
        scientificName: 'Taraxacum',
        rank: '属',
        probability: 65,
        evidence: ['黄色花序'],
        distinguish: ['核对叶片和总苞'],
      },
    ],
    otherProbability: 35,
    followUp: ['补拍基生叶与总苞的近照'],
  },
  image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
    'base64',
  );
async function fixture(overrides = {}) {
  const directory = await mkdtemp(os.tmpdir() + '/plant-id-test-'),
    calls = [],
    env = { PLANT_ID_API_KEY: 'test-only-not-a-real-key', ...overrides.env };
  let time = Date.now();
  const app = createPlantId({
    dataDirectory: directory,
    origin,
    env,
    dshAnswer: overrides.dshAnswer,
    materialSourceReader: overrides.materialSourceReader,
    bookDownloader: overrides.bookDownloader,
    referenceFetch: overrides.referenceFetch,
    now: () => time,
    fetchImpl:
      overrides.fetchImpl ||
      (async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
      }),
  });
  const f = {
    app,
    directory,
    calls,
    async request(path, { method = 'GET', cookie, body, headers = {} } = {}) {
      return app.fetch(
        new Request(origin + '/plant-id/' + path, {
          method,
          headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...headers },
          ...(body ? { body } : {}),
        }),
      );
    },
    async register(name = 'first_user') {
      const r = await this.request('api/register', {
        method: 'POST',
        body: JSON.stringify({ username: name, displayName: '青苔', password: 'test-password-123' }),
        headers: { 'Content-Type': 'application/json' },
      });
      assert.equal(r.status, 200);
      return { cookie: r.headers.get('Set-Cookie').split(';')[0], user: (await r.json()).user };
    },
    form({ threadId = '', text = '在成都拍摄', plantName = '', images = [image], consent = 'yes' } = {}) {
      const form = new FormData();
      form.set('text', text);
      if (plantName) form.set('plantName', plantName);
      form.set('consent', consent);
      if (threadId) form.set('threadId', threadId);
      for (const bytes of images) form.append('images', new Blob([bytes], { type: 'image/png' }), 'leaf.png');
      return form;
    },
    advance(ms) {
      time += ms;
    },
    async close() {
      app.close();
      await rm(directory, { recursive: true, force: true });
    },
  };
  return f;
}
export { origin, answer, image, fixture };
