import styles from '@/components/admin/admin.module.css';

export default function AdminLoading() {
  return (
    <p className={styles.muted} role="status" style={{ fontSize: 14 }}>
      불러오는 중...
    </p>
  );
}
