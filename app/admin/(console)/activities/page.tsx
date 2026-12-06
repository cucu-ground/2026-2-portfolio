import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminActivities, getAdminProjects } from '@/lib/admin/data';
import { deleteActivityAction } from '@/lib/admin/actions';
import { ACTIVITY_CATEGORIES } from '@/lib/categories';
import { ActivityForm } from '@/components/admin/ActivityForm';
import { SubmitButton } from '@/components/admin/SubmitButton';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '활동' };

const LABEL = Object.fromEntries(ACTIVITY_CATEGORIES.map((c) => [c.key, c.label]));

export default async function AdminActivitiesPage() {
  await requireAdmin();
  const [activities, projects] = await Promise.all([getAdminActivities(), getAdminProjects()]);
  const projectOptions = projects.map((p) => ({ slug: p.slug, title: p.title }));

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>활동</h1>
          <p className={styles.pageDesc}>홈 화면의 활동 요약과 /activity 페이지에 보이는 이력이에요.</p>
        </div>
      </div>

      <section className={styles.panel}>
        <h2 className={styles.sectionTitle}>새 활동 추가</h2>
        <ActivityForm projects={projectOptions} />
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>등록된 활동 ({activities.length})</h2>
        {activities.length === 0 ? (
          <p className={styles.empty}>아직 활동이 없어요.</p>
        ) : (
          <ul className={styles.entryList}>
            {activities.map((a) => (
              <li key={a.key} className={styles.entry}>
                <div className={styles.entryHead}>
                  <span className={styles.badge}>{LABEL[a.category]}</span>
                  <b>{a.title}</b>
                  <span>{a.period}</span>
                  {a.ongoing && <span className={`${styles.badge} ${styles.badgeOk}`}>진행 중</span>}
                  <form style={{ marginLeft: 'auto' }} action={deleteActivityAction.bind(null, a.key)}>
                    <SubmitButton
                      className={`btn ${styles.btnSmall} ${styles.btnDanger}`}
                      confirmMessage={`"${a.title}" 활동을 삭제할까요?`}
                    >
                      삭제
                    </SubmitButton>
                  </form>
                </div>
                <details className={styles.details}>
                  <summary>수정</summary>
                  <ActivityForm activity={a} projects={projectOptions} />
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
