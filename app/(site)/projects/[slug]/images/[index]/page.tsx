import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject } from '@/lib/portfolio';
import { ImageViewer } from '@/components/project/ImageViewer';
import { ArrowLeft } from '@/components/icons';

type Props = { params: Promise<{ slug: string; index: string }> };

async function loadImage(params: Props['params']) {
  const { slug, index } = await params;
  const project = await getProject(slug);
  const i = /^\d{1,3}$/.test(index) ? Number(index) : -1;
  if (!project || i < 0 || i >= project.images.length) return null;
  return { project, index: i };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await loadImage(params);
  if (!found) return { title: '이미지를 찾을 수 없음' };
  return {
    title: `${found.project.title} 화면 ${found.index + 1}`,
    description: found.project.images[found.index].alt,
    alternates: { canonical: `/projects/${found.project.slug}/images/${found.index}` },
  };
}

// 이미지 주소로 바로 들어오거나 새로고침했을 때 보이는 단독 페이지
// (사이트 안에서 썸네일을 누르면 app/@modal의 Intercepting Route가 대신 모달로 보여준다)
export default async function ProjectImagePage({ params }: Props) {
  const found = await loadImage(params);
  if (!found) notFound();
  const { project, index } = found;

  return (
    <div className="container" style={{ padding: 'calc(var(--header-h) + 48px) var(--gutter) 96px' }}>
      <Link href={`/projects/${project.slug}`} className="back-link">
        <ArrowLeft size={14} /> {project.title}
      </Link>
      <h1 className="sr-only">
        {project.title} 화면 {index + 1}
      </h1>
      <ImageViewer slug={project.slug} title={project.title} images={project.images} index={index} />
    </div>
  );
}
