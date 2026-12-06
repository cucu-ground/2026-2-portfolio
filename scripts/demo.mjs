// 체험용 데모 환경
//
//   npm run demo              빌드 후 실행 (실제 배포와 같은 방식)
//   npm run demo -- --dev     개발 모드로 실행 (코드 수정이 바로 반영됨)
//   npm run demo -- --no-build  이미 빌드한 결과(.next)로 바로 실행
//   npm run demo -- --sample-rss  블로그 섹션에 실제 티스토리 대신 예시 RSS를 사용
//
// 실제 MongoDB · Gmail은 건드리지 않는다.
// - DB: 메모리에만 있는 MongoDB를 새로 띄운다 (끄면 사라짐). .env.local의 MONGODB_URI는 쓰지 않는다.
// - 메일: 진짜 메일을 보내지 않고, 이 스크립트가 띄운 가짜 메일 서버(SMTP)가 받아서 '받은 알림함' 화면에 보여준다.
// - 웹훅(Discord · Slack 대신): 같은 '받은 알림함'으로 받는다.
// - 관리자 계정, 방명록 예시 글, 30일치 방문 통계(임의로 만든 값)를 넣어서 관리자 화면을 바로 볼 수 있게 한다.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const NEXT_BIN = require.resolve('next/dist/bin/next', { paths: [ROOT] });

const args = new Set(process.argv.slice(2));
const DEV = args.has('--dev');
const SKIP_BUILD = args.has('--no-build') && existsSync(path.join(ROOT, '.next', 'BUILD_ID'));
const SAMPLE_RSS = args.has('--sample-rss') || process.env.DEMO_SAMPLE_RSS === '1';

const APP_PORT = Number(process.env.DEMO_PORT || 3000);
const INBOX_PORT = Number(process.env.DEMO_INBOX_PORT || 3001);
const SMTP_PORT = Number(process.env.DEMO_SMTP_PORT || 1025);
const APP_URL = `http://localhost:${APP_PORT}`;
const INBOX_URL = `http://localhost:${INBOX_PORT}`;

const DEMO_ADMIN = { username: 'admin', password: '1111111111', name: 'cucu (데모)' };
const DEMO_ENTRY_PASSWORD = '1234';
const OWNER_EMAIL = 'owner@example.com';

const log = (...m) => console.log('\x1b[36m[demo]\x1b[0m', ...m);

// ---------------------------------------------------------------- 받은 알림함

const inbox = []; // 최신이 앞
let ready = false;

function store(item) {
  inbox.unshift({ id: randomBytes(6).toString('hex'), receivedAt: new Date().toISOString(), ...item });
  inbox.length = Math.min(inbox.length, 200);
}

const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS'],
  banner: 'demo mail sink',
  logger: false,
  size: 2 * 1024 * 1024,
  onData(stream, _session, callback) {
    simpleParser(stream)
      .then((mail) => {
        store({
          kind: 'email',
          subject: mail.subject ?? '',
          from: mail.from?.text ?? '',
          to: Array.isArray(mail.to) ? mail.to.map((t) => t.text).join(', ') : (mail.to?.text ?? ''),
          text: mail.text ?? '',
          html: typeof mail.html === 'string' ? mail.html : '',
        });
        log(`메일 받음: ${mail.subject}`);
        callback();
      })
      .catch(callback);
  },
});

const SAMPLE_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>cucu 블로그 (데모용 예시 피드)</title><link>${INBOX_URL}/blog</link><description>데모 환경에서만 쓰는 예시 RSS</description>
${[
  ['[예시] SQL Injection 정리 — Blind SQLi를 직접 해보며', '보안', 2, '게시판 프로젝트에서 직접 겪은 Blind SQL Injection을 단계별로 정리했습니다. 참/거짓 응답 차이로 데이터를 한 글자씩 알아내는 과정과 Prepared Statement로 막는 방법까지.'],
  ['[예시] Next.js Server Action에서 권한 확인을 빠뜨리면 생기는 일', '웹', 6, 'Server Action은 화면에 버튼이 없어도 직접 호출할 수 있는 공개 엔드포인트입니다. 관리자 기능을 만들며 배운 점을 정리했습니다.'],
  ['[예시] AFL++로 퍼징 환경 만들기 (ASAN · LTO)', '시스템', 13, 'sudo 소스코드를 퍼징하면서 정리한 AFL++ 빌드 옵션과 시드 코퍼스 준비 과정입니다.'],
  ['[예시] 위험평가 위험식 정하기: 영향도 × 노출도', '컨설팅', 21, '가상 금융회사 프로젝트에서 위험도를 계산한 방식과 그 이유를 기록했습니다.'],
  ['[예시] CTF 웹 문제 풀이 모음', 'CTF', 30, '최근 참가한 CTF의 웹 문제 풀이입니다.'],
]
  .map(
    ([title, category, daysAgo, desc], i) =>
      `<item><title><![CDATA[${title}]]></title><link>${INBOX_URL}/blog#post-${i + 1}</link><category>${category}</category><pubDate>${new Date(Date.now() - daysAgo * 86_400_000).toUTCString()}</pubDate><description><![CDATA[<p>${desc}</p>]]></description></item>`,
  )
  .join('\n')}
