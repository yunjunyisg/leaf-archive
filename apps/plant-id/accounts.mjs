import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
function displayNameOf(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return '';
  const name = value.trim().normalize('NFC');
  return name.length <= 50 && /[^\s\p{Cf}]/u.test(name) ? name : '';
}

export function createAccounts({
  sql,
  env,
  now,
  limit,
  fail,
  json,
  body,
  hash,
  secure,
  base,
  materials,
  askCredentials,
}) {
  let authJobs = 0;
  const cookieName = secure ? '__Secure-plant_id_session' : 'plant_id_session',
    cookie = (value) =>
      `${cookieName}=${value}; Path=${base}; HttpOnly; SameSite=Strict; ${secure ? 'Secure; ' : ''}Max-Age=${value ? 604800 : 0}`;

  sql.exec(
    'CREATE TABLE IF NOT EXISTS user_profiles(owner TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,display_name TEXT NOT NULL)',
  );
  const saveName = sql.prepare(
    'INSERT INTO user_profiles(owner,display_name) VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET display_name=excluded.display_name',
  );
  const session = sql.prepare(
    'SELECT users.id,users.username,COALESCE(p.display_name,users.username) AS displayName FROM sessions JOIN users ON users.id=sessions.owner LEFT JOIN user_profiles p ON p.owner=users.id WHERE sessions.token=? AND sessions.expires>?',
  );
  function sessionToken(request) {
    return request.headers
      .get('Cookie')
      ?.split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1);
  }
  function account(request) {
    const token = sessionToken(request);
    return token && /^[a-f0-9]{64}$/.test(token) ? session.get(hash(token), now()) || null : null;
  }
  function requireName(value) {
    const name = displayNameOf(value);
    if (!name) throw fail('用户名应为一至五十个字符');
    return name;
  }
  async function authenticate(path, request, ip) {
    limit('auth:' + ip, 25, 15 * 60000);
    if (authJobs >= 4) throw fail('登录服务繁忙，请稍后重试', 429);
    let input;
    try {
      input = JSON.parse((await body(request, 8192)).toString());
    } catch (error) {
      if (error.status) throw error;
      throw fail('账号格式无效');
    }
    const username = typeof input?.username === 'string' ? input.username.trim().toLowerCase() : '',
      password = input?.password;
    if (
      !/^[a-z0-9_]{3,32}$/.test(username) ||
      typeof password !== 'string' ||
      password.length < 6 ||
      password.length > 256
    )
      throw fail('账号需为 3 至 32 位字母、数字或下划线，密码需为 6 至 256 个字符');

    if (authJobs >= 4) throw fail('登录服务繁忙，请稍后重试', 429);
    authJobs++;
    try {
      const registering = path === 'api/register';
      let user = sql.prepare('SELECT id,password FROM users WHERE username=?').get(username);
      let displayName;
      if (registering) {
        if (env.PLANT_ID_REGISTRATION === 'false') throw fail('暂未开放注册', 403);
        displayName = requireName(input.displayName);
        limit('register:' + ip, 5, 86400000);
        if (user) throw fail('该账号已注册', 409);
        const salt = randomBytes(16).toString('hex'),
          derived = await scrypt(password, salt, 64);
        user = { id: randomUUID(), password: salt + ':' + derived.toString('hex') };
      } else {
        const [salt, expected] = (user?.password || 'missing:' + Buffer.alloc(64).toString('hex')).split(':');
        const derived = await scrypt(password, salt, 64);
        if (!user || !timingSafeEqual(derived, Buffer.from(expected, 'hex'))) throw fail('账号或密码错误', 401);
      }
      const token = randomBytes(32).toString('hex');
      sql.exec('BEGIN IMMEDIATE');
      try {
        if (registering) {
          const inserted = sql
            .prepare(
              'INSERT INTO users(id,username,password,created) VALUES (?,?,?,?) ON CONFLICT(username) DO NOTHING',
            )
            .run(user.id, username, user.password, now());
          if (!inserted.changes) throw fail('该账号已注册', 409);
          saveName.run(user.id, displayName);
        }
        sql.prepare('DELETE FROM sessions WHERE expires<=?').run(now());
        sql.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(token), user.id, now() + 604800000);
        sql.exec('COMMIT');
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
      return json({ user: session.get(hash(token), now()) }, 200, { 'Set-Cookie': cookie(token) });
    } finally {
      authJobs--;
    }
  }
  async function profile({ request, path, user, readJson }) {
    if (path === 'api/logout' && request.method === 'POST') {
      sql.prepare('DELETE FROM sessions WHERE token=?').run(hash(sessionToken(request)));
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('') });
    }
    if (path === 'api/account' && request.method === 'POST') {
      const input = await readJson();
      if (account(request)?.id !== user.id) throw fail('登录已失效，请重新登录', 401);
      if (input.userId !== undefined && input.userId !== user.id) throw fail('登录账号已切换，请刷新页面', 409);
      const displayName = requireName(input.displayName);
      saveName.run(user.id, displayName);
      return json({ user: { ...user, displayName } });
    }
    if (path === 'api/account' && request.method === 'GET') {
      const isLibraryAdmin = materials.isAdmin(user.id);
      const created = sql.prepare('SELECT created FROM users WHERE id=?').get(user.id)?.created || null;
      const threadCount = sql.prepare('SELECT COUNT(*) AS n FROM threads WHERE owner=?').get(user.id).n;
      const chatCount = sql.prepare('SELECT COUNT(*) AS n FROM plant_chats WHERE owner=?').get(user.id).n;
      const observationCount = sql
        .prepare('SELECT COUNT(*) AS n FROM plant_observations WHERE owner=?')
        .get(user.id).n;
      const savedAskProviders = askCredentials.list(user.id);
      if (isLibraryAdmin) {
        const materialCount = sql.prepare('SELECT COUNT(*) AS n FROM library_materials').get().n;
        const pendingSubmissions = sql
          .prepare("SELECT COUNT(*) AS n FROM library_submissions WHERE status='pending'")
          .get().n;
        const pendingEdits = sql
          .prepare("SELECT COUNT(*) AS n FROM library_edit_requests WHERE status='pending'")
          .get().n;
        return json({
          user,
          isLibraryAdmin: true,
          created,
          summary: {
            threadCount,
            chatCount,
            observationCount,
            materialCount,
            pendingSubmissions,
            pendingEdits,
            savedAskProvidersCount: savedAskProviders.length,
          },
        });
      }
      const submissionRows = sql
        .prepare('SELECT status,COUNT(*) AS n FROM library_submissions WHERE owner=? GROUP BY status')
        .all(user.id);
      const submissions = { total: 0, pending: 0, approved: 0, rejected: 0 };
      for (const row of submissionRows) {
        submissions.total += row.n;
        if (row.status in submissions) submissions[row.status] = row.n;
      }
      return json({
        user,
        isLibraryAdmin: false,
        created,
        summary: {
          threadCount,
          chatCount,
          observationCount,
          submissions,
          savedAskProvidersCount: savedAskProviders.length,
        },
      });
    }
    throw fail('不支持此操作', 405);
  }
  return { account, authenticate, profile };
}
