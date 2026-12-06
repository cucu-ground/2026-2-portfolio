// 관리자 폼 결과 (서버 · 클라이언트 공통 타입)
export type ActionState = {
  status: 'idle' | 'success' | 'error';
  message: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
  // 같은 메시지가 연달아 와도 화면이 반응하도록
  at?: number;
};

export const ok = (message: string, redirectTo?: string): ActionState => ({
  status: 'success',
  message,
  redirectTo,
  at: Date.now(),
});

export const fail = (message: string, fieldErrors?: Record<string, string>): ActionState => ({
  status: 'error',
  message,
  fieldErrors,
  at: Date.now(),
});
