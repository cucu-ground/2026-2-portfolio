import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { connectDB, hasMongoUri } from './mongodb';
import { isObjectId } from './validation';
import { AdminModel } from '@/models/Admin';

export type AdminUser = { id: string; username: string; name: string };

type AdminDoc = { username: string; name?: string; passwordChangedAt?: Date };

// 실제 권한 확인 (proxy.ts는 쿠키가 있는지만 보는 1차 확인이다)
// - 세션의 관리자 id가 DB에 아직 있는지
// - 비밀번호를 바꾼 뒤에 로그인한 세션인지
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  if (!hasMongoUri()) return null;
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !isObjectId(id)) return null;

  await connectDB();
  const admin = await AdminModel.findById(id).lean<AdminDoc>();
  if (!admin) return null;
  if (admin.passwordChangedAt && (!session.loginAt || admin.passwordChangedAt.getTime() > session.loginAt)) {
    return null;
  }
  return { id, username: admin.username, name: admin.name ?? '관리자' };
});

// 관리자 화면 · 관리자 Server Action의 맨 처음에 호출한다.
// Server Action은 화면을 거치지 않고 직접 호출할 수 있으므로 화면에서 버튼을 숨기는 것만으로는 부족하다.
export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect('/admin/login');
  return admin;
}
