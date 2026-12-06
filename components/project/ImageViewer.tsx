import Image from 'next/image';
import Link from 'next/link';
import type { ProjectImage } from '@/lib/types';
import { ArrowLeft, ArrowRight, ArrowUpRight } from '../icons';
import { ImageKeyNav } from './ImageKeyNav';
import styles from './project.module.css';

export const imageHref = (slug: string, index: number) => `/projects/${slug}/images/${index}`;

// 프로젝트 이미지 한 장 크게 보기 (모달 · 단독 페이지에서 같이 쓴다)
export function ImageViewer({
  slug,
  title,
  images,
  index,
  inModal = false,
}: {
  slug: string;
  title: string;
  images: ProjectImage[];
  index: number;
  inModal?: boolean;
}) {
  const image = images[index];
  const prev = index > 0 ? imageHref(slug, index - 1) : null;
  const next = index < images.length - 1 ? imageHref(slug, index + 1) : null;

  return (
    <figure className={`${styles.viewer} ${inModal ? styles.viewerModal : ''}`}>
      <div className={styles.viewerFrame}>
        <Image
          src={image.src}
          alt={image.alt}
          width={image.width}
          height={image.height}
          sizes="(max-width: 1200px) 100vw, 1200px"
          className={styles.viewerImage}
          priority
        />
      </div>
      <figcaption className={styles.viewerBar}>
        <div className={styles.viewerInfo}>
          <span className="kicker">
            {title} · {index + 1} / {images.length}
          </span>
          {image.alt && <p className={styles.viewerAlt}>{image.alt}</p>}
        </div>
        <nav className={styles.viewerNav} aria-label="이미지 이동">
          {prev ? (
            <Link href={prev} replace scroll={false} className="btn" aria-label="이전 이미지">
              <ArrowLeft />
            </Link>
          ) : (
            <span className="btn" aria-hidden style={{ opacity: 0.35 }}>
              <ArrowLeft />
            </span>
          )}
          {next ? (
            <Link href={next} replace scroll={false} className="btn" aria-label="다음 이미지">
              <ArrowRight />
            </Link>
          ) : (
            <span className="btn" aria-hidden style={{ opacity: 0.35 }}>
              <ArrowRight />
            </span>
          )}
          <a href={image.src} target="_blank" rel="noopener noreferrer" className="btn">
            원본 <ArrowUpRight />
          </a>
        </nav>
      </figcaption>
      <ImageKeyNav prevHref={prev} nextHref={next} />
    </figure>
  );
}
