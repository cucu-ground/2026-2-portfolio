import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin-auth';
import { ProjectForm } from '@/components/admin/ProjectForm';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '새 프로젝트' };

export default async function NewProjectPage() {
  await requireAdmin();
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/admin/projects" className={styles.hint}>
            ← 프로젝트 목록
          </Link>
          <h1 className={styles.pageTitle}>새 프로젝트</h1>
          <p className={styles.pageDesc}>만든 뒤에 이미지를 올릴 수 있어요.</p>
        </div>
      </div>
      <ProjectForm />
    </>
  );
}
