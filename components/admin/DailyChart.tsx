'use client';

import { useEffect, useRef, useState } from 'react';
import type { DailyPoint } from '@/lib/stats';
import styles from './admin.module.css';

// 일별 방문자 막대 차트 (계열 1개 → 범례 없음, 제목이 계열 이름)
// - 마우스를 올리거나 키보드(Tab)로 막대에 가면 날짜 · 방문자 · 조회수를 보여준다.
// - 아래 "표로 보기"에서 같은 값을 표로 볼 수 있다.

const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 36 };

// 눈금이 깔끔하게 떨어지도록 (1 · 2 · 5 단위, 눈금 3~5칸)
function scale(value: number) {
  if (value <= 4) return { max: 4, step: 1 };
  const mag = 10 ** Math.floor(Math.log10(value / 4));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => value / s <= 5) ?? mag * 10;
  return { max: Math.ceil(value / step) * step, step };
}

// 아래쪽은 직각, 위쪽(값 끝)만 둥근 막대
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

const short = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;

export function DailyChart({ data }: { data: DailyPoint[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);

  // 화면 폭에 맞춰 실제 픽셀로 그린다 (글자가 작아지지 않게)
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { max, step: tickStep } = scale(Math.max(0, ...data.map((d) => d.visitors)));
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const step = plotW / data.length;
  const barW = Math.min(24, Math.max(4, step * 0.62));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = Array.from({ length: Math.round(max / tickStep) + 1 }, (_, i) => i * tickStep);
  // 날짜 글자가 겹치지 않게 간격을 둔다
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 44)));
  const total = data.reduce((s, d) => s + d.visitors, 0);
  const current = active === null ? null : data[active];

  return (
    <div className={styles.viz}>
      <div ref={boxRef} className={styles.chartBox} onMouseLeave={() => setActive(null)}>
        <svg
          className={styles.chart}
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          role="group"
          aria-label={`최근 ${data.length}일 일별 방문자 수, 합계 ${total}명`}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className={styles.grid} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className={styles.axisText} x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {t}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD.left + step * i + step / 2;
            const h = (d.visitors / max) * plotH;
            return (
              <g
                key={d.day}
                className={styles.barGroup}
                tabIndex={0}
                aria-label={`${short(d.day)} 방문자 ${d.visitors}명, 조회 ${d.views}회`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                {/* 막대보다 넓은 투명 영역: 얇은 막대도 쉽게 가리킬 수 있게 */}
                <rect className={styles.barHit} x={PAD.left + step * i} y={PAD.top} width={step} height={plotH} />
                {h > 0 && <path className={styles.bar} d={barPath(cx - barW / 2, y(d.visitors), barW, h)} />}
                {/* 오늘(맨 오른쪽)부터 거꾸로 일정 간격마다 날짜 표시 */}
                {(data.length - 1 - i) % labelEvery === 0 && (
                  <text className={styles.axisText} x={cx} y={HEIGHT - 8} textAnchor="middle">
                    {short(d.day)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {current && active !== null && (
          <div
            className={styles.tooltip}
            style={{ left: PAD.left + step * active + step / 2, top: y(current.visitors) }}
            aria-hidden="true"
          >
            <span>{current.day}</span>
            <strong>방문자 {current.visitors}명</strong>
            <span>조회 {current.views}회</span>
          </div>
        )}
      </div>
      <details className={styles.tableToggle}>
        <summary>표로 보기</summary>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">날짜</th>
                <th scope="col" className={styles.num}>
                  방문자
                </th>
                <th scope="col" className={styles.num}>
                  조회
                </th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.day}>
                  <td>{d.day}</td>
                  <td className={styles.num}>{d.visitors}</td>
                  <td className={styles.num}>{d.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
