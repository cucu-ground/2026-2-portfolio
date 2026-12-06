import { ImageResponse } from 'next/og';
import { getProfile } from '@/lib/portfolio';
import { OG_SIZE, OgFrame, loadOgFonts } from '@/lib/og';

export const alt = 'cucu 포트폴리오';
export const size = OG_SIZE;
export const contentType = 'image/png';

// 사이트 기본 링크 미리보기 이미지 (카카오톡 · 슬랙 · SNS에 주소를 붙여넣을 때 보이는 썸네일)
export default async function OpengraphImage() {
  const profile = await getProfile();
  const lines = [...profile.headline, `${profile.headlineEm}${profile.headlineTail}`];
  const sub = `${profile.tagline} · ${profile.handle}`;
  const fonts = await loadOgFonts(lines.join('') + 'cucu', `${sub}portfolio`);

  return new ImageResponse(
    (
      <OgFrame kicker="C:\cucu\portfolio>" footer={[sub, 'portfolio']}>
        {lines.map((line, i) => (
          <div
            key={line}
            style={{
              fontSize: 76,
              fontWeight: 700,
              lineHeight: 1.25,
              letterSpacing: '-0.02em',
              color: i === lines.length - 1 ? '#7fb2f0' : '#ececea',
            }}
          >
            {line}
          </div>
        ))}
      </OgFrame>
    ),
    { ...size, fonts },
  );
}
