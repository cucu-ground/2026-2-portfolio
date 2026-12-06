'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

// 작은 폼(숨기기 · 삭제 · 순서 바꾸기 등)의 제출 버튼. confirmMessage가 있으면 한 번 더 묻는다.
export function SubmitButton({
  children,
  className = 'btn',
  confirmMessage,
  label,
  pendingText,
}: {
  children: ReactNode;
  className?: string;
  confirmMessage?: string;
  label?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-label={label}
      title={label}
      onClick={(e) => {
        if (confirmMessage && !window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      {pending && pendingText ? pendingText : children}
    </button>
  );
}
