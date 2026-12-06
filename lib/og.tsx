import 'server-only';
// 링크 미리보기 이미지(OG 이미지) 공통 디자인
// ImageResponse(Satori)는 TTF/OTF만 읽고 용량 제한(500KB)이 있어서,
// 한글 폰트 전체 대신 이미지에 들어가는 글자만 담은 부분 폰트를 Google Fonts에서 받아 쓴다.

import type { ReactNode } from 'react';

export const OG_SIZE = { width: 1200, height: 630 };

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: 'normal' };

async function loadFont(text: string, weight: 400 | 700): Promise<OgFont | null> {
  try {
    const url = `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@${weight}&text=${encodeURIComponent(text)}`;
    // 브라우저가 아닌 요청에는 Google Fonts가 TTF 주소를 준다 (같은 글자 조합은 데이터 캐시에 하루 보관)
    const css = await (await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(4000) })).text();
    const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!src) return null;
    const res = await fetch(src, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return { name: 'Noto Sans KR', data: await res.arrayBuffer(), weight, style: 'normal' };
  } catch {
    // 폰트를 못 받으면 기본 글꼴로 그린다 (영문 · 숫자는 정상, 한글은 빈칸으로 보일 수 있음)
    return null;
  }
}

export async function loadOgFonts(boldText: string, regularText: string) {
  const fonts = await Promise.all([loadFont(boldText, 700), loadFont(regularText || ' ', 400)]);
  return fonts.filter((f): f is OgFont => f !== null);
}

// 다크 터미널 느낌의 공통 틀
// footer: [왼쪽 글자, 오른쪽 글자] (satori는 span을 글자로 이어 붙이므로 칸마다 div로 그린다)
export function OgFrame({ kicker, children, footer }: { kicker: string; children: ReactNode; footer: [string, string] }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: '#0e0f11',
        color: '#ececea',
        fontFamily: '"Noto Sans KR"',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <div style={{ width: 14, height: 14, borderRadius: 7, background: '#f08a7e' }} />
          <div style={{ width: 14, height: 14, borderRadius: 7, background: '#e5c07b' }} />
          <div style={{ width: 14, height: 14, borderRadius: 7, background: '#74c98b' }} />
        </div>
        <div style={{ fontSize: 26, color: '#7fb2f0' }}>{kicker}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>{children}</div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 26,
          color: '#8b919b',
          borderTop: '2px solid #24272c',
          paddingTop: 28,
        }}
      >
        <div style={{ display: 'flex' }}>{footer[0]}</div>
        <div style={{ display: 'flex' }}>{footer[1]}</div>
      </div>
    </div>
  );
}
