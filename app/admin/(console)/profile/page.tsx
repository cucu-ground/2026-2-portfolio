import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminProfile } from '@/lib/admin/data';
import { saveProfileAction } from '@/lib/admin/actions';
import { ActionForm } from '@/components/admin/ActionForm';
import { TextArea, TextField } from '@/components/admin/Fields';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '프로필' };

export default async function AdminProfilePage() {
  await requireAdmin();
  const p = await getAdminProfile();

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>프로필</h1>
          <p className={styles.pageDesc}>홈 화면 첫 부분, About, 연락처 링크, 블로그 섹션, 수업 프로젝트에 쓰이는 내용이에요.</p>
        </div>
      </div>

      <ActionForm action={saveProfileAction}>
        <fieldset className={styles.fieldset}>
          <legend>첫 화면</legend>
          <div className={styles.formRow}>
            <TextField name="handle" label="이름" required maxLength={30} defaultValue={p?.handle} />
            <TextField name="tagline" label="소속 · 학년" maxLength={60} defaultValue={p?.tagline} />
          </div>
          <TextArea
            name="headline"
            label="제목 앞부분"
            rows={2}
            defaultValue={p?.headline.join('\n')}
            hint="한 줄에 하나씩. 제목이 이 줄들 → 강조 문구 → 끝맺음 순서로 이어져요."
          />
          <div className={styles.formRow}>
            <TextField name="headlineEm" label="강조 문구" required maxLength={30} defaultValue={p?.headlineEm} />
            <TextField name="headlineTail" label="끝맺음" maxLength={20} defaultValue={p?.headlineTail} />
          </div>
          <TextArea name="summary" label="요약" rows={2} maxLength={200} defaultValue={p?.summary} />
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>About</legend>
          <TextArea
            name="about"
            label="소개 글"
            rows={8}
            defaultValue={p?.about.join('\n\n')}
            hint="빈 줄로 문단을 나눠요. 6문단까지."
          />
          <TextArea
            name="facts"
            label="한눈에 보기"
            rows={5}
            mono
            defaultValue={p?.facts.map((f) => `${f.label} | ${f.value}`).join('\n')}
            hint='한 줄에 "항목 | 내용" 형식으로. (예: 전공 | 정보보호학과)'
          />
          <TextArea
            name="now"
            label="요즘 하는 일"
            rows={4}
            mono
            defaultValue={p?.now.map((n) => [n.label, n.detail, n.href].filter((v) => v !== undefined).join(' | ')).join('\n')}
            hint='한 줄에 "이름 | 설명 | 링크(선택)" 형식으로. 링크는 /activity 같은 사이트 안 주소나 https:// 주소.'
          />
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>링크</legend>
          <div className={styles.formRow}>
            <TextField name="github" label="GitHub 주소" type="url" defaultValue={p?.links.github} />
            <TextField name="blog" label="블로그 주소" type="url" defaultValue={p?.links.blog} />
          </div>
          <TextField
            name="rss"
            label="블로그 RSS 주소"
            type="url"
            defaultValue={p?.links.rss}
            hint="최신 글 4개를 홈 화면에 보여줘요. 티스토리는 블로그 주소 뒤에 /rss, 네이버 블로그는 https://rss.blog.naver.com/아이디.xml. 비우면 블로그 섹션이 숨겨져요."
          />
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend>수업 프로젝트</legend>
          <div className={styles.formRow}>
            <TextField name="courseName" label="수업 이름" maxLength={60} defaultValue={p?.course.course} />
            <TextField name="courseTitle" label="프로젝트 이름" maxLength={60} defaultValue={p?.course.title} />
          </div>
          <TextArea name="courseDescription" label="설명" rows={3} maxLength={400} defaultValue={p?.course.description} />
          <div className={styles.formRow3}>
            <TextField name="repoUrl" label="저장소 주소" type="url" defaultValue={p?.course.repoUrl} />
            <TextField
              name="repoName"
              label="저장소 이름"
              defaultValue={p?.course.repoName}
              placeholder="사용자/저장소"
              hint="최근 커밋을 불러올 때 써요."
            />
            <TextField name="demoUrl" label="배포 주소" type="url" defaultValue={p?.course.demoUrl} />
          </div>
          <div className={styles.formRow}>
            <TextArea name="stack" label="사용 기술" rows={4} defaultValue={p?.course.stack.join('\n')} hint="한 줄에 하나씩." />
            <TextArea name="features" label="구현한 기능" rows={4} defaultValue={p?.course.features.join('\n')} hint="한 줄에 하나씩." />
          </div>
        </fieldset>
      </ActionForm>
    </>
  );
}
