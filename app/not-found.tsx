import { SiteHeader } from '@/components/SiteHeader';
import { NotFoundView } from '@/components/NotFoundView';

// 어느 경로에도 맞지 않는 주소 (공개 레이아웃 밖이라 헤더를 직접 그린다)
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <NotFoundView />
      </main>
    </>
  );
}
