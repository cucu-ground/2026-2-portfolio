import 'server-only';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { connection } from 'next/server';
import { connectDB } from './mongodb';
import { isObjectId } from './validation';
import { GuestbookEntryModel } from '@/models/GuestbookEntry';
import type { AdminGuestbookEntry, GuestbookEntry, GuestbookPage } from './types';

export const GUESTBOOK_PAGE_SIZE = 10;

type EntryDoc = {
  _id: Types.ObjectId;
  name: string;
  message: string;
  createdAt?: Date;
  editedAt?: Date;
  passwordHash?: string;
  hidden?: boolean;
  adminSeen?: boolean;
  reply?: { message: string; createdAt: Date; updatedAt: Date };
};

const iso = (d?: Date) => (d ?? new Date()).toISOString();

// 비밀번호 해시는 절대 화면으로 보내지 않는다. 있는지 여부(editable)만 넘긴다.
function toEntry(doc: EntryDoc): GuestbookEntry {
  return {
    id: String(doc._id),
    name: doc.name,
    message: doc.message,
    createdAt: iso(doc.createdAt),
    ...(doc.editedAt ? { editedAt: iso(doc.editedAt) } : {}),
    ...(doc.reply
      ? { reply: { message: doc.reply.message, createdAt: iso(doc.reply.createdAt), updatedAt: iso(doc.reply.updatedAt) } }
      : {}),
    editable: Boolean(doc.passwordHash),
  };
}

function toAdminEntry(doc: EntryDoc): AdminGuestbookEntry {
  return { ...toEntry(doc), hidden: Boolean(doc.hidden), adminSeen: Boolean(doc.adminSeen) };
}

// 목록에 필요한 필드만 (passwordHash는 있는지 확인용으로만 가져와서 toEntry에서 버림)
const LIST_FIELDS = '+passwordHash name message createdAt editedAt reply hidden adminSeen';

// ---------- 커서 (마지막으로 본 글의 작성 시각 + id) ----------
// skip 방식과 달리 새 글이 중간에 생겨도 같은 글이 두 번 나오거나 빠지지 않는다.

export function encodeCursor(doc: { createdAt?: Date; _id: Types.ObjectId }) {
  return Buffer.from(`${(doc.createdAt ?? new Date()).getTime()}:${String(doc._id)}`).toString('base64url');
}

export function decodeCursor(cursor: unknown): { time: Date; id: Types.ObjectId } | null {
  if (typeof cursor !== 'string' || cursor.length > 64) return null;
  const [ms, id] = Buffer.from(cursor, 'base64url').toString('utf8').split(':');
  const time = Number(ms);
  if (!Number.isSafeInteger(time) || !isObjectId(id)) return null;
  return { time: new Date(time), id: new Types.ObjectId(id) };
}

const PUBLIC = { hidden: { $ne: true } };

// ---------- 공개 ----------

export async function getGuestbookPage(cursor?: string | null, limit = GUESTBOOK_PAGE_SIZE): Promise<GuestbookPage> {
  await connection();
  await connectDB();

  const after = cursor ? decodeCursor(cursor) : null;
  const filter = after
    ? {
        ...PUBLIC,
        $or: [{ createdAt: { $lt: after.time } }, { createdAt: after.time, _id: { $lt: after.id } }],
      }
    : PUBLIC;

  const [docs, total] = await Promise.all([
    // 하나 더 가져와서 다음 페이지가 있는지 확인
    GuestbookEntryModel.find(filter).select(LIST_FIELDS).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean<EntryDoc[]>(),
    GuestbookEntryModel.countDocuments(PUBLIC),
  ]);

  const page = docs.slice(0, limit);
  const hasMore = docs.length > limit;
  return {
    entries: page.map(toEntry),
    nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1]) : null,
    total,
  };
}

export async function createGuestbookEntry(input: { name: string; message: string; password: string }) {
  await connectDB();
  // 값은 Server Action에서 문자열로 검증한 뒤 넘어온다. 객체를 직접 만들어 넣으므로
  // 사용자 입력이 쿼리 연산자($gt 등)로 해석될 여지가 없다.
  const passwordHash = await bcrypt.hash(input.password, 10);
  const doc = await GuestbookEntryModel.create({ name: input.name, message: input.message, passwordHash });
  return toEntry(doc.toObject() as EntryDoc);
}

