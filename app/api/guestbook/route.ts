import { NextResponse } from 'next/server';
import { getGuestbookPage } from '@/lib/guestbook';
import { hasMongoUri } from '@/lib/mongodb';

// GET /api/guestbook?cursor=... — 방명록 (최신순 20개씩, 숨긴 글 제외. 작성은 Server Action으로만 받는다)
export async function GET(request: Request) {
  if (!hasMongoUri()) {
    return NextResponse.json({ error: 'database not configured' }, { status: 503 });
  }
  try {
    const cursor = new URL(request.url).searchParams.get('cursor');
    const { entries, total, nextCursor } = await getGuestbookPage(cursor, 20);
    return NextResponse.json({ total, entries, nextCursor });
  } catch (err) {
    console.error('[api/guestbook]', err);
    return NextResponse.json({ error: 'failed to load guestbook' }, { status: 500 });
  }
}
