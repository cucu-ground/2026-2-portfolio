import { Schema, model, models } from 'mongoose';

// 알림 발송 기록 (관리자 페이지에서 메일 설정이 제대로 됐는지 확인하는 용도, 90일 뒤 자동 삭제)
const notificationLogSchema = new Schema({
  event: { type: String, required: true }, // 'guestbook' | 'test'
  channel: { type: String, enum: ['email', 'webhook'], required: true },
  status: { type: String, enum: ['sent', 'failed'], required: true },
  detail: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
});

notificationLogSchema.index({ createdAt: -1 });

export const NotificationLogModel = models.NotificationLog || model('NotificationLog', notificationLogSchema);
