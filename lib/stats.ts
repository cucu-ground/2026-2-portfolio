import 'server-only';
// 관리자 대시보드용 방문 통계 (MongoDB aggregation)

import { connectDB } from './mongodb';
import { kstDay } from './analytics';
import { PageViewModel } from '@/models/PageView';
import { ProjectModel } from '@/models/Project';

export type DailyPoint = { day: string; views: number; visitors: number };
export type Ranked = { key: string; views: number; visitors: number };

export type TrafficStats = {
  days: number;
  daily: DailyPoint[];
  totals: { views: number; visitors: number };
  today: DailyPoint;
  yesterday: DailyPoint;
  pages: Ranked[];
  projects: (Ranked & { title: string; likes: number })[];
  referrers: { key: string; views: number }[];
  devices: { mobile: number; desktop: number };
};

// 오늘을 포함한 최근 n일 (한국 시간, 오래된 날짜부터)
function lastDays(n: number) {
  const out: string[] = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i -= 1) out.push(kstDay(new Date(now - i * 86_400_000)));
  return out;
}

type Facet = {
  daily: { _id: string; views: number; visitors: number }[];
  pages: { _id: string; views: number; visitors: number }[];
  projects: { _id: string; views: number; visitors: number }[];
  referrers: { _id: string; views: number }[];
  devices: { _id: 'mobile' | 'desktop'; views: number }[];
};

const groupViews = (key: string) => [
  // 방문자 해시는 날마다 바뀌므로 '날짜 + 해시'를 한 명으로 센다 (= 일별 방문자 합계)
  { $group: { _id: { k: key, day: '$day', v: '$visitor' }, views: { $sum: 1 } } },
  { $group: { _id: '$_id.k', views: { $sum: '$views' }, visitors: { $sum: 1 } } },
];

export async function getTrafficStats(days: 7 | 30): Promise<TrafficStats> {
  await connectDB();
  const dayList = lastDays(Math.max(days, 2));
  const range = dayList.slice(-days);

  const [facet] = await PageViewModel.aggregate<Facet>([
    { $match: { day: { $gte: dayList[0] } } },
    {
      $facet: {
        daily: groupViews('$day'),
        pages: [{ $match: { day: { $gte: range[0] } } }, ...groupViews('$path'), { $sort: { views: -1, _id: 1 } }, { $limit: 8 }],
        projects: [{ $match: { day: { $gte: range[0] }, kind: 'project' } }, ...groupViews('$slug'), { $sort: { views: -1 } }],
        referrers: [
          { $match: { day: { $gte: range[0] }, referrer: { $ne: '' } } },
          { $group: { _id: '$referrer', views: { $sum: 1 } } },
          { $sort: { views: -1, _id: 1 } },
          { $limit: 6 },
        ],
        devices: [{ $match: { day: { $gte: range[0] } } }, { $group: { _id: '$device', views: { $sum: 1 } } }],
      },
    },
  ]);

  const byDay = new Map(facet.daily.map((d) => [d._id, d]));
  const point = (day: string): DailyPoint => ({
    day,
    views: byDay.get(day)?.views ?? 0,
    visitors: byDay.get(day)?.visitors ?? 0,
  });
  const daily = range.map(point);

  // 프로젝트별 조회수에 제목 · 좋아요 수를 붙인다 (조회가 없는 프로젝트도 표시)
  const projectDocs = await ProjectModel.find()
    .sort({ order: 1 })
    .select('slug title likes')
    .lean<{ slug: string; title: string; likes?: number }[]>();
  const viewsBySlug = new Map(facet.projects.map((p) => [p._id, p]));
  const projects = projectDocs
    .map((p) => ({
      key: p.slug,
      title: p.title,
      likes: p.likes ?? 0,
      views: viewsBySlug.get(p.slug)?.views ?? 0,
      visitors: viewsBySlug.get(p.slug)?.visitors ?? 0,
    }))
    .sort((a, b) => b.views - a.views || b.likes - a.likes);

  const devices = { mobile: 0, desktop: 0 };
  for (const d of facet.devices) devices[d._id] = d.views;

  return {
    days,
    daily,
    totals: {
      views: daily.reduce((s, d) => s + d.views, 0),
      visitors: daily.reduce((s, d) => s + d.visitors, 0),
    },
    today: point(dayList[dayList.length - 1]),
    yesterday: point(dayList[dayList.length - 2]),
    pages: facet.pages.map((p) => ({ key: p._id, views: p.views, visitors: p.visitors })),
    projects,
    referrers: facet.referrers.map((r) => ({ key: r._id, views: r.views })),
    devices,
  };
}
