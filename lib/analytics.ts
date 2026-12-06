import 'server-only';
// 방문 기록 (쿠키 없이, 개인을 알아볼 수 없는 방식으로)

import { createHash } from 'node:crypto';
import { connectDB } from './mongodb';
import { hashSalt } from './rate-limit';
import { PageViewModel } from '@/models/PageView';
import { ProjectModel } from '@/models/Project';

export type TrackedPage =
  | { kind: 'home' | 'activity' | 'guestbook'; path: string; slug?: undefined }
  | { kind: 'project'; path: string; slug: string };

// 기록하는 페이지만 (관리자 화면, API, 없는 주소는 기록하지 않음)
export function classifyPath(raw: string): TrackedPage | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.length > 200) return null;
  const path = raw.split(/[?#]/)[0];
  if (path === '/') return { kind: 'home', path };
  if (path === '/activity') return { kind: 'activity', path };
  if (path === '/guestbook') return { kind: 'guestbook', path };
  const m = /^\/projects\/([a-z0-9-]{1,64})$/.exec(path);
  if (m) return { kind: 'project', path, slug: m[1] };
  return null;
}

// 검색엔진 · 링크 미리보기 봇 · 자동화 도구는 세지 않는다 (카카오톡 앱 안 브라우저는 사람이므로 셈)
const BOT_UA =
  /bot|crawl|spider|slurp|facebookexternalhit|kakaotalk-scrap|embedly|preview|headless|lighthouse|pagespeed|curl|wget|python|httpclient|axios|node-fetch|go-http|java\/|okhttp/i;

export const isBot = (ua: string) => !ua || BOT_UA.test(ua);

// 한국 시간 기준 날짜 'YYYY-MM-DD'
export function kstDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    date,
  );
}

const BUCKET_MS = 30 * 60 * 1000;

function referrerHost(referrer: string, ownHost: string) {
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    const host = url.hostname.replace(/^www\./, '').toLowerCase().slice(0, 100);
    return host === ownHost.replace(/:\d+$/, '').replace(/^www\./, '') ? '' : host;
  } catch {
    return '';
  }
}

export async function recordPageView(input: {
  page: TrackedPage;
  ip: string;
  userAgent: string;
  referrer: string;
  host: string;
}) {
  await connectDB();
  if (input.page.kind === 'project') {
    // 없는 프로젝트 · 비공개 프로젝트 주소는 기록하지 않는다.
    const exists = await ProjectModel.exists({ slug: input.page.slug, published: { $ne: false } });
    if (!exists) return;
  }

  const now = new Date();
  const day = kstDay(now);
  // 날마다 바뀌는 값과 섞어서 해시: 같은 날 같은 사람인지만 알 수 있고, 날이 바뀌면 이어서 추적할 수 없다.
  const visitor = createHash('sha256')
    .update(`${hashSalt()}|${day}|${input.ip}|${input.userAgent}`)
    .digest('hex')
    .slice(0, 32);
  const bucket = Math.floor(now.getTime() / BUCKET_MS);

  // 같은 방문자가 30분 안에 같은 페이지를 다시 열면(새로고침 등) 한 번으로 센다.
  await PageViewModel.updateOne(
    { visitor, path: input.page.path, bucket },
    {
      $setOnInsert: {
        kind: input.page.kind,
        ...(input.page.slug ? { slug: input.page.slug } : {}),
        day,
        referrer: referrerHost(input.referrer, input.host),
        device: /Mobi|Android|iPhone|iPad|iPod/i.test(input.userAgent) ? 'mobile' : 'desktop',
        createdAt: now,
      },
    },
    { upsert: true },
  );
}
