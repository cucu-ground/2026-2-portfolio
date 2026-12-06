import { NextResponse, type NextRequest } from 'next/server';

// 관리자 페이지 1차 확인: 로그인 쿠키가 없으면 로그인 화면으로 보낸다.
// 쿠키가 진짜인지, 관리자인지는 각 페이지와 Server Action에서 다시 확인한다(lib/admin-auth.ts).
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name));

  let response: NextResponse;
  if (!hasSession && pathname !== '/admin/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/admin/login';
    url.search = '';
    url.searchParams.set('next', `${pathname}${search}`);
    response = NextResponse.redirect(url);
  } else {
    response = NextResponse.next();
  }

  // 관리자 화면은 검색엔진에 노출하지 않고 캐시하지도 않는다.
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};
