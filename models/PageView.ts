import { Schema, model, models } from 'mongoose';

// 방문 기록 (쿠키 없이 수집)
// - visitor: 날짜 + IP + 브라우저 정보를 salt와 함께 해시한 값. 날마다 값이 바뀌어서 하루를 넘겨 같은 사람을 추적할 수 없다.
// - 같은 방문자가 같은 페이지를 30분 안에 다시 열면 한 번으로 센다 (bucket + unique 인덱스).
// - 1년이 지나면 MongoDB TTL 인덱스가 자동으로 지운다.
const pageViewSchema = new Schema({
  path: { type: String, required: true },
  kind: { type: String, enum: ['home', 'activity', 'guestbook', 'project'], required: true },
  slug: String,
  visitor: { type: String, required: true },
  day: { type: String, required: true }, // YYYY-MM-DD (한국 시간)
  bucket: { type: Number, required: true }, // 30분 단위 시간 구간 번호
  referrer: { type: String, default: '' }, // 다른 사이트에서 왔을 때 그 사이트의 호스트
  device: { type: String, enum: ['mobile', 'desktop'], default: 'desktop' },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 365 },
});

pageViewSchema.index({ visitor: 1, path: 1, bucket: 1 }, { unique: true });
pageViewSchema.index({ day: 1 });

export const PageViewModel = models.PageView || model('PageView', pageViewSchema);
