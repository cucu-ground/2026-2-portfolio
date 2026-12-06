// 관리자 로그인 (NextAuth v5 / Auth.js)
// - 이메일 · 비밀번호 로그인만 있고 회원가입은 없다. 계정은 `npm run create-admin`으로 만든다.
// - 비밀번호는 bcrypt 해시로만 저장한다.
// - 세션은 JWT(암호화된 httpOnly 쿠키)로 8시간 유지된다.

import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { connectDB, hasMongoUri } from '@/lib/mongodb';
import { AdminModel } from '@/models/Admin';

declare module 'next-auth' {
  interface Session {
    user: { id: string } & DefaultSession['user'];
    loginAt?: number;
  }
}

export const SESSION_MAX_AGE = 8 * 60 * 60;

// 없는 이메일로 로그인할 때도 같은 시간만큼 비교해서, 응답 속도로 계정 존재 여부를 알 수 없게 한다.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-not-a-real-password', 12);

type AdminDoc = { _id: unknown; email: string; name?: string; passwordHash: string };

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Vercel 등 신뢰할 수 있는 프록시 뒤에서 실행되므로 요청의 Host 헤더로 주소를 판단한다.
  trustHost: true,
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE },
  pages: { signIn: '/admin/login', error: '/admin/login' },
  logger: {
    error(error) {
      // 만료 · 위조된 쿠키나 AUTH_SECRET 교체로 세션을 풀 수 없는 경우는 로그인 안 한 상태로 처리되는 흔한 일이라 한 줄로만 남긴다.
      const type = (error as { type?: string }).type;
      if (type === 'JWTSessionError') {
        console.warn('[auth] 세션 쿠키를 확인할 수 없어 로그인하지 않은 상태로 처리했습니다.');
        return;
      }
      // 틀린 비밀번호 · 없는 계정으로 로그인 시도 (화면에는 안내 문구가 나가므로 스택은 남기지 않는다)
      if (type === 'CredentialsSignin') {
        console.warn('[auth] 로그인 실패: 이메일 또는 비밀번호가 맞지 않습니다.');
        return;
      }
      console.error('[auth]', error);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const email = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase().slice(0, 200) : '';
        const password = typeof raw?.password === 'string' ? raw.password.slice(0, 200) : '';
        if (!email || !password || !hasMongoUri()) return null;

        await connectDB();
        const admin = await AdminModel.findOne({ email }).select('+passwordHash').lean<AdminDoc>();
        const ok = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);
        if (!admin || !ok) return null;

        await AdminModel.updateOne({ _id: admin._id }, { $set: { lastLoginAt: new Date() } });
        return { id: String(admin._id), email: admin.email, name: admin.name ?? '관리자' };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) {
        token.adminId = user.id;
        token.loginAt = Date.now();
      }
      return token;
    },
    session({ session, token }) {
      if (typeof token.adminId === 'string') session.user.id = token.adminId;
      session.loginAt = typeof token.loginAt === 'number' ? token.loginAt : undefined;
      return session;
    },
  },
});
