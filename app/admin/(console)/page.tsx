import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin-auth';
import { getTrafficStats } from '@/lib/stats';
import { getGuestbookCounts, getRecentGuestbookForAdmin } from '@/lib/guestbook';
import { formatNumber, kstDateTime } from '@/lib/admin/format';
import { DailyChart } from '@/components/admin/DailyChart';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '대시보드' };

type Props = { searchParams: Promise<{ days?: string }> };

const PAGE_NAMES: Record<string, string> = { '/': '홈', '/activity': '활동', '/guestbook': '방명록' };

function Delta({ now, before }: { now: number; before: number }) {
  const diff = now - before;
  if (diff === 0) return <p className={styles.tileDelta}>어제와 같음</p>;
  return (
    <p className={styles.tileDelta}>
      어제보다 {diff > 0 ? '▲' : '▼'} {formatNumber(Math.abs(diff))}
    </p>
  );
}

function MeterList({ rows, unit }: { rows: { key: string; label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className={styles.empty}>아직 기록이 없어요.</p>;
  return (
    <ul className={styles.meterList}>
      {rows.map((r) => (
        <li key={r.key} className={styles.meterRow}>
          <span className={styles.meterName} title={r.label}>
            {r.label}
          </span>
          <span className={styles.meterTrack} aria-hidden="true">
            <span className={styles.meterFill} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className={styles.meterValue}>
            {formatNumber(r.value)}
            <span className="sr-only">{unit}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function DashboardPage({ searchParams }: Props) {
  await requireAdmin();
  const { days: daysParam } = await searchParams;
  const days = daysParam === '30' ? 30 : 7;

  const [stats, counts, recent] = await Promise.all([
    getTrafficStats(days),
    getGuestbookCounts(),
    getRecentGuestbookForAdmin(5),
  ]);

  const projectTitles = new Map(stats.projects.map((p) => [p.key, p.title]));
  const pageLabel = (path: string) => {
    if (PAGE_NAMES[path]) return PAGE_NAMES[path];
    const slug = path.replace(/^\/projects\//, '');
    return projectTitles.has(slug) ? `프로젝트 · ${projectTitles.get(slug)}` : path;
  };
  const totalLikes = stats.projects.reduce((s, p) => s + p.likes, 0);
  const deviceTotal = stats.devices.mobile + stats.devices.desktop;
  const pct = (n: number) => (deviceTotal ? Math.round((n / deviceTotal) * 100) : 0);

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>대시보드</h1>
          <p className={styles.pageDesc}>
            방문 통계는 쿠키 없이 기록해요. 같은 사람이 30분 안에 같은 페이지를 다시 열면 한 번으로 셉니다.
          </p>
        </div>
        <nav className={styles.tabs} aria-label="기간" style={{ marginBottom: 0 }}>
          <Link href="/admin?days=7" aria-current={days === 7 ? 'page' : undefined}>
            최근 7일
          </Link>
          <Link href="/admin?days=30" aria-current={days === 30 ? 'page' : undefined}>
            최근 30일
          </Link>
        </nav>
      </div>

      <section className={styles.kpis} aria-label="요약">
        <div className={styles.tile}>
          <p className={styles.tileLabel}>오늘 방문자</p>
          <p className={styles.tileValue}>{formatNumber(stats.today.visitors)}</p>
          <Delta now={stats.today.visitors} before={stats.yesterday.visitors} />
        </div>
        <div className={styles.tile}>
          <p className={styles.tileLabel}>{days}일 방문자</p>
          <p className={styles.tileValue}>{formatNumber(stats.totals.visitors)}</p>
          <p className={styles.tileDelta}>하루 평균 {formatNumber(Math.round(stats.totals.visitors / days))}</p>
        </div>
        <div className={styles.tile}>
          <p className={styles.tileLabel}>{days}일 페이지 조회</p>
          <p className={styles.tileValue}>{formatNumber(stats.totals.views)}</p>
          <p className={styles.tileDelta}>오늘 {formatNumber(stats.today.views)}</p>
        </div>
        <div className={styles.tile}>
          <p className={styles.tileLabel}>확인 안 한 방명록</p>
          <p className={styles.tileValue}>{formatNumber(counts.unseen)}</p>
          <p className={styles.tileDelta}>
            <Link href="/admin/guestbook?filter=new">확인하러 가기 →</Link>
          </p>
        </div>
        <div className={styles.tile}>
          <p className={styles.tileLabel}>프로젝트 좋아요</p>
          <p className={styles.tileValue}>{formatNumber(totalLikes)}</p>
          <p className={styles.tileDelta}>전체 기간</p>
        </div>
      </section>

      <section className={`${styles.section} ${styles.panel}`}>
        <h2 className={styles.sectionTitle}>일별 방문자</h2>
        <DailyChart data={stats.daily} />
      </section>

      <div className={`${styles.section} ${styles.grid2}`}>
        <section className={styles.panel}>
          <h2 className={styles.sectionTitle}>많이 본 페이지 (조회)</h2>
          <MeterList unit="회" rows={stats.pages.map((p) => ({ key: p.key, label: pageLabel(p.key), value: p.views }))} />
        </section>
        <section className={styles.panel}>
          <h2 className={styles.sectionTitle}>유입 경로 (조회)</h2>
          <MeterList unit="회" rows={stats.referrers.map((r) => ({ key: r.key, label: r.key, value: r.views }))} />
          <p className={styles.hint} style={{ marginTop: 12 }}>
            주소를 직접 입력했거나 메신저 앱에서 열린 방문은 유입 경로가 남지 않아요.
          </p>
        </section>
      </div>

      <div className={`${styles.section} ${styles.grid2}`}>
        <section className={styles.panel}>
          <h2 className={styles.sectionTitle}>프로젝트별 반응</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">프로젝트</th>
                  <th scope="col" className={styles.num}>
                    조회
                  </th>
                  <th scope="col" className={styles.num}>
                    방문자
                  </th>
                  <th scope="col" className={styles.num}>
                    좋아요
                  </th>
                </tr>
              </thead>
              <tbody>
                {stats.projects.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <Link href={`/admin/projects/${p.key}`}>{p.title}</Link>
                    </td>
                    <td className={styles.num}>{formatNumber(p.views)}</td>
                    <td className={styles.num}>{formatNumber(p.visitors)}</td>
                    <td className={styles.num}>{formatNumber(p.likes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.hint} style={{ marginTop: 10 }}>
            조회 · 방문자는 최근 {days}일, 좋아요는 전체 기간이에요.
          </p>
        </section>
        <section className={styles.panel}>
          <h2 className={styles.sectionTitle}>기기 (조회)</h2>
          {deviceTotal === 0 ? (
            <p className={styles.empty}>아직 기록이 없어요.</p>
          ) : (
            <div className={styles.viz}>
              <div className={styles.segBar} role="img" aria-label={`모바일 ${pct(stats.devices.mobile)}%, 데스크톱 ${pct(stats.devices.desktop)}%`}>
                {stats.devices.mobile > 0 && (
                  <span className={`${styles.seg} ${styles.seg1}`} style={{ flexGrow: stats.devices.mobile }}>
                    {pct(stats.devices.mobile) >= 12 ? `${pct(stats.devices.mobile)}%` : ''}
                  </span>
                )}
                {stats.devices.desktop > 0 && (
                  <span className={`${styles.seg} ${styles.seg2}`} style={{ flexGrow: stats.devices.desktop }}>
                    {pct(stats.devices.desktop) >= 12 ? `${pct(stats.devices.desktop)}%` : ''}
                  </span>
                )}
              </div>
              <div className={styles.legend}>
                <span>
                  <i style={{ background: 'var(--series-1)' }} aria-hidden="true" />
                  모바일 {formatNumber(stats.devices.mobile)}회 ({pct(stats.devices.mobile)}%)
                </span>
                <span>
                  <i style={{ background: 'var(--series-2)' }} aria-hidden="true" />
                  데스크톱 {formatNumber(stats.devices.desktop)}회 ({pct(stats.devices.desktop)}%)
                </span>
              </div>
            </div>
          )}

          <h2 className={styles.sectionTitle} style={{ marginTop: 28 }}>
            최근 방명록
          </h2>
          {recent.length === 0 ? (
            <p className={styles.empty}>아직 방명록이 없어요.</p>
          ) : (
            <ul className={styles.meterList}>
              {recent.map((e) => (
                <li key={e.id} style={{ display: 'grid', gap: 2, fontSize: 14 }}>
                  <span>
                    <b>{e.name}</b>{' '}
                    {!e.adminSeen && <span className={`${styles.badge} ${styles.badgeNew}`}>새 글</span>}{' '}
                    {e.hidden && <span className={styles.badge}>숨김</span>}{' '}
                    <span className={styles.muted} style={{ fontSize: 12 }}>
                      {kstDateTime(e.createdAt)}
                    </span>
                  </span>
                  <span className={styles.meterName} style={{ color: 'var(--text-2)' }}>
                    {e.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p style={{ marginTop: 14 }}>
            <Link href="/admin/guestbook" className={`btn ${styles.btnSmall}`}>
              방명록 관리
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}
