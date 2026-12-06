'use client';

import { useId, useState, type ReactNode } from 'react';
import { Markdown } from '../Markdown';
import { useFieldError } from './ActionForm';
import styles from './admin.module.css';

type Base = { name: string; label: string; hint?: ReactNode; required?: boolean };

function FieldShell({ id, label, hint, error, required, children }: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label}
        {/* 필수 여부는 입력칸의 required 속성으로 읽어주므로 별표는 화면에만 보인다 */}
        {required && (
          <span className={styles.req} aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}

const describedBy = (id: string, hint: unknown, error: unknown) =>
  [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

export function TextField({
  name,
  label,
  hint,
  required,
  defaultValue,
  type = 'text',
  maxLength,
  placeholder,
  autoComplete,
}: Base & { defaultValue?: string; type?: string; maxLength?: number; placeholder?: string; autoComplete?: string }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} required={required}>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
      />
    </FieldShell>
  );
}

export function TextArea({
  name,
  label,
  hint,
  required,
  defaultValue,
  rows = 4,
  maxLength,
  placeholder,
  mono = false,
}: Base & { defaultValue?: string; rows?: number; maxLength?: number; placeholder?: string; mono?: boolean }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        maxLength={maxLength}
        placeholder={placeholder}
        required={required}
        className={mono ? styles.mono : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
      />
    </FieldShell>
  );
}

export function SelectField({
  name,
  label,
  hint,
  defaultValue,
  options,
}: Base & { defaultValue?: string; options: { value: string; label: string }[] }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select id={id} name={name} defaultValue={defaultValue} aria-invalid={Boolean(error)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function CheckboxField({ name, label, hint, defaultChecked }: Base & { defaultChecked?: boolean }) {
  const id = useId();
  return (
    <div className={styles.check}>
      <input id={id} name={name} type="checkbox" defaultChecked={defaultChecked} value="on" />
      <label htmlFor={id}>
        {label}
        {hint && <span className={styles.hint}> {hint}</span>}
      </label>
    </div>
  );
}

export function FileField({ name, label, hint, accept }: Base & { accept: string }) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input id={id} name={name} type="file" accept={accept} aria-invalid={Boolean(error)} />
    </FieldShell>
  );
}

// Markdown 입력 + 미리보기
export function MarkdownField({ name, label, hint, defaultValue = '' }: Base & { defaultValue?: string }) {
  const id = useId();
  const error = useFieldError(name);
  const [value, setValue] = useState(defaultValue);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className={styles.mdTabs} role="tablist" aria-label={`${label} 보기 방식`}>
        <button type="button" role="tab" aria-selected={tab === 'write'} onClick={() => setTab('write')}>
          작성
        </button>
        <button type="button" role="tab" aria-selected={tab === 'preview'} onClick={() => setTab('preview')}>
          미리보기
        </button>
      </div>
      {/* 미리보기 중에도 값이 폼에 함께 전송되도록 textarea는 숨기기만 한다 */}
      <textarea
        id={id}
        name={name}
        rows={14}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={styles.mono}
        hidden={tab !== 'write'}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
      />
      {tab === 'preview' && (
        <div className={styles.mdPreview}>
          {value.trim() ? <Markdown>{value}</Markdown> : <p className={styles.hint}>미리 볼 내용이 없어요.</p>}
        </div>
      )}
    </FieldShell>
  );
}
