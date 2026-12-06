import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin-auth';
import { getAdminSkillGroups } from '@/lib/admin/data';
import { deleteSkillGroupAction, moveSkillGroupAction, saveSkillGroupAction } from '@/lib/admin/actions';
import type { SkillGroup } from '@/lib/types';
import { ActionForm } from '@/components/admin/ActionForm';
import { TextArea, TextField } from '@/components/admin/Fields';
import { SubmitButton } from '@/components/admin/SubmitButton';
import styles from '@/components/admin/admin.module.css';

export const metadata: Metadata = { title: '기술' };

function SkillForm({ group }: { group?: SkillGroup }) {
  return (
    <ActionForm
      action={saveSkillGroupAction.bind(null, group?.key ?? null)}
      submitLabel={group ? '저장' : '분류 추가'}
      resetOnSuccess={!group}
      compact
    >
      <div className={styles.formRow}>
        <TextField name="title" label="분류 이름" required maxLength={60} defaultValue={group?.title} placeholder="Web" />
        <TextField name="description" label="설명" maxLength={120} defaultValue={group?.description} />
      </div>
      <TextArea
        name="items"
        label="항목"
        rows={4}
        required
        defaultValue={group?.items.map((i) => i.name).join('\n')}
        hint="한 줄에 하나씩. 30개까지."
      />
    </ActionForm>
  );
}

export default async function AdminSkillsPage() {
  await requireAdmin();
  const groups = await getAdminSkillGroups();

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>기술</h1>
          <p className={styles.pageDesc}>홈 화면 Skills 섹션에 순서대로 보여요.</p>
        </div>
      </div>

      <section className={styles.panel}>
        <h2 className={styles.sectionTitle}>새 분류 추가</h2>
        <SkillForm />
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>분류 ({groups.length})</h2>
        {groups.length === 0 ? (
          <p className={styles.empty}>아직 등록된 기술이 없어요.</p>
        ) : (
          <ul className={styles.entryList}>
            {groups.map((g) => (
              <li key={g.key} className={styles.entry}>
                <div className={styles.entryHead}>
                  <form action={moveSkillGroupAction.bind(null, g.key, 'up')}>
                    <SubmitButton className={styles.iconBtn} label={`${g.title} 위로`}>
                      ↑
                    </SubmitButton>
                  </form>
                  <form action={moveSkillGroupAction.bind(null, g.key, 'down')}>
                    <SubmitButton className={styles.iconBtn} label={`${g.title} 아래로`}>
                      ↓
                    </SubmitButton>
                  </form>
                  <b>{g.title}</b>
                  <span>{g.items.map((i) => i.name).join(', ')}</span>
                  <form style={{ marginLeft: 'auto' }} action={deleteSkillGroupAction.bind(null, g.key)}>
                    <SubmitButton
                      className={`btn ${styles.btnSmall} ${styles.btnDanger}`}
                      confirmMessage={`"${g.title}" 분류를 삭제할까요?`}
                    >
                      삭제
                    </SubmitButton>
                  </form>
                </div>
                <details className={styles.details}>
                  <summary>수정</summary>
                  <SkillForm group={g} />
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
