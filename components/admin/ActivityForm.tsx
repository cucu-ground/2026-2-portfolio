import type { Activity, Project } from '@/lib/types';
import { ACTIVITY_CATEGORIES } from '@/lib/categories';
import { saveActivityAction } from '@/lib/admin/actions';
import { ActionForm } from './ActionForm';
import { CheckboxField, SelectField, TextArea, TextField } from './Fields';
import styles from './admin.module.css';

export function ActivityForm({ activity, projects }: { activity?: Activity; projects: Pick<Project, 'slug' | 'title'>[] }) {
  return (
    <ActionForm
      action={saveActivityAction.bind(null, activity?.key ?? null)}
      submitLabel={activity ? '저장' : '활동 추가'}
      resetOnSuccess={!activity}
      compact
    >
      <div className={styles.formRow3}>
        <SelectField
          name="category"
          label="분류"
          defaultValue={activity?.category ?? 'external'}
          options={ACTIVITY_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
        />
        <TextField name="title" label="활동 이름" required maxLength={80} defaultValue={activity?.title} />
        <TextField name="period" label="기간 (표시용)" maxLength={40} defaultValue={activity?.period} placeholder="2026.03 – 2026.06" />
      </div>
      <div className={styles.formRow3}>
        <TextField
          name="sortKey"
          label="정렬 기준 날짜"
          type="date"
          defaultValue={activity?.sortKey}
          hint="최근 날짜가 위에 와요. 비우면 맨 아래."
        />
        <SelectField
          name="projectSlug"
          label="연결할 프로젝트"
          defaultValue={activity?.projectSlug ?? ''}
          options={[{ value: '', label: '없음' }, ...projects.map((p) => ({ value: p.slug, label: p.title }))]}
          hint="연결하면 활동 목록에서 프로젝트 상세로 이동할 수 있어요."
        />
        <div style={{ alignSelf: 'center' }}>
          <CheckboxField name="ongoing" label="진행 중" defaultChecked={activity?.ongoing} />
        </div>
      </div>
      <TextArea name="description" label="설명" rows={2} maxLength={300} defaultValue={activity?.description} />
    </ActionForm>
  );
}
