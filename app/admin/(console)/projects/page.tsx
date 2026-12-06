import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminProjects } from '@/lib/admin/data';
import { moveProjectAction } from '@/lib/admin/actions';
import { getTrafficStats } from '@/lib/stats';
import { formatNumber } from '@/lib/admin/format';
import { SubmitButton } from '@/components/admin/SubmitButton';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '프로젝트' };

export default async function AdminProjectsPage() {
  await requireAdmin();
  const [projects, stats] = await Promise.all([getAdminProjects(), getTrafficStats(30)]);
  const reactions = new Map(stats.projects.map((p) => [p.key, p]));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>프로젝트</h1>
          <p className={styles.pageDesc}>순서는 홈 화면에 보이는 순서예요. 화살표로 바꿀 수 있어요.</p>
        </div>
        <Link href="/admin/projects/new" className="btn btn-primary">
          새 프로젝트
        </Link>
      </div>

      {projects.length === 0 ? (
        <p className={styles.empty}>아직 프로젝트가 없어요.</p>
      ) : (
        <div className={`${styles.panel} ${styles.tableWrap}`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">순서</th>
                <th scope="col">제목</th>
                <th scope="col">상태</th>
                <th scope="col" className={styles.num}>
                  이미지
                </th>
                <th scope="col" className={styles.num}>
                  30일 조회
                </th>
                <th scope="col" className={styles.num}>
                  좋아요
                </th>
                <th scope="col">
                  <span className="sr-only">사이트에서 보기</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p, i) => (
                <tr key={p.slug}>
                  <td>
                    <div className={styles.actions}>
                      <form action={moveProjectAction.bind(null, p.slug, 'up')}>
                        <SubmitButton className={styles.iconBtn} label={`${p.title} 위로`}>
                          ↑
                        </SubmitButton>
                      </form>
                      <form action={moveProjectAction.bind(null, p.slug, 'down')}>
                        <SubmitButton className={styles.iconBtn} label={`${p.title} 아래로`}>
                          ↓
                        </SubmitButton>
                      </form>
                      <span className={styles.muted} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                  </td>
                  <td>
                    <Link href={`/admin/projects/${p.slug}`}>
                      <b>{p.title}</b>
                    </Link>
                    <br />
                    <span className={styles.code}>/projects/{p.slug}</span>
                  </td>
                  <td>
                    {p.published ? (
                      <span className={`${styles.badge} ${styles.badgeOk}`}>공개</span>
                    ) : (
                      <span className={styles.badge}>비공개</span>
                    )}
                  </td>
                  <td className={styles.num}>{p.images.length}</td>
                  <td className={styles.num}>{formatNumber(reactions.get(p.slug)?.views ?? 0)}</td>
                  <td className={styles.num}>{formatNumber(reactions.get(p.slug)?.likes ?? 0)}</td>
                  <td>
                    {p.published && (
                      <Link href={`/projects/${p.slug}`} target="_blank" rel="noopener" className={styles.hint}>
                        보기 ↗
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
