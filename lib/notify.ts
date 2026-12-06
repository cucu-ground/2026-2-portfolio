import 'server-only';
// 새 방명록 알림
// - 이메일: Gmail(앱 비밀번호) 또는 일반 SMTP 서버
// - 웹훅: Discord · Slack 채널 (또는 JSON을 받는 아무 주소)
// 비밀번호 같은 값은 환경변수에만 두고 DB에는 저장하지 않는다. 발송 결과는 관리자 페이지에서 볼 수 있게 기록한다.

import nodemailer, { type Transporter } from 'nodemailer';
import { connectDB } from './mongodb';
import { getSettings } from './settings';
import { siteUrl } from './site';
import { isFetchableUrl } from './validation';
import { NotificationLogModel } from '@/models/NotificationLog';
import type { GuestbookEntry } from './types';

type NotifyEvent = 'guestbook' | 'test';

export type NotificationMessage = {
  subject: string;
  title: string;
  fields: { label: string; value: string }[];
  body: string;
  link: string;
};

// ---------- 설정 읽기 ----------

type EmailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  to: string[];
};

const list = (v?: string) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

function emailConfig(): EmailConfig | null {
  const env = process.env;
  // Gmail 간편 설정: 주소와 앱 비밀번호(16자리)만 넣으면 된다.
  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
    return {
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: env.GMAIL_USER,
      pass: env.GMAIL_APP_PASSWORD.replace(/\s+/g, ''),
      from: env.NOTIFY_EMAIL_FROM || env.GMAIL_USER,
      to: list(env.NOTIFY_EMAIL_TO).length ? list(env.NOTIFY_EMAIL_TO) : [env.GMAIL_USER],
    };
  }
  if (env.SMTP_HOST && list(env.NOTIFY_EMAIL_TO).length) {
    const port = Number(env.SMTP_PORT || 587);
    return {
      host: env.SMTP_HOST,
      port,
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
      user: env.SMTP_USER ?? '',
      pass: env.SMTP_PASS ?? '',
      from: env.NOTIFY_EMAIL_FROM || env.SMTP_USER || 'portfolio@localhost',
      to: list(env.NOTIFY_EMAIL_TO),
    };
  }
  return null;
}

function webhookUrl() {
  const url = process.env.NOTIFY_WEBHOOK_URL?.trim();
  return url && isFetchableUrl(url) ? url : null;
}

// 관리자 화면 표시용 (비밀 값은 가린다)
const maskEmail = (email: string) => email.replace(/^(.{2})[^@]*(@.*)$/, '$1***$2');

export function getChannelStatus() {
  const email = emailConfig();
  const webhook = webhookUrl();
  let webhookLabel = '';
  if (webhook) {
    const host = new URL(webhook).hostname;
    webhookLabel = /discord(app)?\.com$/.test(host) ? 'Discord' : host === 'hooks.slack.com' ? 'Slack' : host;
  }
  return {
    email: email ? { provider: email.host === 'smtp.gmail.com' ? 'Gmail' : email.host, to: email.to.map(maskEmail) } : null,
    webhook: webhook ? { label: webhookLabel } : null,
  };
}

// ---------- 보내기 ----------

let cachedTransport: { key: string; transport: Transporter } | null = null;

