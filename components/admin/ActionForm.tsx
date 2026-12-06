'use client';

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { ActionState } from '@/lib/admin/form-state';
import styles from './admin.module.css';

const FieldErrors = createContext<Record<string, string> | undefined>(undefined);

export const useFieldError = (name: string) => useContext(FieldErrors)?.[name];

const INITIAL: ActionState = { status: 'idle', message: '' };

// 관리자 폼 공통: 결과 메시지 · 칸별 오류 표시, 실패해도 입력한 내용을 지우지 않음.
// (form의 action 속성 대신 onSubmit에서 액션을 부르면 React가 폼을 자동으로 비우지 않는다)
export function ActionForm({
  action,
  children,
  submitLabel = '저장',
  confirmMessage,
  resetOnSuccess = false,
  className = '',
  danger = false,
  compact = false,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children?: ReactNode;
  submitLabel?: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  className?: string;
  danger?: boolean;
  compact?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (state.status !== 'success') return;
    if (resetOnSuccess) ref.current?.reset();
    if (state.redirectTo) router.push(state.redirectTo);
  }, [state, resetOnSuccess, router]);

  return (
    <form
      ref={ref}
      className={`${compact ? styles.formCompact : styles.form} ${className}`.trim()}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmMessage && !window.confirm(confirmMessage)) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <FieldErrors.Provider value={state.fieldErrors}>{children}</FieldErrors.Provider>
      <div className={styles.formFoot}>
        <button
          type="submit"
          className={`btn ${danger ? styles.btnDanger : 'btn-primary'} ${compact ? styles.btnSmall : ''}`}
          disabled={pending}
        >
          {pending ? '처리 중...' : submitLabel}
        </button>
        {state.message && (
          <p className={state.status === 'error' ? styles.msgError : styles.msgOk} role="status" aria-live="polite">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
