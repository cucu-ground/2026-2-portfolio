import 'server-only';
// 관리자 화면용 읽기 (비공개 프로젝트 포함, DB 기준 · 대체 데이터 없음)

import { connectDB } from '../mongodb';
import { ensureSeeded, toActivity, toProfile, toProject, toSkillGroup, type Doc } from '../portfolio';
import { ProfileModel } from '@/models/Profile';
import { ProjectModel } from '@/models/Project';
import { ActivityModel } from '@/models/Activity';
import { SkillGroupModel } from '@/models/SkillGroup';
import { NotificationLogModel } from '@/models/NotificationLog';

async function ready() {
  await connectDB();
  await ensureSeeded();
}

export async function getAdminProjects() {
  await ready();
  const docs = await ProjectModel.find().sort({ order: 1, createdAt: 1 }).lean<Doc[]>();
  return docs.map(toProject);
}

export async function getAdminProject(slug: string) {
  await ready();
  const doc = await ProjectModel.findOne({ slug }).lean<Doc>();
  return doc ? toProject(doc) : null;
}

export async function getAdminActivities() {
  await ready();
  const docs = await ActivityModel.find().sort({ sortKey: -1, title: 1 }).lean<Doc[]>();
  return docs.map(toActivity);
}

export async function getAdminSkillGroups() {
  await ready();
  const docs = await SkillGroupModel.find().sort({ order: 1 }).lean<Doc[]>();
  return docs.map(toSkillGroup);
}

export async function getAdminProfile() {
  await ready();
  const doc = await ProfileModel.findOne({ key: 'main' }).lean<Doc>();
  return doc ? toProfile(doc) : null;
}

export async function getNotificationLogs(limit = 10) {
  await connectDB();
  const docs = await NotificationLogModel.find()
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean<{ _id: unknown; event: string; channel: 'email' | 'webhook'; status: 'sent' | 'failed'; detail: string; createdAt: Date }[]>();
  return docs.map((d) => ({
    id: String(d._id),
    event: d.event,
    channel: d.channel,
    status: d.status,
    detail: d.detail,
    createdAt: d.createdAt.toISOString(),
  }));
}