function transportFor(config: EmailConfig) {
  const key = `${config.host}:${config.port}:${config.user}`;
  if (cachedTransport?.key !== key) {
    cachedTransport = {
      key,
      transport: nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: config.user ? { user: config.user, pass: config.pass } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      }),
    };
  }
  return cachedTransport.transport;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function emailHtml(msg: NotificationMessage) {
  // 방문자가 쓴 글이 들어가므로 모든 값을 이스케이프한다.
  const rows = msg.fields
    .map(
      (f) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#6b6b68;white-space:nowrap">${escapeHtml(f.label)}</td><td style="padding:4px 0">${escapeHtml(f.value)}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f6f4;font-family:-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#141414">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e3e3df;border-radius:10px;padding:24px">
<p style="margin:0 0 4px;font-size:13px;color:#256abf">cucu portfolio</p>
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(msg.title)}</h1>
<table style="font-size:14px;border-collapse:collapse;margin-bottom:16px">${rows}</table>
<div style="white-space:pre-wrap;font-size:15px;line-height:1.7;padding:16px;background:#f6f6f4;border-radius:8px">${escapeHtml(msg.body)}</div>
<p style="margin:20px 0 0"><a href="${escapeHtml(msg.link)}" style="display:inline-block;padding:10px 16px;background:#141414;color:#fff;border-radius:999px;text-decoration:none;font-size:14px">관리자 페이지에서 보기</a></p>
</div></body></html>`;
}

function emailText(msg: NotificationMessage) {
  return [msg.title, '', ...msg.fields.map((f) => `${f.label}: ${f.value}`), '', msg.body, '', msg.link].join('\n');
}

async function sendEmail(config: EmailConfig, msg: NotificationMessage) {
  await transportFor(config).sendMail({
    from: { name: 'cucu portfolio', address: config.from },
    to: config.to,
    subject: msg.subject,
    text: emailText(msg),
    html: emailHtml(msg),
  });
}

function webhookPayload(url: string, msg: NotificationMessage) {
  const host = new URL(url).hostname;
  if (/discord(app)?\.com$/.test(host)) {
    return {
      username: 'cucu portfolio',
      // 방문자가 @everyone 같은 멘션을 써도 아무도 호출되지 않게 막는다.
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: msg.title.slice(0, 256),
          url: msg.link,
          description: msg.body.slice(0, 4000),
          color: 0x256abf,
          fields: msg.fields.map((f) => ({ name: f.label, value: f.value.slice(0, 1024) || '-', inline: true })),
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }
  if (host === 'hooks.slack.com') {
    // Slack 서식 문자(<, >, &)를 이스케이프해서 링크 · 멘션으로 해석되지 않게 한다.
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return {
      text: `*${esc(msg.title)}*\n${msg.fields.map((f) => `${esc(f.label)}: ${esc(f.value)}`).join('\n')}\n>${esc(msg.body).replace(/\n/g, '\n>')}\n<${msg.link}|관리자 페이지에서 보기>`,
    };
  }
  return { event: msg.subject, title: msg.title, fields: msg.fields, body: msg.body, link: msg.link };
}

async function sendWebhook(url: string, msg: NotificationMessage) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(webhookPayload(url, msg)),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`웹훅 응답 ${res.status}`);
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);

async function log(event: NotifyEvent, channel: 'email' | 'webhook', status: 'sent' | 'failed', detail: string) {
  try {
    await connectDB();
    await NotificationLogModel.create({ event, channel, status, detail });
  } catch (err) {
    console.error('[notify] 기록 실패', err);
  }
}

// 설정된 모든 채널로 보낸다. 한 채널이 실패해도 다른 채널은 보낸다.
export async function sendNotification(event: NotifyEvent, msg: NotificationMessage) {
  const email = emailConfig();
  const webhook = webhookUrl();
  const results: { channel: 'email' | 'webhook'; ok: boolean; detail: string }[] = [];

  await Promise.all([
    email &&
      sendEmail(email, msg).then(
        () => results.push({ channel: 'email', ok: true, detail: email.to.map(maskEmail).join(', ') }),
        (err) => results.push({ channel: 'email', ok: false, detail: errorText(err) }),
      ),
    webhook &&
      sendWebhook(webhook, msg).then(
        () => results.push({ channel: 'webhook', ok: true, detail: getChannelStatus().webhook?.label ?? '' }),
        (err) => results.push({ channel: 'webhook', ok: false, detail: errorText(err) }),
      ),
  ]);

  for (const r of results) {
    if (!r.ok) console.error(`[notify] ${r.channel} 발송 실패: ${r.detail}`);
    await log(event, r.channel, r.ok ? 'sent' : 'failed', r.detail);
  }
  return results;
}

const kst = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });

export async function notifyNewGuestbookEntry(entry: GuestbookEntry) {
  try {
    const settings = await getSettings();
    if (!settings.notifyOnGuestbook) return;
    await sendNotification('guestbook', {
      subject: `[포트폴리오] 새 방명록: ${entry.name}`,
      title: '새 방명록이 등록되었어요',
      fields: [
        { label: '이름', value: entry.name },
        { label: '작성', value: kst(entry.createdAt) },
      ],
      body: entry.message,
      link: `${siteUrl}/admin/guestbook?filter=new`,
    });
  } catch (err) {
    console.error('[notify] 방명록 알림 실패', err);
  }
}
