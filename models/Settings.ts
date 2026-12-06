import { Schema, model, models } from 'mongoose';

// 사이트 설정 (문서 하나, key: 'main')
// 메일 비밀번호 같은 비밀 값은 DB가 아니라 환경변수에만 둔다.
const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    notifyOnGuestbook: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const SettingsModel = models.Settings || model('Settings', settingsSchema);
