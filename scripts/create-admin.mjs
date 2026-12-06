// 관리자 계정 만들기 / 비밀번호 다시 정하기
//
//   npm run create-admin
//
// .env.local의 MONGODB_URI에 연결해서 계정을 만든다. 비밀번호는 화면에 표시되지 않고, bcrypt 해시로만 저장된다.
// 같은 이메일이 이미 있으면 비밀번호를 새로 정할지 묻는다. (새로 정하면 로그인해 있던 세션은 모두 풀린다)
//
// 자동화(CI · 데모)용: ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME 환경변수를 주면 묻지 않고 바로 만든다.

import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

// .env.local → .env 순서로 읽는다 (이미 있는 환경변수는 덮어쓰지 않음)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(path.join(ROOT, file));
  } catch {
    // 파일이 없으면 건너뜀
  }
}

const MIN_PASSWORD = 10;

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // 입력한 글자를 화면에 그리지 않는다 (질문 문구만 출력)
      rl._writeToOutput = (text) => {
        if (text.includes(question)) rl.output.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

// lib/mongodb.ts와 같은 규칙: 주소에 DB 이름이 없으면 'portfolio'
function dbNameOption(uri) {
  const afterHosts = uri.replace(/^mongodb(\+srv)?:\/\/[^/?]*/, '');
  return /^\/[^/?]+/.test(afterHosts) ? {} : { dbName: 'portfolio' };
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI가 없습니다. .env.local에 넣은 뒤 다시 실행해주세요.');
    process.exit(1);
  }

  const auto = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD);
  if (!auto && !process.stdin.isTTY) {
    console.error('터미널에서 직접 실행하거나 ADMIN_EMAIL / ADMIN_PASSWORD 환경변수를 주세요.');
    process.exit(1);
  }

  const email = (auto ? process.env.ADMIN_EMAIL : await ask('관리자 이메일: ')).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('이메일 형식이 올바르지 않습니다.');
    process.exit(1);
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000, ...dbNameOption(uri) });
  const admins = mongoose.connection.collection('admins');
  await admins.createIndex({ email: 1 }, { unique: true });
  const existing = await admins.findOne({ email });

  if (existing && !auto) {
    const answer = await ask(`${email} 계정이 이미 있어요. 비밀번호를 새로 정할까요? (y/N) `);
    if (!/^y(es)?$/i.test(answer.trim())) {
      console.log('그대로 두었습니다.');
      await mongoose.disconnect();
      return;
    }
  }

  let password = process.env.ADMIN_PASSWORD ?? '';
  if (!auto) {
    password = await ask(`비밀번호 (${MIN_PASSWORD}자 이상, 화면에 보이지 않음): `, { hidden: true });
    const confirm = await ask('비밀번호 한 번 더: ', { hidden: true });
    if (password !== confirm) {
      console.error('두 비밀번호가 서로 다릅니다.');
      await mongoose.disconnect();
      process.exit(1);
    }
  }
  if (password.length < MIN_PASSWORD || password.length > 200) {
    console.error(`비밀번호는 ${MIN_PASSWORD}자 이상 200자 이하로 정해주세요.`);
    await mongoose.disconnect();
    process.exit(1);
  }

  const name = (process.env.ADMIN_NAME || (auto ? '' : await ask('표시 이름 (엔터 = 관리자): '))).trim().slice(0, 40) || '관리자';
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();

  if (existing) {
    await admins.updateOne({ _id: existing._id }, { $set: { passwordHash, name, passwordChangedAt: now, updatedAt: now } });
    console.log(`✓ ${email} 계정의 비밀번호를 새로 정했습니다. (로그인해 있던 세션은 모두 풀렸어요)`);
  } else {
    await admins.insertOne({ email, name, passwordHash, createdAt: now, updatedAt: now });
    console.log(`✓ 관리자 계정을 만들었습니다: ${email}`);
  }
  console.log('  /admin/login 에서 로그인할 수 있어요.');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('실패:', err instanceof Error ? err.message : err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
