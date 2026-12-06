'use client';

import { useEffect } from 'react';
import styles from '@/components/admin/admin.module.css';

export default function AdminError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className={styles.panel} role="alert">
      <h1 className={styles.pageTitle}>화면을 불러오지 못했어요</h1>
      <p className={styles.pageDesc}>데이터베이스 연결이 잠시 끊겼을 수 있어요. 다시 시도해주세요.</p>
      {error.digest && <p className={styles.hint}>오류 코드: {error.digest}</p>}
      <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => retry()}>
        다시 시도
      </button>
    </div>
  );
}
