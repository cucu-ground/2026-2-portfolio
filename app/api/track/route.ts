import { after } from 'next/server';
import { classifyPath, isBot, recordPageView } from '@/lib/analytics';
import { hasMongoUri } from '@/lib/mongodb';

const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?authjs\.session-token(?:\.\d+)?=/;

// POST /api/track — 페이지 방문 기록 (components/PageViewTracker.tsx가 navigator.sendBeacon으로 보냄)
export async function POST(request: Request) {
  // 다른 사이트에서 보낸 요청으로 숫자를 부풀리지 못하게 같은 출처만 받는다.
  const host = request.headers.get('host') ?? '';
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if ((origin && safeHost(origin) !== host) || (fetchSite && fetchSite !== 'same-origin')) {
    return new Response(null, { status: 403 });
  }

  const raw = await request.text();
  if (raw.length > 2000) return new Response(null, { status: 413 });

  let body: { path?: unknown; referrer?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }

  const page = classifyPath(typeof body.path === 'string' ? body.path : '');
  const userAgent = request.headers.get('user-agent') ?? '';
  const isOwner = SESSION_COOKIE.test(request.headers.get('cookie') ?? '');

  // 기록하지 않는 경우: DB 없음, 기록 대상이 아닌 페이지, 봇, 로그인한 관리자 본인
  if (!hasMongoUri() || !page || isBot(userAgent) || isOwner) {
    return new Response(null, { status: 204 });
  }

  const ip = (request.headers.get('x-forwarded-for')?.split(',')[0] ?? request.headers.get('x-real-ip') ?? 'unknown').trim();
  const referrer = typeof body.referrer === 'string' ? body.referrer.slice(0, 500) : '';

  // 응답을 먼저 보내고 기록은 그 뒤에 한다 (방문자 화면이 기다리지 않게)
  after(async () => {
    try {
      await recordPageView({ page, ip, userAgent, referrer, host });
    } catch (err) {
      // 같은 방문이 동시에 두 번 들어오면 unique 인덱스 때문에 하나가 실패한다: 이미 기록됐으므로 무시
      if ((err as { code?: number }).code !== 11000) console.error('[track]', err);
    }
  });

  return new Response(null, { status: 204 });
}

function safeHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}
