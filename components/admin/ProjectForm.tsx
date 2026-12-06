import type { Project } from '@/lib/types';
import { saveProjectAction } from '@/lib/admin/actions';
import { ActionForm } from './ActionForm';
import { CheckboxField, MarkdownField, TextArea, TextField } from './Fields';
import styles from './admin.module.css';

// 프로젝트 만들기 · 수정 공통 폼
export function ProjectForm({ project }: { project?: Project }) {
  const action = saveProjectAction.bind(null, project?.slug ?? null);
  return (
    <ActionForm action={action} submitLabel={project ? '저장' : '프로젝트 만들기'}>
      <fieldset className={styles.fieldset}>
        <legend>기본 정보</legend>
        <div className={styles.formRow}>
          <TextField name="title" label="제목" required maxLength={100} defaultValue={project?.title} />
          <TextField
            name="slug"
            label="주소 이름"
            required
            maxLength={64}
            defaultValue={project?.slug}
            placeholder="my-project"
            hint={
              <>
                상세 페이지 주소가 <code className={styles.code}>/projects/주소이름</code>이 돼요. 영문 소문자 · 숫자 · 하이픈만.
              </>
            }
          />
        </div>
        <TextField
          name="tags"
          label="태그"
          defaultValue={project?.tags.join(', ')}
          placeholder="Next.js, MongoDB"
          hint="쉼표(,)로 구분해요. 12개까지."
        />
        <TextArea name="description" label="한 줄 소개" rows={2} maxLength={400} defaultValue={project?.description} />
        <TextArea
          name="results"
          label="결과 · 성과"
          rows={4}
          defaultValue={project?.results.join('\n')}
          hint="한 줄에 하나씩. 홈 화면 카드와 상세 페이지에 목록으로 표시돼요."
        />
        <CheckboxField
          name="published"
          label="사이트에 공개"
          hint="끄면 홈 · 상세 페이지 · 사이트맵에서 빠져요. (관리자 화면에서는 계속 보임)"
          defaultChecked={project?.published ?? true}
        />
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>상세 페이지</legend>
        <div className={styles.formRow}>
          <TextField name="period" label="기간" maxLength={50} defaultValue={project?.period} placeholder="2026.03 – 2026.06" />
          <TextField name="role" label="역할" maxLength={80} defaultValue={project?.role} placeholder="팀장 · 백엔드" />
        </div>
        <TextArea
          name="links"
          label="링크"
          rows={3}
          mono
          defaultValue={project?.links.map((l) => `${l.label} | ${l.url}`).join('\n')}
          placeholder={'GitHub | https://github.com/...\n발표 자료 | https://...'}
          hint='한 줄에 "이름 | https://주소" 형식으로. 8개까지.'
        />
        <MarkdownField
          name="body"
          label="상세 내용 (Markdown)"
          defaultValue={project?.body}
          hint={
            <>
              ## 제목, **굵게**, - 목록, 표, ``` 코드 ``` 를 쓸 수 있어요. HTML 태그는 표시되지 않고, 이미지는 아래에서 올린
              이미지의 주소만 쓸 수 있어요. (예: <code className={styles.code}>![설명](/media/…)</code>)
            </>
          }
        />
      </fieldset>
    </ActionForm>
  );
}
