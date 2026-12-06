import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { connectDB } from './mongodb';
import { RateLimitModel } from '@/models/RateLimit';

const WINDOW_MS = 10 * 60 * 1000;

// 요청한 클라이언트의 IP (Vercel은 x-forwarded-for의 첫 값을 실제 접속 IP로 덮어써서 위조할 수 없다)
export async function clientIp() {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'unknown').trim();
}

export function hashSalt() {
  return process.env.RATE_LIMIT_SALT || 'cucu-portfolio';
}

// 요청한 클라이언트를 IP 해시로 식별한다. (IP 원문은 저장하지 않음)
async function clientHash() {
  return createHash('sha256').update(`${hashSalt()}:${await clientIp()}`).digest('hex');
}

// 10분 동안 bucket별 limit회까지 허용. 허용되면 true를 반환한다.
// 먼저 기록을 남기고 센다: 동시에 여러 요청이 와도 한도를 넘겨 허용되지 않는다(넘치면 모두 거절 쪽으로 동작).
export async function consumeRateLimit(bucket: string, limit: number) {
  await connectDB();
  const hash = await clientHash();
  const doc = await RateLimitModel.create({ bucket, clientHash: hash });
  const since = new Date(Date.now() - WINDOW_MS);
  const used = await RateLimitModel.countDocuments({ bucket, clientHash: hash, createdAt: { $gte: since } });
  if (used > limit) {
    await RateLimitModel.deleteOne({ _id: doc._id });
    return false;
  }
  return true;
}
