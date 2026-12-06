import Link from 'next/link';
import type { ProjectWithStats } from '@/lib/types';
import { SectionHead } from '../SectionHead';
import { Reveal } from '../Reveal';
import { LikeButton } from '../LikeButton';
import { ProjectGallery } from '../project/ProjectGallery';
import { ArrowRight } from '../icons';
import styles from './home.module.css';

// 번호 · 태그 / 제목 · 설명 · 결과 · 화면. 제목과 '자세히 보기'는 상세 페이지로, 화면은 모달로 열린다.
export function ProjectsSection({
  projects,
  likedSlugs,
  likesEnabled,
}: {
  projects: ProjectWithStats[];
  likedSlugs: string[];
  likesEnabled: boolean;
}) {
  return (
    <section id="projects" className="section">
      <div className="container">
        <SectionHead index="03" title="Projects." />
        <div className={styles.projects}>
          {projects.map((p, i) => (
            <Reveal as="article" key={p.slug} id={`project-${p.slug}`} className={styles.project}>
              <div className={styles.projLeft}>
                <p className={styles.projNum}>{String(i + 1).padStart(2, '0')}</p>
                <ul className={styles.projTags} aria-label="사용 기술">
                  {p.tags.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className={styles.projTitle}>
                  <Link href={`/projects/${p.slug}`}>{p.title}</Link>
                </h3>
                <p className={styles.projDesc}>{p.description}</p>
                <ul className={styles.projResults}>
                  {p.results.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                {p.images.length > 0 && (
                  <ProjectGallery slug={p.slug} images={p.images} className={styles.projShots} />
                )}
                <div className={styles.projActions}>
                  <LikeButton
                    slug={p.slug}
                    initialLikes={p.likes}
                    initialLiked={likedSlugs.includes(p.slug)}
                    disabled={!likesEnabled}
                  />
                  <Link href={`/projects/${p.slug}`} className="more-link">
                    자세히 보기 <ArrowRight />
                  </Link>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