</channel></rss>`;

const INBOX_PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>받은 알림함 (데모)</title>
<style>
:root{color-scheme:light dark;--bg:#f6f6f4;--card:#fff;--line:#e3e3df;--muted:#6b6b68;--accent:#256abf}
@media (prefers-color-scheme:dark){:root{--bg:#0e0f11;--card:#15171a;--line:#2a2d32;--muted:#9a9993;--accent:#6da7ec}}
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;background:var(--bg)}
header{position:sticky;top:0;background:var(--card);border-bottom:1px solid var(--line);padding:16px 24px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
h1{font-size:18px;margin:0}header p{margin:0;color:var(--muted);font-size:13px}button{font:inherit;font-size:13px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:none;cursor:pointer;color:inherit}
main{max-width:860px;margin:0 auto;padding:24px;display:grid;gap:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px 18px;display:grid;gap:8px}
.meta{font-size:13px;color:var(--muted);display:flex;gap:10px;flex-wrap:wrap}.tag{font-size:11px;font-weight:700;padding:1px 8px;border-radius:999px;background:var(--accent);color:#fff}
.subject{font-size:16px;font-weight:700}iframe{width:100%;height:440px;border:1px solid var(--line);border-radius:8px;background:#f6f6f4}
pre{margin:0;white-space:pre-wrap;word-break:break-all;font-size:12px;background:var(--bg);padding:12px;border-radius:8px}
.empty{text-align:center;color:var(--muted);padding:48px}
</style></head><body>
<header><h1>📬 받은 알림함 <small style="font-weight:400;color:var(--muted)">데모</small></h1>
<p>포트폴리오가 보낸 이메일(→ ${OWNER_EMAIL})과 웹훅(Discord · Slack 대신)이 여기로 와요. 3초마다 새로고침돼요.</p>
<button id="clear" type="button">비우기</button></header>
<main id="list"><p class="empty">아직 받은 알림이 없어요. 사이트 방명록에 글을 남겨보세요.</p></main>
<script>
const list=document.getElementById('list');let last='';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
async function load(){const r=await fetch('/api/messages',{cache:'no-store'});const items=await r.json();const key=items.map(i=>i.id).join();if(key===last)return;last=key;
if(!items.length){list.innerHTML='<p class="empty">아직 받은 알림이 없어요. 사이트 방명록에 글을 남겨보세요.</p>';return}
list.innerHTML='';for(const it of items){const el=document.createElement('article');el.className='card';el.dataset.kind=it.kind;
const time=new Date(it.receivedAt).toLocaleString('ko-KR');
if(it.kind==='email'){el.innerHTML='<div class="meta"><span class="tag">이메일</span><span>'+esc(time)+'</span><span>보낸 사람: '+esc(it.from)+'</span><span>받는 사람: '+esc(it.to)+'</span></div><div class="subject">'+esc(it.subject)+'</div>';
const f=document.createElement('iframe');f.setAttribute('sandbox','');f.title='메일 본문';f.srcdoc=it.html||('<pre>'+esc(it.text)+'</pre>');el.appendChild(f)}
else{el.innerHTML='<div class="meta"><span class="tag" style="background:#f47230;color:#141414">웹훅</span><span>'+esc(time)+'</span></div><div class="subject">'+esc(it.body?.title||'웹훅 요청')+'</div><pre>'+esc(JSON.stringify(it.body,null,2))+'</pre>'}
list.appendChild(el)}}
document.getElementById('clear').onclick=async()=>{await fetch('/api/messages',{method:'DELETE'});last='x';load()};
load();setInterval(load,3000);
</script></body></html>`;

