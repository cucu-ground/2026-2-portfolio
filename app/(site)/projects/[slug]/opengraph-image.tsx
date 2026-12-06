import { ImageResponse } from 'next/og';
import { getProfile, getProjects } from '@/lib/portfolio';
import { OG_SIZE, OgFrame, loadOgFonts } from '@/lib/og';

export const alt = '프로젝트 소개 이미지';
export const size = OG_SIZE;
export const contentType = 'image/png';

// 프로젝트별 링크 미리보기 이미지: 번호 · 제목 · 기술 태그
export default async function ProjectOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [projects, profile] = await Promise.all([getProjects(), getProfile()]);
  const index = projects.findIndex((p) => p.slug === slug);
  const project = projects[index];

  const title = project?.title ?? '프로젝트를 찾을 수 없어요';
  const tags = (project?.tags ?? []).slice(0, 5);
  const num = index >= 0 ? `PROJECT ${String(index + 1).padStart(2, '0')}` : 'PROJECT';
  const footer = `${profile.handle} · ${profile.tagline}`;
  const fonts = await loadOgFonts(title + num, tags.join('') + footer + 'cucu portfolio');

  return new ImageResponse(
    (
      <OgFrame kicker={num} footer={[footer, 'cucu portfolio']}>
        <div style={{ fontSize: title.length > 24 ? 64 : 76, fontWeight: 700, lineHeight: 1.3, letterSpacing: '-0.02em' }}>
          {title}
        </div>
        {tags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 36 }}>
            {tags.map((t) => (
              <div
                key={t}
                style={{
                  fontSize: 28,
                  padding: '8px 20px',
                  borderRadius: 10,
                  border: '2px solid #3d4148',
                  color: '#c9c8c3',
                }}
              >
                {t}
              </div>
            ))}
          </div>
        )}
      </OgFrame>
    ),
    { ...size, fonts },
  );
}