// 작성자 비밀번호 확인. 글이 없거나, 숨겨졌거나, 비밀번호가 없으면 같은 결과(false)를 돌려준다.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

async function verifyEntryPassword(id: string, password: string) {
  if (!isObjectId(id)) return null;
  await connectDB();
  const doc = await GuestbookEntryModel.findOne({ _id: id, ...PUBLIC }).select('+passwordHash').lean<EntryDoc>();
  // 글이 없을 때도 비교를 한 번 해서, 응답 시간으로 글의 존재 여부를 알 수 없게 한다.
  const ok = await bcrypt.compare(password, doc?.passwordHash ?? DUMMY_HASH);
  return ok && doc?.passwordHash ? doc : null;
}

export async function updateGuestbookEntryByAuthor(id: string, password: string, message: string) {
  const doc = await verifyEntryPassword(id, password);
  if (!doc) return null;
  const updated = await GuestbookEntryModel.findByIdAndUpdate(
    doc._id,
    // 내용이 바뀌었으니 관리자에게 다시 확인 표시
    { $set: { message, editedAt: new Date(), adminSeen: false } },
    { returnDocument: 'after' },
  )
    .select(LIST_FIELDS)
    .lean<EntryDoc>();
  return updated ? toEntry(updated) : null;
}

export async function deleteGuestbookEntryByAuthor(id: string, password: string) {
  const doc = await verifyEntryPassword(id, password);
  if (!doc) return false;
  await GuestbookEntryModel.deleteOne({ _id: doc._id });
  return true;
}

// ---------- 관리자 ----------

export type AdminGuestbookFilter = 'all' | 'new' | 'hidden';

export async function getAdminGuestbook(filter: AdminGuestbookFilter, page: number, perPage = 20) {
  await connectDB();
  const query = filter === 'new' ? { adminSeen: { $ne: true } } : filter === 'hidden' ? { hidden: true } : {};
  const [docs, total, counts] = await Promise.all([
    GuestbookEntryModel.find(query)
      .select(LIST_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage)
      .lean<EntryDoc[]>(),
    GuestbookEntryModel.countDocuments(query),
    getGuestbookCounts(),
  ]);
  return { entries: docs.map(toAdminEntry), total, pages: Math.max(1, Math.ceil(total / perPage)), counts };
}

export async function getGuestbookCounts() {
  await connectDB();
  const [all, unseen, hidden] = await Promise.all([
    GuestbookEntryModel.estimatedDocumentCount(),
    GuestbookEntryModel.countDocuments({ adminSeen: { $ne: true } }),
    GuestbookEntryModel.countDocuments({ hidden: true }),
  ]);
  return { all, unseen, hidden };
}

export async function getRecentGuestbookForAdmin(limit = 5) {
  await connectDB();
  const docs = await GuestbookEntryModel.find().select(LIST_FIELDS).sort({ createdAt: -1 }).limit(limit).lean<EntryDoc[]>();
  return docs.map(toAdminEntry);
}

export async function setGuestbookHidden(id: string, hidden: boolean) {
  await connectDB();
  const res = await GuestbookEntryModel.updateOne({ _id: id }, { $set: { hidden, adminSeen: true } });
  return res.matchedCount > 0;
}

export async function deleteGuestbookEntry(id: string) {
  await connectDB();
  const res = await GuestbookEntryModel.deleteOne({ _id: id });
  return res.deletedCount > 0;
}

export async function setGuestbookReply(id: string, message: string | null) {
  await connectDB();
  if (message === null) {
    const res = await GuestbookEntryModel.updateOne({ _id: id }, { $unset: { reply: '' }, $set: { adminSeen: true } });
    return res.matchedCount > 0;
  }
  const now = new Date();
  const existing = await GuestbookEntryModel.findById(id).select('reply').lean<EntryDoc>();
  if (!existing) return false;
  await GuestbookEntryModel.updateOne(
    { _id: id },
    {
      $set: {
        reply: { message, createdAt: existing.reply?.createdAt ?? now, updatedAt: now },
        adminSeen: true,
      },
    },
  );
  return true;
}

export async function markGuestbookSeen(id?: string) {
  await connectDB();
  if (id) await GuestbookEntryModel.updateOne({ _id: id }, { $set: { adminSeen: true } });
  else await GuestbookEntryModel.updateMany({ adminSeen: { $ne: true } }, { $set: { adminSeen: true } });
}
