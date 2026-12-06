'use client';

import { useActionState } from 'react';
import { loginAction, type LoginState } from '@/lib/admin/auth-actions';
import styles from './admin.module.css';

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, { error: '' });

  return (
    <form action={formAction} className={styles.form}>
      <input type="hidden" name="next" value={next} />
      <div className={styles.field}>
        <label htmlFor="login-username">아이디</label>
        <input
          id="login-username"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={50}
          required
          defaultValue={state.username}
          key={state.at}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="login-password">비밀번호</label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <button type="submit" className="btn btn-primary" disabled={pending} style={{ justifyContent: 'center' }}>
        {pending ? '확인 중...' : '로그인'}
      </button>
      {state.error && (
        <p className={styles.msgError} role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
