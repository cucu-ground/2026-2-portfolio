import { getGuestbookPage } from '@/lib/guestbook';
import { GuestbookFeed } from './GuestbookFeed';

// 첫 페이지는 서버에서 그리고, '더 보기'부터는 GuestbookFeed가 Server Action으로 이어서 불러온다.
// 실패하면 가장 가까운 error.tsx(app/(site)/guestbook/error.tsx)가 대신 보여진다.
export async function GuestbookList() {
  const page = await getGuestbookPage();
  const first = page.entries[0];
  // 새 글 · 수정 · 삭제로 서버 데이터가 바뀌면 key가 바뀌어 목록 상태를 새로 시작한다.
  const key = `${page.total}:${first?.id ?? ''}:${first?.editedAt ?? ''}:${first?.reply?.updatedAt ?? ''}`;
  return <GuestbookFeed key={key} initial={page} />;
}