const inboxServer = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', INBOX_URL);
  const send = (status, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };

  if (req.method === 'GET' && url.pathname === '/') return send(200, INBOX_PAGE, 'text/html; charset=utf-8');
  if (req.method === 'GET' && url.pathname === '/ready') return send(ready ? 200 : 503, JSON.stringify({ ready }));
  if (req.method === 'GET' && url.pathname === '/api/messages') return send(200, JSON.stringify(inbox));
  if (req.method === 'DELETE' && url.pathname === '/api/messages') {
    inbox.length = 0;
    return send(200, '{}');
  }
  if (req.method === 'GET' && url.pathname === '/rss.xml') return send(200, SAMPLE_FEED, 'application/rss+xml; charset=utf-8');
  if (req.method === 'GET' && url.pathname === '/blog') {
    return send(200, '<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;padding:24px">데모용 예시 블로그 글이에요. 실제 사이트에서는 티스토리 글로 이동합니다.</p>', 'text/html; charset=utf-8');
  }
  if (req.method === 'POST' && url.pathname === '/webhook') {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 200_000) req.destroy();
    });
    req.on('end', () => {
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return send(400, '{"error":"invalid json"}');
      }
      store({ kind: 'webhook', body });
      log(`웹훅 받음: ${body?.title ?? ''}`);
      send(204, '');
    });
    return;
  }
  send(404, '{"error":"not found"}');
});

// ---------------------------------------------------------------- 도우미

function portFree(port) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once('error', () => resolve(false))
      .once('listening', () => tester.close(() => resolve(true)))
      .listen(port);
  });
}

function run(cmdArgs, env, { wait = true } = {}) {
  const child = spawn(process.execPath, [NEXT_BIN, ...cmdArgs], { cwd: ROOT, env, stdio: 'inherit' });
  if (!wait) return child;
  return new Promise((resolve, reject) => {
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`next ${cmdArgs[0]} 실패 (종료 코드 ${code})`))));
  });
}

