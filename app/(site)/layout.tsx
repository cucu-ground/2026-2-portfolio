import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/SiteHeader';
import { PageViewTracker } from '@/components/PageViewTracker';

// 공개 화면 공통 레이아웃 (관리자 화면은 app/admin에서 따로 그린다)
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main">{children}</main>
      <PageViewTracker />
    </>
  );
}
