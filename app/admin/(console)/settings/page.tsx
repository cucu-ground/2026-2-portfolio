import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin-auth';
import { getSettings } from '@/lib/settings';
import { getChannelStatus } from '@/lib/notify';
import { getNotificationLogs } from '@/lib/admin/data';
import { changePasswordAction, saveSettingsAction, sendTestNotificationAction } from '@/lib/admin/actions';
import { kstDateTime } from '@/lib/admin/format';
import { ActionForm } from '@/components/admin/ActionForm';
import { CheckboxField, TextField } from '@/components/admin/Fields';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '알림 · 계정' };

const CHANNEL = { email: '이메일', webhook: '웹훅' } as const;
const EVENT: Record<string, string> = { guestbook: '새 방명록', test: '테스트' };

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  const [settings, logs] = await Promise.all([getSettings(), getNotificationLogs(10)]);
  const channels = getChannelStatus();
  const hasChannel = Boolean(channels.email || channels.webhook);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>알림 · 계정</h1>
          <p className={styles.pageDesc}>새 방명록이 올라오면 이메일(Gmail 등)이나 Discord · Slack으로 바로 알려줘요.</p>
        </div>
      </div>

      <div className={styles.grid2}>
        <section className={styles.panel} aria-labelledby="notify-title">
          <h2 id="notify-title" className={styles.sectionTitle}>
            새 방명록 알림
          </h2>
          <ActionForm action={saveSettingsAction} compact>
            <CheckboxField
              name="notifyOnGuestbook"
              label="새 방명록이 등록되면 알림 보내기"
              defaultChecked={settings.notifyOnGuestbook}
            />
          </ActionForm>

          <h3 className={styles.sectionTitle} style={{ marginTop: 24, fontSize: 14 }}>
            연결된 채널
          </h3>
          <ul className={styles.meterList} style={{ fontSize: 14 }}>
            <li>
              <b>이메일</b> ·{' '}
              {channels.email ? (
                <>
                  <span className={`${styles.badge} ${styles.badgeOk}`}>연결됨</span> {channels.email.provider} →{' '}
                  {channels.email.to.join(', ')}
                </>
              ) : (
                <span className={styles.badge}>설정 안 됨</span>
              )}
            </li>
            <li>
              <b>웹훅</b> ·{' '}
              {channels.webhook ? (
                <>
                  <span className={`${styles.badge} ${styles.badgeOk}`}>연결됨</span> {channels.webhook.label}
                </>
              ) : (
                <span className={styles.badge}>설정 안 됨</span>
              )}
            </li>
          </ul>

          <div style={{ marginTop: 18 }}>
            <ActionForm action={sendTestNotificationAction} submitLabel="테스트 알림 보내기" compact />
          </div>
          {!settings.notifyOnGuestbook && hasChannel && (
            <p className={`${styles.notice} ${styles.noticeWarn}`} style={{ marginTop: 14 }}>
              알림이 꺼져 있어서 새 방명록 알림은 가지 않아요. (테스트 알림은 보낼 수 있어요)
            </p>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="pw-title">
          <h2 id="pw-title" className={styles.sectionTitle}>
            비밀번호 바꾸기
          </h2>
          <p className={styles.hint} style={{ marginBottom: 14 }}>
            {admin.username} 계정 · 바꾸면 다른 기기에서 로그인한 상태도 모두 풀려요.
          </p>
          <ActionForm action={changePasswordAction} submitLabel="비밀번호 바꾸기" resetOnSuccess>
            <TextField name="currentPassword" label="지금 비밀번호" type="password" autoComplete="current-password" required />
            <TextField
              name="newPassword"
              label="새 비밀번호"
              type="password"
              autoComplete="new-password"
              required
              hint="10자 이상"
            />
            <TextField name="confirmPassword" label="새 비밀번호 확인" type="password" autoComplete="new-password" required />
          </ActionForm>
        </section>
      </div>

      <section className={`${styles.section} ${styles.panel}`} aria-labelledby="log-title">
        <h2 id="log-title" className={styles.sectionTitle}>
          최근 발송 기록
        </h2>
        {logs.length === 0 ? (
          <p className={styles.empty}>아직 보낸 알림이 없어요.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">시각</th>
                  <th scope="col">종류</th>
                  <th scope="col">채널</th>
                  <th scope="col">결과</th>
                  <th scope="col">내용</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{kstDateTime(l.createdAt)}</td>
                    <td>{EVENT[l.event] ?? l.event}</td>
                    <td>{CHANNEL[l.channel]}</td>
                    <td>
                      {l.status === 'sent' ? (
                        <span className={`${styles.badge} ${styles.badgeOk}`}>✓ 보냄</span>
                      ) : (
                        <span className={`${styles.badge} ${styles.badgeWarn}`}>✕ 실패</span>
                      )}
                    </td>
                    <td className={styles.muted} style={{ wordBreak: 'break-all' }}>
                      {l.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
