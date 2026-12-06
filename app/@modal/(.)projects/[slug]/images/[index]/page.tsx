import { getProject } from '@/lib/portfolio';
import { ImageViewer } from '@/components/project/ImageViewer';
import { Modal } from '@/components/project/Modal';

type Props = { params: Promise<{ slug: string; index: string }> };

// 사이트 안에서 프로젝트 썸네일을 누르면 이 Intercepting Route가 현재 화면 위에 모달로 이미지를 띄운다.
// 주소는 /projects/<slug>/images/<n>으로 바뀌므로 그대로 공유할 수 있고, 새로고침하면 단독 페이지가 열린다.
export default async function ImageModal({ params }: Props) {
  const { slug, index } = await params;
  const project = await getProject(slug);
  const i = /^\d{1,3}$/.test(index) ? Number(index) : -1;
  if (!project || i < 0 || i >= project.images.length) return null;

  return (
    <Modal label={`${project.title} 화면 ${i + 1}`}>
      <ImageViewer slug={project.slug} title={project.title} images={project.images} index={i} inModal />
    </Modal>
  );
}
