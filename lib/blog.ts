import 'server-only';
// 블로그(티스토리 등) RSS에서 최근 글 목록을 가져온다.
// 1시간 동안 Next.js 데이터 캐시에 보관하므로 방문할 때마다 블로그에 요청하지 않는다.

import { XMLParser } from 'fast-xml-parser';
import { isFetchableUrl, isHttpUrl } from './validation';
import type { BlogPost } from './types';

const MAX_FEED_BYTES = 3_000_000;

type Node = Record<string, unknown>;

const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

// 텍스트 노드 값 꺼내기 (CDATA · 속성이 섞여 있어도 글자만)
function text(v: unknown): string {
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v && typeof v === 'object') {
    const node = v as Node;
    return text(node['#text'] ?? node.__cdata ?? '');
  }
  return '';
}

// HTML 태그를 지우고 공백을 정리 (화면에는 글자로만 출력하므로 태그가 실행될 일은 없다)
function plain(html: string) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function excerpt(s: string, max = 110) {
  const chars = [...s];
  return chars.length > max ? `${chars.slice(0, max).join('').trimEnd()}…` : s;
}

function toIso(v: string) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export async function getBlogPosts(rssUrl: string, limit = 4): Promise<BlogPost[] | null> {
  if (!rssUrl || !isFetchableUrl(rssUrl)) return null;

  try {
    const res = await fetch(rssUrl, {
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', 'User-Agent': 'cucu-portfolio' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;

    const xml = await res.text();
    // 외부 엔티티 · 엔티티 폭탄 같은 XML 공격을 원천 차단: RSS에는 DOCTYPE이 필요 없다.
    if (xml.length > MAX_FEED_BYTES || /<!DOCTYPE|<!ENTITY/i.test(xml)) return null;

    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      processEntities: true,
      htmlEntities: true,
      parseTagValue: false,
      trimValues: true,
    });
    const data = parser.parse(xml) as Node;

    const rss = (data.rss as Node | undefined)?.channel as Node | undefined;
    const atom = data.feed as Node | undefined;

    const posts: BlogPost[] = [];
    if (rss) {
      for (const item of asArray(rss.item as Node | Node[])) {
        posts.push({
          title: plain(text(item.title)),
          url: text(item.link).trim(),
          publishedAt: toIso(text(item.pubDate)),
          excerpt: excerpt(plain(text(item.description))),
          category: plain(text(asArray(item.category)[0])),
        });
      }
    } else if (atom) {
      for (const entry of asArray(atom.entry as Node | Node[])) {
        const links = asArray(entry.link as Node | Node[]);
        const alternate = links.find((l) => !l['@_rel'] || l['@_rel'] === 'alternate') ?? links[0];
        posts.push({
          title: plain(text(entry.title)),
          url: String(alternate?.['@_href'] ?? '').trim(),
          publishedAt: toIso(text(entry.published ?? entry.updated)),
          excerpt: excerpt(plain(text(entry.summary ?? entry.content))),
          category: plain(text((asArray(entry.category as Node | Node[])[0] ?? {})['@_term'])),
        });
      }
    } else {
      return null;
    }

    // 링크는 http(s)만 (javascript: 같은 주소는 버림)
    return posts.filter((p) => p.title && isHttpUrl(p.url)).slice(0, limit);
  } catch (err) {
    console.error('[blog] RSS 불러오기 실패', err instanceof Error ? err.message : err);
    return null;
  }
}
