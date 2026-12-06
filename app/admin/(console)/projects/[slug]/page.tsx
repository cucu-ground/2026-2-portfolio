import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminProject } from '@/lib/admin/data';
import {
  deleteProjectAction,
  deleteProjectImageAction,
  moveProjectImageAction,
  updateImageAltAction,
  uploadProjectImageAction,
} from '@/lib/admin/actions';
import { SLUG_RE } from '@/lib/validation';
import { ActionForm } from '@/components/admin/ActionForm';
import { FileField, TextField } from '@/components/admin/Fields';
import { ProjectForm } from '@/components/admin/ProjectForm';
import { SubmitButton } from '@/components/admin/SubmitButton';
import styles from '@/components/admin/admin.module.css';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `프로젝트 수정 · ${slug}` };
}

export default async function EditProjectPage({ params }: Props) {
  await requireAdmin();
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();
  const project = await getAdminProject(slug);
  if (!project) notFound();

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/admin/projects" className={styles.hint}>
            ← 프로젝트 목록
          </Link>
          <h1 className={styles.pageTitle}>{project.title}</h1>
          <p className={styles.pageDesc}>
            {project.published ? (
              <Link href={`/projects/${project.slug}`} target="_blank" rel="noopener">
                사이트에서 보기 ↗
              </Link>
            ) : (
              '비공개 상태라 사이트에 보이지 않아요.'
            )}
          </p>
        </div>
      </div>

      <ProjectForm project={project} />

      <section className={styles.section} aria-labelledby="images-title">
        <h2 id="images-title" className={styles.sectionTitle}>
          이미지 ({project.images.length})
        </h2>
        <p className={styles.hint} style={{ marginBottom: 12 }}>
          첫 번째 이미지가 홈 화면 카드에 크게 보여요. 상세 페이지에서는 모두 보이고, 누르면 크게 볼 수 있어요.
        </p>

        {project.images.length > 0 && (
          <ul className={styles.thumbs}>
            {project.images.map((img, i) => (
              <li key={img.src} className={styles.thumb}>
                <Image src={img.src} alt={img.alt} width={img.width} height={img.height} sizes="120px" />
                <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                  <ActionForm action={updateImageAltAction.bind(null, project.slug, img.src)} submitLabel="설명 저장" compact>
                    <TextField name="alt" label={`${i + 1}번 이미지 설명`} required maxLength={200} defaultValue={img.alt} />
                  </ActionForm>
                  <p className={styles.hint}>
                    {img.width}×{img.height} · 본문에 넣기: <code className={styles.code}>![{img.alt}]({img.src})</code>
                  </p>
                </div>
                <div className={styles.actions}>
                  <form action={moveProjectImageAction.bind(null, project.slug, img.src, 'up')}>
                    <SubmitButton className={styles.iconBtn} label={`${i + 1}번 이미지 앞으로`}>
                      ↑
                    </SubmitButton>
                  </form>
                  <form action={moveProjectImageAction.bind(null, project.slug, img.src, 'down')}>
                    <SubmitButton className={styles.iconBtn} label={`${i + 1}번 이미지 뒤로`}>
                      ↓
                    </SubmitButton>
                  </form>
                  <form action={deleteProjectImageAction.bind(null, project.slug, img.src)}>
                    <SubmitButton
                      className={`btn ${styles.btnSmall} ${styles.btnDanger}`}
                      confirmMessage="이 이미지를 삭제할까요?"
                    >
                      삭제
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className={styles.panel} style={{ marginTop: 16 }}>
          <h3 className={styles.sectionTitle}>이미지 올리기</h3>
          <ActionForm action={uploadProjectImageAction.bind(null, project.slug)} submitLabel="올리기" resetOnSuccess>
            <div className={styles.formRow}>
              <FileField
                name="image"
                label="이미지 파일"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hint="PNG · JPG · WEBP · GIF, 4MB 이하"
              />
              <TextField
                name="alt"
                label="이미지 설명"
                required
                maxLength={200}
                hint="화면을 볼 수 없는 방문자에게 읽어주는 설명이에요. (예: 게시판 글쓰기 화면)"
              />
            </div>
          </ActionForm>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="danger-title">
        <h2 id="danger-title" className={styles.sectionTitle}>
          프로젝트 삭제
        </h2>
        <div className={styles.panel}>
          <p className={styles.hint} style={{ marginBottom: 12 }}>
            이미지와 좋아요 수도 함께 지워지고, 이 프로젝트에 연결된 활동은 연결만 풀려요. 되돌릴 수 없어요.
          </p>
          <form action={deleteProjectAction.bind(null, project.slug)}>
            <SubmitButton
              className={`btn ${styles.btnDanger}`}
              confirmMessage={`"${project.title}" 프로젝트를 삭제할까요? 되돌릴 수 없어요.`}
              pendingText="삭제 중..."
            >
              이 프로젝트 삭제
            </SubmitButton>
          </form>
        </div>
      </section>
    </>
  );
}
