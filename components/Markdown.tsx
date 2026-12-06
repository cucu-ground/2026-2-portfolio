import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './Markdown.module.css';

// 프로젝트 상세 본문 (Markdown)
// - HTML 태그는 그리지 않는다(skipHtml). javascript: 같은 위험한 링크는 react-markdown이 기본으로 지운다.
// - 이미지는 이 사이트에 올린 것(/media, /images)만 보여준다. 외부 이미지는 방문자 정보가 다른 서버로 새어 나가므로 막는다.
const isLocalImage = (src: unknown): src is string => typeof src === 'string' && /^\/(media|images)\/[\w./-]+$/.test(src);

const components: Components = {
  // 페이지 제목(h1)이 이미 있으므로 본문의 # 제목은 h2부터 쓴다
  // node(문법 트리)는 HTML 속성이 아니므로 빼고 넘긴다
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  h1: ({ node, ...props }) => <h2 {...props} />,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  a: ({ node, href = '', children, ...props }) => {
    const external = /^https?:\/\//.test(href);
    return (
      <a href={href} {...props} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    );
  },
  img: ({ src, alt }) =>
    isLocalImage(src) ? (
      // 본문 이미지는 크기를 미리 알 수 없어서 next/image 대신 img를 쓴다 (lazy 로딩)
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ''} loading="lazy" />
    ) : null,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  table: ({ node, ...props }) => (
    <div className={styles.tableWrap}>
      <table {...props} />
    </div>
  ),
};

export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`${styles.prose} ${className}`.trim()}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
