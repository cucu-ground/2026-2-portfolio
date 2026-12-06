'use client';

import { useState, useTransition } from 'react';
import { loadMoreGuestbookAction } from '@/lib/actions';
import type { GuestbookEntry, GuestbookPage } from '@/lib/types';
import { GuestbookItem } from './GuestbookItem';
import styles from './guestbook.module.css';

// 방명록 목록 + 더 보기 (커서 페이지네이션)
export function GuestbookFeed({ initial }: { initial: GuestbookPage }) {
  const [entries, setEntries] = useState(initial.entries);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [total, setTotal] = useState(initial.total);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const loadMore = () => {
    if (!cursor) return;
    setError('');
    startTransition(async () => {
      const page = await loadMoreGuestbookAction(cursor);
      startTransition(() => {
        if (!page) {
          setError('글을 더 불러오지 못했어요. 잠시 후 다시 시도해주세요.');
          return;
        }
        // 그 사이 새 글이 생겨도 같은 글이 두 번 나오지 않게 id로 한 번 더 거른다.
        setEntries((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          return [...prev, ...page.entries.filter((e) => !seen.has(e.id))];
        });
        setCursor(page.nextCursor);
        setTotal(page.total);
      });
    });
  };

  const onUpdated = (entry: GuestbookEntry) => setEntries((prev) => prev.map((e) => (e.id === entry.id ? entry : e)));
  const onDeleted = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setTotal((t) => Math.max(0, t - 1));
  };

  return (
    <div>
      <div className={styles.listHead}>
        <h2 className="kicker">
          {total}개의 글{entries.length < total && ` · ${entries.length}개 표시 중`}
        </h2>
      </div>
      {entries.length === 0 ? (
        <p className="notice">아직 남겨진 글이 없어요. 첫 번째 글을 남겨주세요!</p>
      ) : (
        <ol className={styles.entries} aria-busy={isPending}>
          {entries.map((e) => (
            <GuestbookItem key={e.id} entry={e} onUpdated={onUpdated} onDeleted={onDeleted} />
          ))}
        </ol>
      )}
      {cursor && (
        <div className={styles.more}>
          <button type="button" className="btn" onClick={loadMore} disabled={isPending}>
            {isPending ? '불러오는 중...' : '더 보기'}
          </button>
        </div>
      )}
      {error && (
        <p className={styles.errorMsg} role="status">
          {error}
        </p>
      )}
    </div>
  );
}
