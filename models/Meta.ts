import { Schema, model, models } from 'mongoose';

// 내부 기록용 문서
// - key: 'seed'    초기 데이터(lib/content.ts)를 넣은 시각. 이 문서가 있으면 다시 넣지 않는다.
// - key: 'content' 예전 버전(코드 → DB 자동 동기화)에서 쓰던 기록. 지금은 읽지 않는다.
const metaSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    seededAt: Date,
    version: String,
    syncedAt: Date,
  },
  { timestamps: true },
);

export const MetaModel = models.Meta || model('Meta', metaSchema);