async function waitFor(url, timeoutMs = 180_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) return;
    } catch {
      // 아직 준비 안 됨
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${url} 이(가) 응답하지 않습니다.`);
}

// 매번 같은 결과가 나오는 난수 (데모 데이터를 실행할 때마다 똑같이 만들기 위해)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const kstDay = (date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

function pick(random, weighted) {
  const total = weighted.reduce((s, [, w]) => s + w, 0);
  let r = random() * total;
  for (const [value, w] of weighted) {
    r -= w;
    if (r <= 0) return value;
  }
  return weighted[weighted.length - 1][0];
}

// ---------------------------------------------------------------- 데모 데이터

async function seedDemoData(db) {
  // 1) 관리자 계정
  await db.collection('admins').createIndex({ username: 1 }, { unique: true });
  await db.collection('admins').updateOne(
    { username: DEMO_ADMIN.username },
    {
      $setOnInsert: {
        username: DEMO_ADMIN.username,
        name: DEMO_ADMIN.name,
        passwordHash: await bcrypt.hash(DEMO_ADMIN.password, 12),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );

  const random = rng(20261206);
  const now = Date.now();
  const H = 3_600_000;

  // 2) 방명록 예시 글 (12개 → '더 보기' 확인 가능, 1개는 숨김, 최근 2개는 '새 글')
  if (!(await db.collection('guestbookentries').countDocuments())) {
    const passwordHash = await bcrypt.hash(DEMO_ENTRY_PASSWORD, 10);
    const entries = [
      ['같은 과 동기', '포트폴리오 깔끔하다! 게시판 취약점 보고서 진짜 꼼꼼하게 썼네 👍', 20 * 24, '고마워! 다음 학기 프로젝트도 같이 하자 😊'],
      ['WhiteHat 4기', '한빛페이 프로젝트 같이 했던 사람입니다. 위험평가 파트 정리 정말 잘 해주셨어요.', 18 * 24, '덕분에 많이 배웠어요. 다음에 또 같이 해요!'],
      ['보안 꿈나무', 'AFL++ 퍼징 환경 구축하는 법 궁금했는데 참고가 많이 됐어요.', 16 * 24],
      ['지나가던 개발자', '다크 모드 전환이 부드럽네요. 터미널 UI 컨셉 재밌습니다.', 13 * 24],
      ['동아리 후배', '선배 CTF 문제 풀이도 올려주세요!!', 11 * 24, '블로그에 조금씩 올리고 있어! 링크는 홈 화면 Blog 섹션에 있어.'],
      ['스터디원', '이번 주 스터디 자료 잘 봤습니다. 포트폴리오도 멋져요.', 9 * 24],
      ['광고봇', '지금 바로 클릭하세요 → 무료 쿠폰 지급!!', 8 * 24, null, { hidden: true }],
      ['익명', '프로젝트 상세 페이지 이미지 크게 보기 좋네요.', 6 * 24],
      ['프론트엔드 지망생', 'Next.js로 만든 거 맞죠? 구조 참고하고 싶어요.', 4 * 24, '맞아요! App Router랑 Server Action으로 만들었어요.'],
      ['CTF 팀원', '다음 대회도 같이 나가요 🔥', 2 * 24],
      ['블로그 구독자', '블로그에서 링크 타고 왔어요. 응원합니다!', 5],
      ['옆 연구실', '방명록 기능 좋네요. 저도 하나 남기고 갑니다.', 2],
    ];
    await db.collection('guestbookentries').insertMany(
      entries.map(([name, message, hoursAgo, reply, extra = {}]) => {
        const createdAt = new Date(now - hoursAgo * H - Math.floor(random() * 50) * 60_000);
        return {
          name,
          message,
          passwordHash,
          hidden: false,
          adminSeen: hoursAgo > 24,
          ...(reply ? { reply: { message: reply, createdAt: new Date(createdAt.getTime() + 3 * H), updatedAt: new Date(createdAt.getTime() + 3 * H) } } : {}),
          ...extra,
          createdAt,
          updatedAt: createdAt,
          __v: 0,
        };
      }),
    );
  }

  // 3) 좋아요 수 (임의)
  const projects = await db.collection('projects').find({ published: { $ne: false } }).project({ slug: 1 }).toArray();
  for (const p of projects) {
    await db.collection('projects').updateOne({ _id: p._id }, { $set: { likes: 4 + Math.floor(random() * 22) } });
  }

  // 4) 최근 30일 방문 기록 (임의로 만든 값 · 관리자 화면에 '데모' 안내가 표시됨)
  if (!(await db.collection('pageviews').countDocuments())) {
    const pages = [
      ['/', 'home', undefined, 10],
      ['/activity', 'activity', undefined, 3],
      ['/guestbook', 'guestbook', undefined, 2],
      ...projects.map((p, i) => [`/projects/${p.slug}`, 'project', p.slug, 4 - Math.min(i, 2)]),
    ];
    const referrers = [
      ['', 52],
      ['google.com', 16],
      ['github.com', 11],
      ['cucu0417.tistory.com', 10],
      ['linkedin.com', 6],
      ['naver.com', 5],
    ];
    const docs = [];
    const seen = new Set();
    for (let d = 29; d >= 0; d -= 1) {
      const day = kstDay(new Date(now - d * 86_400_000));
      const [y, m, dd] = day.split('-').map(Number);
      const midnight = Date.UTC(y, m - 1, dd) - 9 * H; // 한국 시간 0시
      const weekday = new Date(midnight + 9 * H).getUTCDay();
      const base = 7 + (29 - d) * 0.35 + (weekday === 0 || weekday === 6 ? -3 : 2);
      const visitors = Math.max(1, Math.round(base + random() * 6));
      for (let v = 0; v < visitors; v += 1) {
        const visitor = randomBytes(16).toString('hex');
        const device = random() < 0.42 ? 'mobile' : 'desktop';
        let t = midnight + (8 + random() * 15.5) * H;
        if (t > now) t = now - random() * Math.min(now - midnight, 6 * H);
        const views = 1 + Math.floor(random() * random() * 4);
        for (let k = 0; k < views; k += 1) {
          const [path, kind, slug] = k === 0 && random() < 0.6 ? pages[0] : pick(random, pages.map((p) => [p, p[3]]));
          const createdAt = new Date(Math.min(now, t + k * 4 * 60_000));
          const bucket = Math.floor(createdAt.getTime() / (30 * 60_000));
          const key = `${visitor}|${path}|${bucket}`;
          if (seen.has(key)) continue;
          seen.add(key);
          docs.push({
            path,
            kind,
            ...(slug ? { slug } : {}),
            visitor,
            day: kstDay(createdAt),
            bucket,
            referrer: k === 0 ? pick(random, referrers) : '',
            device,
            createdAt,
            __v: 0,
          });
        }
      }
    }
    await db.collection('pageviews').insertMany(docs);
    log(`방문 기록 ${docs.length}건 (최근 30일, 임의 생성)`);
  }

  // 5) 블로그 RSS (실제 티스토리에 접속할 수 없는 환경이면 예시 피드 사용)
  if (SAMPLE_RSS) {
    await db.collection('profiles').updateOne({ key: 'main' }, { $set: { 'links.rss': `http://127.0.0.1:${INBOX_PORT}/rss.xml` } });
  }
}

