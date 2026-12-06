import Image from 'next/image';
import Link from 'next/link';
import type { ProjectImage } from '@/lib/types';
import { imageHref } from './ImageViewer';

// 프로젝트 화면 썸네일. 누르면 같은 화면 위에 모달로 크게 열린다(주소도 바뀌어서 공유 가능).
export function ProjectGallery({
  slug,
  images,
  className,
}: {
  slug: string;
  images: ProjectImage[];
  className: string;
}) {
  return (
    <div className={className}>
      {images.map((img, i) => (
        <Link key={img.src} href={imageHref(slug, i)} scroll={false} aria-label={`이미지 크게 보기: ${img.alt}`}>
          <Image src={img.src} alt={img.alt} width={img.width} height={img.height} sizes="(max-width: 640px) 100vw, 420px" />
        </Link>
      ))}
    </div>
  );
}
