import { Schema, model, models } from 'mongoose';

// 관리자 계정. 회원가입 화면은 없고 `npm run create-admin` 스크립트로만 만든다.
const adminSchema = new Schema(
  {
    // 로그인 아이디 (영문 소문자 · 숫자 · . _ - @, 3~50자)
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, default: '관리자' },
    passwordHash: { type: String, required: true, select: false },
    lastLoginAt: Date,
    // 비밀번호를 바꾼 시각. 이보다 먼저 로그인한 세션은 모두 무효가 된다.
    passwordChangedAt: Date,
  },
  { timestamps: true },
);

export const AdminModel = models.Admin || model('Admin', adminSchema);
