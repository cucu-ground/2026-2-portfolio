'use client';

import { useId, useState, useTransition, type FormEvent } from 'react';
import { deleteGuestbookEntryAction, editGuestbookEntryAction } from '@/lib/actions';
import { formatDate } from '@/lib/format';
import { GB_PASSWORD_MAX, MESSAGE_MAX } from '@/lib/limits';
import type { GuestbookEntry } from '@/lib/types';
import styles from './guestbook.module.css';

type Mode = 'view' | 'edit' | 'delete';

// 방명록 글 하나. 작성할 때 정한 비밀번호로 직접 수정 · 삭제할 수 있다.
export function GuestbookItem({
  entry,
  onUpdated,
  onDeleted,
}: {
  entry: GuestbookEntry;
  onUpdated: (entry: GuestbookEntry) => void;
  onDeleted: (id: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('view');
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const id = useId();

  const open = (next: Mode) => {
    setError(null);
    setMode((m) => (m === next ? 'view' : next));
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const password = String(data.get('password') ?? '');
    const message = String(data.get('message') ?? '');
    setError(null);
    startTransition(async () => {
      const result =
        mode === 'edit'
          ? await editGuestbookEntryAction(entry.id, password, message)
          : await deleteGuestbookEntryAction(entry.id, password);
      startTransition(() => {
        if (!result.ok) {
          setError({ message: result.message, field: result.field });
          return;
        }
        if (mode === 'delete') onDeleted(entry.id);
        else if (result.entry) onUpdated(result.entry);
        setMode('view');
      });
    });
  };

  const panelId = `${id}-panel`;

  return (
    <li className={styles.entry}>
      <div className={styles.entryMeta}>
        <b>{entry.name}</b>
        <span className={styles.entryMetaRight}>
          <time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
          {entry.editedAt && <span title={`수정: ${formatDate(entry.editedAt)}`}>(수정됨)</span>}
        </span>
      </div>
      <p className={styles.entryMessage}>{entry.message}</p>

      {entry.reply && (
        <div className={styles.reply}>
          <p className={styles.replyHead}>
            <span className="badge badge-accent">주인장</span>
            <time dateTime={entry.reply.updatedAt}>{formatDate(entry.reply.updatedAt)}</time>
          </p>
          <p className={styles.replyText}>{entry.reply.message}</p>
        </div>
      )}

      {entry.editable && (
        <div className={styles.entryTools}>
          <button
            type="button"
            onClick={() => open('edit')}
            aria-expanded={mode === 'edit'}
            aria-controls={mode === 'edit' ? panelId : undefined}
          >
            수정
          </button>
          <button
            type="button"
            onClick={() => open('delete')}
            aria-expanded={mode === 'delete'}
            aria-controls={mode === 'delete' ? panelId : undefined}
          >
            삭제
          </button>
        </div>
      )}

      {mode !== 'view' && (
        <form
          id={panelId}
          className={styles.authorPanel}
          onSubmit={submit}
          aria-label={mode === 'edit' ? '방명록 수정' : '방명록 삭제'}
        >
          {mode === 'edit' && (
            <div className={styles.field}>
              <label htmlFor={`${id}-message`}>메시지</label>
              <textarea
                id={`${id}-message`}
                name="message"
                rows={3}
                required
                maxLength={MESSAGE_MAX}
                defaultValue={entry.message}
                aria-invalid={error?.field === 'message'}
              />
            </div>
          )}
          {mode === 'delete' && <p className={styles.help}>이 글을 지울까요? 지운 글은 되돌릴 수 없어요.</p>}
          <div className={styles.authorRow}>
            <div className={styles.field}>
              <label htmlFor={`${id}-password`}>작성할 때 정한 비밀번호</label>
              <input
                id={`${id}-password`}
                name="password"
                type="password"
                required
                maxLength={GB_PASSWORD_MAX}
                autoComplete="current-password"
                aria-invalid={error?.field === 'password'}
                autoFocus
              />
            </div>
            <div className={styles.authorButtons}>
              <button type="submit" className={`btn ${mode === 'delete' ? styles.dangerBtn : 'btn-primary'}`} disabled={isPending}>
                {isPending ? '확인 중...' : mode === 'edit' ? '저장' : '삭제'}
              </button>
              <button type="button" className="btn" onClick={() => setMode('view')} disabled={isPending}>
                취소
              </button>
            </div>
          </div>
          {error && (
            <p className={styles.fieldError} role="alert">
              {error.message}
            </p>
          )}
        </form>
      )}
    </li>
  );
}
