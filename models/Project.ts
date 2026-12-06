import { Schema, model, models } from 'mongoose';

const projectSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    order: { type: Number, default: 0 },
    title: { type: String, required: true },
    tags: [String],
    description: { type: String, default: '' },
    results: [String],
    images: [{ _id: false, src: String, alt: String, width: Number, height: Number }],
    // 상세 페이지용
    period: { type: String, default: '' },
    role: { type: String, default: '' },
    links: [{ _id: false, label: String, url: String }],
    body: { type: String, default: '' }, // Markdown
    // false면 공개 화면에서 숨김 (관리자 페이지에서만 보임)
    published: { type: Boolean, default: true },
    // 방문자가 누른 좋아요 수 (관리자 수정으로 덮어쓰지 않음)
    likes: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

projectSchema.index({ published: 1, order: 1 });

export const ProjectModel = models.Project || model('Project', projectSchema);
