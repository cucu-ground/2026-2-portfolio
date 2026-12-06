import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/admin-auth';
import { getGuestbookCounts } from '@/lib/guestbook';
import { logoutAction } from '@/lib/admin/auth-actions';
import { AdminNav } from '@/components/admin/AdminNav';
import { ThemeToggle } from '@/components/ThemeToggle';
import styles from '@/components/admin/admin.module.css';

// 관리자 화면 공통 틀. 각 페이지에서도 requireAdmin()을 다시 부른다
// (레이아웃은 페이지 이동 때 다시 실행되지 않을 수 있으므로 페이지마다 확인한다).
export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const counts = await getGuestbookCounts();

  return (
    <div className={styles.shell}>
      <aside className={styles.side}>
        <Link href="/admin" className={styles.brand}>
          cucu<small>admin</small>
        </Link>
        <AdminNav unseen={counts.unseen} />
        <div className={styles.sideFoot}>
          <span title={admin.username}>{admin.name}</span>
          <Link href="/" target="_blank" rel="noopener">
            사이트 보기 ↗
          </Link>
          <form action={logoutAction}>
            <button type="submit" className={styles.linkBtn}>
              로그아웃
            </button>
          </form>
          <ThemeToggle className={styles.iconBtn} />
        </div>
      </aside>
      <main id="main" className={styles.main}>
        {process.env.DEMO_MODE === '1' && (
          <p className={styles.notice} style={{ marginBottom: 24 }}>
            체험용 데모 환경이에요 (<code className={styles.code}>npm run demo</code>). 방문 통계 · 좋아요 · 방명록 일부는
            화면 확인용으로 임의로 만든 데이터이고, 데모를 끄면 모두 사라져요.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
