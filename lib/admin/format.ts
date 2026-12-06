// 관리자 화면 날짜 표시 (한국 시간)
export const kstDateTime = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });

export const kstDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium' });

export const formatNumber = (n: number) => n.toLocaleString('ko-KR');