// ---------------------------------------------------------------- 실행

let mongod;
let app;

async function shutdown(code = 0) {
  ready = false;
  if (app && app.exitCode === null) app.kill('SIGTERM');
  await mongoose.disconnect().catch(() => {});
  await mongod?.stop().catch(() => {});
  smtp.close();
  inboxServer.close();
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function main() {
  for (const [port, label] of [
    [APP_PORT, '사이트'],
    [INBOX_PORT, '받은 알림함'],
    [SMTP_PORT, '데모 메일 서버'],
  ]) {
    if (!(await portFree(port))) throw new Error(`${port}번 포트를 다른 프로그램이 쓰고 있어요 (${label}). 그 프로그램을 끄고 다시 실행해주세요.`);
  }

  log('메모리 MongoDB 시작 (처음 실행이면 MongoDB 실행 파일을 내려받느라 1~2분 걸려요)');
  mongod = await MongoMemoryServer.create({ instance: { dbName: 'portfolio' } });
  const mongoUri = mongod.getUri('portfolio');

  await new Promise((resolve) => smtp.listen(SMTP_PORT, '127.0.0.1', resolve));
  await new Promise((resolve) => inboxServer.listen(INBOX_PORT, resolve));
  log(`받은 알림함: ${INBOX_URL}`);

  const env = {
    ...process.env,
    NODE_ENV: DEV ? 'development' : 'production',
    MONGODB_URI: mongoUri,
    AUTH_SECRET: randomBytes(32).toString('base64url'),
    RATE_LIMIT_SALT: randomBytes(16).toString('hex'),
    NEXT_PUBLIC_SITE_URL: APP_URL,
    DEMO_MODE: '1',
    // 알림: 데모 메일 서버 + 받은 알림함 웹훅 (.env.local의 실제 Gmail 설정은 쓰지 않음)
    GMAIL_USER: '',
    GMAIL_APP_PASSWORD: '',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(SMTP_PORT),
    SMTP_SECURE: 'false',
    SMTP_USER: '',
    SMTP_PASS: '',
    NOTIFY_EMAIL_TO: OWNER_EMAIL,
    NOTIFY_EMAIL_FROM: 'portfolio@example.com',
    NOTIFY_WEBHOOK_URL: `http://127.0.0.1:${INBOX_PORT}/webhook`,
    NEXT_TELEMETRY_DISABLED: '1',
  };

  if (DEV) {
    app = run(['dev', '-p', String(APP_PORT)], env, { wait: false });
  } else {
    if (!SKIP_BUILD) {
      log('빌드 중... (1~3분)');
      await run(['build'], env);
    }
    app = run(['start', '-p', String(APP_PORT)], env, { wait: false });
  }
  app.on('exit', (code) => {
    if (ready || code) {
      log(`사이트 서버가 종료됐어요 (코드 ${code})`);
      shutdown(code ?? 1);
    }
  });

  // 첫 요청 때 사이트가 lib/content.ts의 내용을 DB에 넣는다 → 그 위에 데모 데이터를 더한다
  await waitFor(`${APP_URL}/api/portfolio`);
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  for (let i = 0; i < 40 && !(await db.collection('metas').findOne({ key: 'seed' })); i += 1) {
    await new Promise((r) => setTimeout(r, 250));
  }
  await seedDemoData(db);

  ready = true;
  console.log(`
\x1b[32m✓ 데모 준비 완료\x1b[0m

  사이트          ${APP_URL}
  관리자 화면     ${APP_URL}/admin
                  아이디 ${DEMO_ADMIN.username} / 비밀번호 ${DEMO_ADMIN.password}
  받은 알림함     ${INBOX_URL}   (방명록 알림 메일 · 웹훅이 여기로 와요)
  예시 방명록 글의 수정 · 삭제 비밀번호: ${DEMO_ENTRY_PASSWORD}
  블로그 섹션     ${SAMPLE_RSS ? '예시 RSS 사용 중' : '실제 티스토리 RSS (인터넷 연결 필요)'}

  종료: Ctrl + C  (데모 DB 내용은 모두 사라져요)
`);
}

main().catch((err) => {
  console.error('\x1b[31m[demo] 실패:\x1b[0m', err instanceof Error ? err.message : err);
  shutdown(1);
});
