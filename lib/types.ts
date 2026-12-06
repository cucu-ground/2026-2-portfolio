// 포트폴리오 데이터 타입
// MongoDB에 저장되는 문서와 화면 컴포넌트가 같은 타입을 공유한다.

export type Fact = { label: string; value: string };

export type NowItem = { label: string; detail: string; href?: string };

export type CourseProject = {
  course: string;
  title: string;
  description: string;
  repoUrl: string;
  repoName: string;
  demoUrl: string;
  stack: string[];
  features: string[];
};

export type ProfileLinks = {
  github: string;
  blog: string;
  // 블로그 RSS 주소 (비어 있으면 블로그 섹션을 숨김)
  rss: string;
};

export type Profile = {
  handle: string;
  tagline: string;
  headline: string[];
  headlineEm: string;
  headlineTail: string;
  summary: string;
  about: string[];
  facts: Fact[];
  now: NowItem[];
  links: ProfileLinks;
  course: CourseProject;
};

// ---------- 프로젝트 ----------

export type ProjectImage = { src: string; alt: string; width: number; height: number };

export type ProjectLink = { label: string; url: string };

export type Project = {
  slug: string;
  order: number;
  title: string;
  tags: string[];
  description: string;
  results: string[];
  images: ProjectImage[];
  // 상세 페이지용 (비어 있으면 해당 영역을 표시하지 않음)
  period: string;
  role: string;
  links: ProjectLink[];
  body: string; // Markdown
  published: boolean;
};

// DB에서 읽을 때 붙는 값 (좋아요 수)
export type ProjectWithStats = Project & { likes: number };

// ---------- 활동 ----------

export type ActivityCategory = 'external' | 'contest' | 'campus' | 'ctf';

export type Activity = {
  key: string;
  category: ActivityCategory;
  title: string;
  period: string;
  sortKey: string; // YYYY-MM-DD (정렬용, 날짜 없는 항목은 빈 문자열)
  ongoing: boolean;
  description: string;
  projectSlug?: string;
};

// ---------- 기술 ----------

export type SkillGroup = {
  key: string;
  order: number;
  title: string;
  description: string;
  items: { name: string }[];
};

// ---------- 방명록 ----------

export type GuestbookReply = {
  message: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
};

export type GuestbookEntry = {
  id: string;
  name: string;
  message: string;
  createdAt: string; // ISO
  editedAt?: string; // ISO
  reply?: GuestbookReply;
  // 작성할 때 비밀번호를 정했는지 (방문자가 직접 수정 · 삭제할 수 있는지)
  editable: boolean;
};

// 관리자 화면에서만 쓰는 값
export type AdminGuestbookEntry = GuestbookEntry & {
  hidden: boolean;
  adminSeen: boolean;
};

export type GuestbookPage = {
  entries: GuestbookEntry[];
  nextCursor: string | null;
  total: number;
};

// ---------- 블로그 ----------

export type BlogPost = {
  title: string;
  url: string;
  publishedAt: string; // ISO (알 수 없으면 빈 문자열)
  excerpt: string;
  category: string;
};

export type DataSource = 'mongodb' | 'fallback';
