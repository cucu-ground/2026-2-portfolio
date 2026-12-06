import 'server-only';
import { connectDB } from './mongodb';
import { SettingsModel } from '@/models/Settings';

export type SiteSettings = { notifyOnGuestbook: boolean };

export async function getSettings(): Promise<SiteSettings> {
  await connectDB();
  const doc = await SettingsModel.findOne({ key: 'main' }).lean<{ notifyOnGuestbook?: boolean }>();
  return { notifyOnGuestbook: doc?.notifyOnGuestbook !== false };
}

export async function updateSettings(patch: Partial<SiteSettings>) {
  await connectDB();
  await SettingsModel.updateOne({ key: 'main' }, { $set: { key: 'main', ...patch } }, { upsert: true });
}
