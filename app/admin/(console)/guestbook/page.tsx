import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminGuestbook, type AdminGuestbookFilter } from '@/lib/guestbook';
import {
  deleteGuestbookEntryAdminAction,
  deleteReplyAction,
  markGuestbookSeenAction,
  saveReplyAction,
  setGuestbookHiddenAction,
} from '@/lib/admin/actions';
import { REPLY_MAX } from '@/lib/limits';
import { kstDateTime } from '@/lib/admin/format';
import { ActionForm } from '@/components/admin/ActionForm';
import { TextArea } from '@/components/admin/Fields';
import { SubmitButton } from '@/components/admin/SubmitButton';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '방명록' };

type Props = { searchParams: Promise<{ filter?: string; page?: string }> };

const FILTERS: { value: AdminGuestbookFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'new', label: '확인 안 함' },
  { value: 'hidden', label: '숨김' },
];

const href = (filter: AdminGuestbookFilter, page = 1) =>
  `/admin/guestbook?${new URLSearchParams({ ...(filter !== 'all' ? { filter } : {}), ...(page > 1 ? { page: String(page) } : {}) })}`;

export default async function AdminGuestbookPage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const filter: AdminGuestbookFilter = params.filter === 'new' || params.filter === 'hidden' ? params.filter : 'all';
  const requested = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? '1', 10) || 1));
  const { entries, pages, counts, total } = await getAdminGuestbook(filter, requested);
  // 마지막 페이지의 글을 지워서 페이지가 줄어든 경우
  if (requested > pages) redirect(href(filter, pages));
  const page = requested;
  const countOf = { all: counts.all, new: counts.unseen, hidden: counts.hidden };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>방명록</h1>
          <p className={styles.pageDesc}>숨긴 글은 사이트에 보이지 않아요. 답글은 글 아래에 &lsquo;주인장&rsquo; 표시와 함께 보여요.</p>
        </div>
        {counts.unseen > 0 && (
          <form action={markGuestbookSeenAction.bind(null, undefined)}>
            <SubmitButton className={`btn ${styles.btnSmall}`} pendingText="처리 중...">
              모두 확인함으로 표시 ({counts.unseen})
            </SubmitButton>
          </form>
        )}
      </div>

      <nav className={styles.tabs} aria-label="방명록 필터">
        {FILTERS.map((f) => (
          <Link key={f.value} href={href(f.value)} aria-current={filter === f.value ? 'page' : undefined}>
            {f.label} <small>{countOf[f.value]}</small>
          </Link>
        ))}
      </nav>

      {entries.length === 0 ? (
        <p className={styles.empty}>
          {filter === 'new' ? '새로 확인할 글이 없어요.' : filter === 'hidden' ? '숨긴 글이 없어요.' : '아직 방명록이 없어요.'}
        </p>
      ) : (
        <ul className={styles.entryList} aria-label={`방명록 ${total}개 중 ${page}페이지`}>
          {entries.map((e) => (
            <li
              key={e.id}
              className={`${styles.entry} ${!e.adminSeen ? styles.entryNew : ''} ${e.hidden ? styles.entryHidden : ''}`}
              data-testid="admin-entry"
            >
              <div className={styles.entryHead}>
                <b>{e.name}</b>
                <time dateTime={e.createdAt}>{kstDateTime(e.createdAt)}</time>
                {!e.adminSeen && <span className={`${styles.badge} ${styles.badgeNew}`}>새 글</span>}
                {e.hidden && <span className={`${styles.badge} ${styles.badgeWarn}`}>숨김</span>}
                {e.editedAt && <span className={styles.badge}>수정됨 · {kstDateTime(e.editedAt)}</span>}
              </div>
              <p className={styles.entryMessage}>{e.message}</p>

              {e.reply && (
                <div className={styles.replyBox}>
                  <p className={styles.hint}>내 답글 · {kstDateTime(e.reply.updatedAt)}</p>
                  <p>{e.reply.message}</p>
                </div>
              )}

              <div className={styles.actions}>
                {!e.adminSeen && (
                  <form action={markGuestbookSeenAction.bind(null, e.id)}>
                    <SubmitButton className={`btn ${styles.btnSmall}`}>확인함</SubmitButton>
                  </form>
                )}
                <form action={setGuestbookHiddenAction.bind(null, e.id, !e.hidden)}>
                  <SubmitButton className={`btn ${styles.btnSmall}`}>{e.hidden ? '다시 보이기' : '숨기기'}</SubmitButton>
                </form>
                {e.reply && (
                  <form action={deleteReplyAction.bind(null, e.id)}>
                    <SubmitButton className={`btn ${styles.btnSmall}`} confirmMessage="답글을 지울까요?">
                      답글 삭제
                    </SubmitButton>
                  </form>
                )}
                <form action={deleteGuestbookEntryAdminAction.bind(null, e.id)}>
                  <SubmitButton
                    className={`btn ${styles.btnSmall} ${styles.btnDanger}`}
                    confirmMessage={`${e.name}님의 글을 삭제할까요? 되돌릴 수 없어요.`}
                  >
                    삭제
                  </SubmitButton>
                </form>
              </div>

              <details className={styles.details}>
                <summary>{e.reply ? '답글 수정' : '답글 달기'}</summary>
                <ActionForm action={saveReplyAction.bind(null, e.id)} submitLabel="답글 저장" compact>
                  <TextArea
                    name="reply"
                    label="답글"
                    rows={3}
                    maxLength={REPLY_MAX}
                    defaultValue={e.reply?.message}
                    hint={`${REPLY_MAX}자까지. 저장하면 이 글은 '확인함'으로 바뀌어요.`}
                  />
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className={styles.pager} aria-label="페이지">
          {page > 1 ? <Link href={href(filter, page - 1)}>← 이전</Link> : <span className={styles.muted}>← 이전</span>}
          <span>
            {page} / {pages}
          </span>
          {page < pages ? <Link href={href(filter, page + 1)}>다음 →</Link> : <span className={styles.muted}>다음 →</span>}
        </nav>
      )}
    </>
  );
}
