'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './admin.module.css';

const ITEMS = [
  { href: '/admin', label: '대시보드', exact: true },
  { href: '/admin/guestbook', label: '방명록' },
  { href: '/admin/projects', label: '프로젝트' },
  { href: '/admin/activities', label: '활동' },
  { href: '/admin/skills', label: '기술' },
  { href: '/admin/profile', label: '프로필' },
  { href: '/admin/settings', label: '알림 · 계정' },
];

export function AdminNav({ unseen }: { unseen: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="관리자 메뉴" className={styles.nav}>
      <ul>
        {ITEMS.map((item) => {
          const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? 'page' : undefined} className={active ? styles.navActive : undefined}>
                {item.label}
                {item.href === '/admin/guestbook' && unseen > 0 && (
                  <span className={styles.navBadge}>
                    {unseen}
                    <span className="sr-only">개의 새 글</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
