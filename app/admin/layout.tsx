import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// 관리자 화면은 검색엔진에 노출하지 않는다 (proxy.ts의 X-Robots-Tag와 함께)
export const metadata: Metadata = {
  title: { default: '관리자', template: '%s | 관리자' },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return children;
}
