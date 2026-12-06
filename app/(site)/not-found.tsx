import { NotFoundView } from '@/components/NotFoundView';

// 공개 화면 안에서 notFound()를 호출한 경우 (예: 없는 프로젝트)
export default function SiteNotFound() {
  return <NotFoundView />;
}
