'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { Close } from '../icons';
import styles from './project.module.css';

// 이미지 모달 (Intercepting Route로 열림)
// <dialog>의 showModal()을 써서 포커스 가두기 · Esc 닫기 · 배경 비활성화를 브라우저 기본 기능으로 처리한다.
// 닫으면 router.back()으로 모달을 열기 전 주소로 돌아간다.
export function Modal({ label, children }: { label: string; children: ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const close = () => router.back();

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault(); // 브라우저가 바로 닫지 않게 하고 주소부터 되돌린다
        close();
      }}
      onClick={(e) => {
        // 이미지 바깥(배경)을 누르면 닫기
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className={styles.dialogInner}>
        <button type="button" className={styles.dialogClose} onClick={close} aria-label="닫기">
          <Close />
        </button>
        {children}
      </div>
    </dialog>
  );
}
