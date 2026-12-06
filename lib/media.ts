import 'server-only';
// 관리자가 올린 이미지를 MongoDB GridFS에 저장한다.
// (Vercel 같은 서버리스 환경은 파일을 디스크에 저장해 둘 수 없어서 DB에 둔다)

import mongoose, { Types } from 'mongoose';
import { imageSize } from 'image-size';
import { connectDB } from './mongodb';
import { FormError, isObjectId } from './validation';

const BUCKET = 'media';
export const MEDIA_MAX_BYTES = 4 * 1024 * 1024;
const MAX_SIDE = 8000;

// 파일 이름 · 브라우저가 알려준 타입은 믿지 않고, 파일 내용(헤더)을 직접 읽어서 판단한다.
// SVG는 스크립트를 담을 수 있어서 받지 않는다.
const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

function bucket() {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB에 연결되지 않았습니다.');
  return new mongoose.mongo.GridFSBucket(db, { bucketName: BUCKET });
}

export async function saveImage(file: File) {
  if (!file || file.size === 0) throw new FormError('이미지 파일을 선택해주세요.');
  if (file.size > MEDIA_MAX_BYTES) throw new FormError('이미지는 4MB 이하만 올릴 수 있어요.');

  const buffer = Buffer.from(await file.arrayBuffer());
  let info: { width?: number; height?: number; type?: string };
  try {
    info = imageSize(buffer);
  } catch {
    throw new FormError('PNG, JPG, WEBP, GIF 이미지만 올릴 수 있어요.');
  }
  const contentType = info.type ? TYPES[info.type] : undefined;
  const { width = 0, height = 0 } = info;
  if (!contentType) throw new FormError('PNG, JPG, WEBP, GIF 이미지만 올릴 수 있어요.');
  if (!width || !height || width > MAX_SIDE || height > MAX_SIDE) {
    throw new FormError(`이미지 크기는 가로 · 세로 ${MAX_SIDE}px 이하여야 해요.`);
  }

  await connectDB();
  const id = new Types.ObjectId();
  await new Promise<void>((resolve, reject) => {
    const stream = bucket().openUploadStreamWithId(id, `${id}.${info.type}`, {
      metadata: { contentType, width, height, size: buffer.length },
    });
    stream.once('finish', () => resolve());
    stream.once('error', reject);
    stream.end(buffer);
  });

  return { src: `/media/${id}`, width, height };
}

const MEDIA_SRC = /^\/media\/([a-f0-9]{24})$/;

export const isMediaSrc = (src: string) => MEDIA_SRC.test(src);

export async function deleteImageBySrc(src: string) {
  const match = MEDIA_SRC.exec(src);
  if (!match) return;
  await connectDB();
  try {
    await bucket().delete(new Types.ObjectId(match[1]));
  } catch {
    // 이미 지워진 파일이면 무시
  }
}

export async function readImage(id: string) {
  if (!isObjectId(id)) return null;
  await connectDB();
  const files = await bucket().find({ _id: new Types.ObjectId(id) }).limit(1).toArray();
  const file = files[0];
  const contentType = file?.metadata?.contentType;
  if (!file || typeof contentType !== 'string' || !Object.values(TYPES).includes(contentType)) return null;

  const chunks: Buffer[] = [];
  for await (const chunk of bucket().openDownloadStream(file._id)) chunks.push(chunk as Buffer);
  return { data: Buffer.concat(chunks), contentType };
}
