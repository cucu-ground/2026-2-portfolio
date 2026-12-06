import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAdmin } from '@/lib/admin-auth';
import { hasMongoUri } from '@/lib/mongodb';
import { LoginForm } from '@/components/admin/LoginForm';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '로그인' };

type Props = { searchParams: Promise<{ next?: string | string[]; changed?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next, changed } = await searchParams;
  const nextPath = typeof next === 'string' && /^\/admin(?:[/?#]|$)/.test(next) ? next : '/admin';

  // 이미 로그인했으면 바로 관리자 화면으로
  if (await getAdmin()) redirect(nextPath);

  return (
    <main id="main" className={styles.loginWrap}>
      <div className={styles.loginCard}>
        <div>
          <p className={styles.brand} style={{ padding: 0 }}>
            cucu<small>admin</small>
          </p>
          <h1 className={styles.pageTitle} style={{ marginTop: 12 }}>
            관리자 로그인
          </h1>
        </div>
        {changed === '1' && (
          <p className={styles.notice} role="status">
            비밀번호를 바꿨어요. 새 비밀번호로 다시 로그인해주세요.
          </p>
        )}
        {!hasMongoUri() && (
          <p className={`${styles.notice} ${styles.noticeWarn}`}>
            MONGODB_URI가 설정되지 않아 로그인할 수 없어요. README의 관리자 설정 안내를 확인해주세요.
          </p>
        )}
        <LoginForm next={nextPath} />
        <p className={styles.hint}>
          계정은 서버에서 <code className={styles.code}>npm run create-admin</code>으로만 만들 수 있어요.
        </p>
        <Link href="/" className={styles.linkBtn}>
          ← 사이트로 돌아가기
        </Link>
      </div>
    </main>
  );
}
