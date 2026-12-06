'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

// 페이지를 볼 때마다 방문 기록을 보낸다. (쿠키를 쓰지 않음)
// sendBeacon은 페이지를 떠나는 중에도 전송되고, 화면 렌더링을 막지 않는다.
export function PageViewTracker() {
  const pathname = usePathname();
  const firstLoad = useRef(true);

  useEffect(() => {
    // 처음 들어온 페이지에서만 이전 사이트 주소(유입 경로)를 보낸다.
    const body = JSON.stringify({ path: pathname, referrer: firstLoad.current ? document.referrer : '' });
    firstLoad.current = false;
    if (navigator.sendBeacon?.('/api/track', body)) return;
    fetch('/api/track', { method: 'POST', body, keepalive: true }).catch(() => {});
  }, [pathname]);

  return null;
}
