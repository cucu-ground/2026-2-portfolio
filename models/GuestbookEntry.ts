import { Schema, model, models } from 'mongoose';

const guestbookEntrySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 20 },
    message: { type: String, required: true, trim: true, maxlength: 300 },
    // 수정 · 삭제용 비밀번호의 bcrypt 해시. 기본 조회에서는 빠지고 비교할 때만 명시적으로 가져온다.
    passwordHash: { type: String, select: false },
    editedAt: Date,
    // 관리자가 숨긴 글 (공개 목록에서만 빠지고 DB에는 남아 있음)
    hidden: { type: Boolean, default: false },
    // 관리자가 확인했는지 (새 글 / 수정된 글 표시용)
    adminSeen: { type: Boolean, default: false },
    // 주인장 답글
    reply: {
      type: new Schema(
        {
          message: { type: String, required: true, maxlength: 500 },
          createdAt: { type: Date, required: true },
          updatedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
      default: undefined,
    },
  },
  { timestamps: true },
);

// 공개 목록: 숨기지 않은 글을 최신순으로 커서 페이지네이션
guestbookEntrySchema.index({ hidden: 1, createdAt: -1, _id: -1 });
guestbookEntrySchema.index({ createdAt: -1 });

export const GuestbookEntryModel = models.GuestbookEntry || model('GuestbookEntry', guestbookEntrySchema);
