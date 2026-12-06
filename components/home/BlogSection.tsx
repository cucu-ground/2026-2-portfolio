import { Suspense } from 'react';
import { getBlogPosts } from '@/lib/blog';
import { formatDate } from '@/lib/format';
import { isHttpUrl } from '@/lib/validation';
import { SectionHead } from '../SectionHead';
import { ArrowUpRight } from '../icons';
import styles from './home.module.css';

// 블로그 최근 글 (RSS). 블로그 응답을 기다리는 동안 나머지 화면은 먼저 보인다(Suspense 스트리밍).
export function BlogSection({ index, blogUrl, rssUrl }: { index: string; blogUrl: string; rssUrl: string }) {
  return (
    <section id="blog" className="section section-alt">
      <div className="container">
        <SectionHead
          index={index}
          title="Blog."
          desc="공부하면서 정리한 글을 블로그에 올리고 있어요. 최근 글을 자동으로 가져옵니다."
          action={isHttpUrl(blogUrl) ? { href: blogUrl, label: '블로그 가기', external: true } : undefined}
        />
        <Suspense fallback={<BlogSkeleton />}>
          <BlogPosts rssUrl={rssUrl} blogUrl={blogUrl} />
        </Suspense>
      </div>
    </section>
  );
}

async function BlogPosts({ rssUrl, blogUrl }: { rssUrl: string; blogUrl: string }) {
  const posts = await getBlogPosts(rssUrl, 4);

  if (!posts) {
    return (
      <p className="notice">
        지금은 블로그 글을 불러오지 못했어요.{' '}
        {isHttpUrl(blogUrl) && (
          <a href={blogUrl} target="_blank" rel="noopener noreferrer" className="text-link">
            블로그에서 보기
          </a>
        )}
      </p>
    );
  }
  if (posts.length === 0) return <p className="notice">아직 올라온 글이 없어요.</p>;

  return (
    <ul className={styles.blogGrid}>
      {posts.map((post) => (
        <li key={post.url}>
          <a href={post.url} target="_blank" rel="noopener noreferrer" className={`card card-hover ${styles.blogCard}`}>
            {post.category && <span className={styles.blogCat}>{post.category}</span>}
            <h3 className={styles.blogTitle}>{post.title}</h3>
            {post.excerpt && <p className={styles.blogExcerpt}>{post.excerpt}</p>}
            <span className={styles.blogMeta}>
              {post.publishedAt && <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>}
              <ArrowUpRight size={14} />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function BlogSkeleton() {
  return (
    <div className={styles.blogGrid} aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="skeleton" style={{ height: 200 }} />
      ))}
    </div>
  );
}
