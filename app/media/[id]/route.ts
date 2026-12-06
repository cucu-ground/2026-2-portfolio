import { readImage } from '@/lib/media';

// GET /media/<id> — 관리자가 올린 이미지 (GridFS)
// 파일 id는 다시 쓰이지 않으므로 브라우저 · CDN에 오래 캐시해도 된다.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const image = await readImage(id);
    if (!image) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(image.data), {
      headers: {
        'Content-Type': image.contentType,
        'Content-Length': String(image.data.length),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      },
    });
  } catch (err) {
    console.error('[media]', err);
    return new Response('Error', { status: 500 });
  }
}
