import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDataSource, getProject, getProjects } from '@/lib/portfolio';
import { readLikedSlugs } from '@/lib/likes';
import { isHttpUrl } from '@/lib/validation';
import { LikeButton } from '@/components/LikeButton';
import { Markdown } from '@/components/Markdown';
import { ProjectGallery } from '@/components/project/ProjectGallery';
import { ArrowLeft, ArrowUpRight } from '@/components/icons';
import styles from '@/components/project/project.module.css';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProject(slug);
  if (!project) return { title: '프로젝트를 찾을 수 없음' };
  return {
    title: project.title,
    description: project.description,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: { type: 'article', title: project.title, description: project.description },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const [projects, likedSlugs, source] = await Promise.all([getProjects(), readLikedSlugs(), getDataSource()]);
  const index = projects.findIndex((p) => p.slug === slug);
  if (index === -1) notFound();

  const project = projects[index];
  const prev = projects[index - 1];
  const next = projects[index + 1];
  const links = project.links.filter((l) => l.label && isHttpUrl(l.url));
  const meta = [
    { label: '기간', value: project.period },
    { label: '역할', value: project.role },
  ].filter((m) => m.value);

  return (
    <article>
      <header className={styles.head}>
        <div className="container">
          <Link href="/#projects" className="back-link">
            <ArrowLeft size={14} /> projects
          </Link>
          <div className={styles.headTop}>
            <span className={styles.num}>{String(index + 1).padStart(2, '0')}</span>
            <ul className="tags" aria-label="사용 기술">
              {project.tags.map((t) => (
                <li key={t} className="tag">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <h1 className={styles.title}>{project.title}</h1>
          {meta.length > 0 && (
            <dl className={styles.meta}>
              {meta.map((m) => (
                <div key={m.label}>
                  <dt>{m.label}</dt>
                  <dd>{m.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {project.description && <p className={styles.lead}>{project.description}</p>}
          {links.length > 0 && (
            <div className={styles.links}>
              {links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="btn">
                  {l.label} <ArrowUpRight />
                </a>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className={`container ${styles.body}`}>
        {project.results.length > 0 && (
          <section className={styles.block} aria-labelledby="results-title">
            <h2 id="results-title">결과</h2>
            <ul className={styles.results}>
              {project.results.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </section>
        )}

        {project.body && (
          <section className={styles.block} aria-labelledby="body-title">
            <h2 id="body-title">상세 내용</h2>
            <Markdown>{project.body}</Markdown>
          </section>
        )}

        {project.images.length > 0 && (
          <section className={styles.block} aria-labelledby="shots-title">
            <h2 id="shots-title">화면 ({project.images.length})</h2>
            <ProjectGallery slug={project.slug} images={project.images} className={styles.shots} />
          </section>
        )}

        <div className={styles.footer}>
          <LikeButton
            slug={project.slug}
            initialLikes={project.likes}
            initialLiked={likedSlugs.includes(project.slug)}
            disabled={source !== 'mongodb'}
          />
          <Link href="/#projects" className="more-link">
            전체 프로젝트
          </Link>
        </div>
      </div>

      {(prev || next) && (
        <nav className={`container ${styles.pager}`} aria-label="다른 프로젝트">
          {prev && (
            <Link href={`/projects/${prev.slug}`}>
              <span>← 이전 프로젝트</span>
              <b>{prev.title}</b>
            </Link>
          )}
          {next && (
            <Link href={`/projects/${next.slug}`} className={styles.pagerNext}>
              <span>다음 프로젝트 →</span>
              <b>{next.title}</b>
            </Link>
          )}
        </nav>
      )}
    </article>
  );
}
