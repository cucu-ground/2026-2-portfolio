# cucu portfolio

금융 보안에 관심 있는 보안 전공 대학생 **cucu**의 포트폴리오입니다.
Next.js(App Router)와 MongoDB로 만들었고, 포트폴리오 데이터(프로필 · 프로젝트 · 활동 · 기술), 방명록, 좋아요, 방문 통계를 모두 MongoDB에 저장합니다.
내용은 코드를 고치지 않고 **관리자 페이지(`/admin`)** 에서 수정합니다.

- 수업 실습 프로젝트 저장소: https://github.com/cucu-ground/assignments-92513326
- 수업 실습 프로젝트 배포: https://assignments-92513326.vercel.app

## 바로 체험해 보기 (데모)

실제 DB나 메일 계정 없이, 내 컴퓨터에서 완성된 사이트를 그대로 띄워 볼 수 있습니다.

```bash
npm install
npm run demo
```

| 주소 | 내용 |
| --- | --- |
| http://localhost:3000 | 사이트 |
| http://localhost:3000/admin | 관리자 화면 (데모 계정: 아이디 `admin` / 비밀번호 `1111111111`) |
| http://localhost:3001 | 받은 알림함: 방명록을 남기면 알림 메일 · 웹훅이 여기로 옴 |

- 메모리에만 있는 MongoDB를 띄워서 씁니다. `.env.local`의 실제 DB · Gmail 설정은 건드리지 않고, 끄면(Ctrl + C) 데모 데이터는 모두 사라집니다.
- 예시 방명록 글 12개(1개는 숨김), 30일치 방문 통계(임의 생성), 관리자 계정이 미리 들어가 있습니다. 예시 방명록 글의 수정 · 삭제 비밀번호는 `1234`입니다.
- 블로그 섹션은 실제 티스토리 RSS를 불러옵니다. 인터넷이 안 되는 곳에서는 `npm run demo -- --sample-rss`로 예시 피드를 쓸 수 있습니다.
- 처음 실행할 때 MongoDB 실행 파일(약 100MB)을 한 번 내려받습니다.
- 코드를 고치면서 보려면 `npm run demo -- --dev`

## 페이지 구성

| 경로 | 내용 |
| --- | --- |
| `/` | 메인. Hero(터미널) → About → Skills → Projects → Activity → Course Project → Blog → Guestbook |
| `/projects/[slug]` | 프로젝트 상세 (기간 · 역할 · 링크 · Markdown 본문 · 이미지 갤러리 · 이전/다음 프로젝트) |
| `/projects/[slug]/images/[n]` | 이미지 크게 보기. 사이트 안에서 누르면 모달로, 주소로 바로 들어오면 전체 페이지로 열림 |
| `/activity` | 활동 타임라인 (대외활동 · 공모전 · 교내 활동/운영 · CTF 분류 필터) |
| `/guestbook` | 방명록 작성 · 목록(더 보기) · 작성자 수정/삭제 · 주인장 답글 |
| `/admin` | 관리자 화면 (로그인 필요) |
| `/opengraph-image`, `/projects/[slug]/opengraph-image` | 링크 공유 미리보기 이미지 (자동 생성) |
| `/api/portfolio` · `/api/guestbook` | 포트폴리오 · 방명록 JSON |

## 기능

### 프로젝트 상세 페이지 · 이미지 모달
- 관리자 화면에서 기간, 역할, 링크, 본문(Markdown: 제목 · 목록 · 표 · 코드 · 이미지)을 입력하면 상세 페이지가 채워집니다. 비어 있는 항목은 표시하지 않습니다.
- 이미지를 누르면 **Intercepting Route + Parallel Route(`@modal`)** 로 페이지 위에 모달이 열리고, 주소가 바뀌어서 그대로 공유 · 새로고침할 수 있습니다. ← → 키로 이동, Esc로 닫기.

### OG 이미지
- 카카오톡 · 슬랙 등에 링크를 붙이면 보이는 미리보기 이미지를 `next/og`로 자동으로 만듭니다. 프로젝트마다 제목 · 태그가 들어간 이미지가 따로 생성됩니다.

### 관리자 페이지 (`/admin`)
| 메뉴 | 할 수 있는 일 |
| --- | --- |
| 대시보드 | 오늘 · 7일 · 30일 방문자와 조회수, 일별 방문자 차트, 많이 본 페이지, 유입 경로, 프로젝트별 조회 · 좋아요, 기기 비율, 최근 방명록 |
| 방명록 | 새 글 / 숨긴 글 필터, 확인 표시, 숨기기 · 다시 보이기, 삭제, 답글 달기 · 수정 · 삭제 |
| 프로젝트 | 추가 · 수정 · 삭제, 공개/비공개, 순서 바꾸기, 이미지 올리기(설명 · 순서 · 삭제) |
| 활동 · 기술 · 프로필 | 홈 화면의 모든 내용 수정 |
| 알림 · 계정 | 새 방명록 알림 켜기/끄기, 연결된 채널 확인, 테스트 알림 보내기, 발송 기록, 비밀번호 변경 |

### 새 방명록 알림
방명록에 새 글이 올라오면 **Gmail(또는 다른 메일 서버)** 과 **Discord · Slack 웹훅**으로 바로 알려줍니다. 알림 메일의 버튼을 누르면 관리자 화면의 '확인 안 함' 목록으로 이동합니다. 설정 방법은 아래 [알림 설정](#알림-설정)을 참고하세요.

### 블로그 최신 글
- 티스토리 RSS에서 최근 글 4개를 가져와 홈 화면에 보여줍니다. 1시간 동안 캐시하고, 블로그 응답을 기다리는 동안 나머지 화면은 먼저 보입니다(Suspense).

### 방문 통계
- 쿠키를 쓰지 않습니다. IP · 브라우저 정보를 날짜 · salt와 함께 해시해서 '같은 날 같은 사람'인지만 알 수 있고, 다음 날에는 이어서 추적할 수 없습니다.
- 같은 사람이 30분 안에 같은 페이지를 다시 열면 한 번으로 셉니다. 검색엔진 봇, 없는 페이지, 로그인한 관리자 본인의 방문은 세지 않습니다.
- 기록은 1년 뒤 자동으로 지워집니다(TTL 인덱스).

### 방명록
- **더 보기**: 10개씩 불러옵니다. 커서(작성 시각 + id) 방식이라 그 사이 새 글이 올라와도 같은 글이 두 번 나오거나 빠지지 않습니다.
- **작성자 수정 · 삭제**: 글을 쓸 때 정한 비밀번호(bcrypt 해시로만 저장)로 직접 고치거나 지울 수 있습니다.
- **주인장 답글**: 관리자 화면에서 단 답글이 글 아래에 표시됩니다.

## 사용한 React / Next.js 기능

- **App Router**: Route Group `(site)`, Parallel Route `@modal` + Intercepting Route `(.)projects`, Metadata API, `opengraph-image.tsx`(`next/og`), `sitemap.ts` · `robots.ts`
- **Server Component**에서 MongoDB(mongoose) 직접 조회, `React.cache`, `connection()`으로 요청 시점 렌더링
- **Server Action**: 방명록 · 좋아요 · 관리자 기능 전부. `useActionState` · `useFormStatus` · `useOptimistic` · `useTransition`, `revalidatePath`
- **`after()`**: 알림 발송과 방문 기록을 응답을 보낸 뒤에 처리 (방문자가 기다리지 않음)
- **`proxy.ts`** (Next 16의 middleware): 관리자 화면 1차 확인 · `noindex` · `no-store` 헤더
- **Streaming**: GitHub 커밋 · 방명록 미리보기 · 블로그 글을 `Suspense`로 분리
- `loading.tsx` · `error.tsx`(`retry`) · `not-found.tsx`, Route Handler, `fetch` 캐시(`next.revalidate`)
- **Auth.js(NextAuth v5)** Credentials 로그인 + JWT 세션
- MongoDB: aggregation `$facet`(대시보드 통계), GridFS(이미지 저장), TTL 인덱스, unique 인덱스로 중복 방지
- `next/font`, `next/image`, React Compiler

## 보안 처리

- **관리자 인증**: 회원가입 화면 없음(계정은 서버에서 `npm run create-admin`으로만 생성), bcrypt(12) 해시, httpOnly 암호화 쿠키(JWT) 8시간, 로그인 시도 10분에 5회 제한, 계정 존재 여부를 응답 내용 · 시간으로 알 수 없게 처리
- **권한 확인을 두 번**: `proxy.ts`는 쿠키가 있는지만 보고, 모든 관리자 페이지 · Server Action이 맨 처음에 DB에서 관리자인지 다시 확인 (Server Action은 화면 없이 직접 호출할 수 있으므로)
- 비밀번호를 바꾸면 다른 기기의 로그인도 모두 풀림, 로그인 후 이동 주소는 `/admin` 안쪽만 허용(오픈 리다이렉트 방지)
- **이미지 업로드**: 파일 이름 · 브라우저가 보낸 타입을 믿지 않고 파일 내용(헤더)으로 PNG · JPG · WEBP · GIF만 허용, SVG 거부, 4MB · 8000px 제한
- **Markdown 본문**: HTML 태그는 그리지 않음, 외부 이미지 차단(방문자 정보 유출 방지), `javascript:` 링크 제거
- **알림**: 방문자가 쓴 글이 메일 · 웹훅에 들어가므로 HTML 이스케이프, Discord `@everyone` 멘션 차단, Slack 서식 문자 이스케이프. 메일 비밀번호는 환경변수에만 두고 DB · 화면에 저장하지 않음
- **RSS**: DOCTYPE/ENTITY가 있는 피드 거부(XXE · 엔티티 폭탄 방지), 크기 · 시간 제한
- Server Action 입력값 서버 재검증 (길이 · 제어문자 제거), 사용자 입력을 쿼리 연산자로 쓰지 않음
- 방명록 도배 방지: honeypot 입력칸 + IP 기반 rate limit (IP 원문 대신 salt를 붙인 SHA-256 해시만 저장, TTL로 자동 삭제)
- 좋아요 중복 방지: httpOnly · SameSite=Lax 쿠키
- 보안 헤더: `frame-ancestors 'none'` CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, `X-Powered-By` 제거
- Next.js 16.3.8 사용 (16.3.7 이하의 알려진 취약점 패치 버전)

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # MONGODB_URI, AUTH_SECRET 입력
npm run create-admin          # 관리자 계정 만들기 (아이디 · 비밀번호 입력)
npm run dev                   # http://localhost:3000
```

`MONGODB_URI`가 없거나 DB에 연결할 수 없으면 `lib/content.ts`의 기본 데이터로 화면을 보여주고 방명록 · 좋아요 · 관리자 화면은 비활성됩니다. 연결 여부는 `/api/portfolio`의 `"source"`가 `"mongodb"`(연결됨) / `"fallback"`(미연결)인지로 확인할 수 있습니다.

연결 문자열에 DB 이름이 없으면(Atlas에서 복사한 기본 형태 `...mongodb.net/?retryWrites=...`) 자동으로 `portfolio` DB를 사용합니다. Atlas를 쓰는 경우 **Network Access**에 지금 쓰는 컴퓨터의 IP(또는 `0.0.0.0/0`)가 등록되어 있어야 로컬에서도 연결됩니다.

## 테스트

```bash
npm run test:e2e        # 데모 환경을 띄운 뒤 실제 브라우저(Chromium)로 22개 시나리오 확인
```

처음 한 번은 `npx playwright install chromium`으로 브라우저를 설치해야 합니다. 결과 보고서는 `playwright-report/`에 생깁니다.

확인하는 내용: 프로젝트 상세 · 이미지 모달 · OG 이미지 · 블로그 RSS · 방명록(더 보기 · 수정 · 삭제 · 답글 · 도배 방지 · HTML 이스케이프) · 알림 메일/웹훅 · 관리자 로그인 보호 · 대시보드 · 콘텐츠 편집 · 이미지 업로드(가짜 이미지 거부) · 로그인 없이 Server Action 직접 호출 차단 · 방문 기록 규칙 · 비밀번호 변경 시 세션 무효화

## 배포 (Vercel + MongoDB Atlas)

1. **MongoDB Atlas**에서 클러스터를 만들고 Database User를 추가합니다.
2. Atlas **Network Access**에 `0.0.0.0/0`을 추가합니다. (Vercel은 고정 IP가 없어서 필요합니다. 대신 DB 사용자 비밀번호를 길고 무작위로 만들어 주세요.)
3. **Connect → Drivers**에서 연결 문자열을 복사해 `<password>` 자리에 비밀번호를 넣습니다. (비밀번호에 `@ / : ?` 같은 특수문자가 있으면 URL 인코딩이 필요합니다.)
4. **Vercel**에서 이 저장소를 Import 합니다.
5. Vercel **Settings → Environment Variables**에 값을 등록하고 배포합니다. (전체 목록과 설명은 `.env.example`)
   - `MONGODB_URI`, `AUTH_SECRET` (필수)
   - `RATE_LIMIT_SALT` (권장), `NEXT_PUBLIC_SITE_URL` (도메인을 따로 연결했다면)
   - 알림용 `GMAIL_USER` · `GMAIL_APP_PASSWORD` 또는 `NOTIFY_WEBHOOK_URL` (선택)
6. 내 컴퓨터에서 `.env.local`의 `MONGODB_URI`를 Atlas 주소로 두고 `npm run create-admin`으로 관리자 계정을 만듭니다.
7. 첫 요청 때 `lib/content.ts`의 내용이 MongoDB에 한 번 들어갑니다. 이후 내용 수정은 `/admin`에서 합니다.

## 알림 설정

설정한 채널 모두로 보냅니다. 설정 후 **관리자 → 알림 · 계정 → 테스트 알림 보내기**로 확인할 수 있고, 발송 결과(성공 · 실패 이유)도 그 화면에 남습니다.

**Gmail로 받기**
1. Google 계정 → 보안 → **2단계 인증**을 켭니다.
2. Google 계정 → 보안 → **앱 비밀번호**에서 앱 비밀번호(16자리)를 만듭니다. (검색창에 '앱 비밀번호'를 검색해도 됩니다)
3. 환경변수에 넣습니다. 받는 주소를 따로 정하지 않으면 같은 Gmail로 받습니다.
   ```
   GMAIL_USER=내주소@gmail.com
   GMAIL_APP_PASSWORD=abcd efgh ijkl mnop
   NOTIFY_EMAIL_TO=받을주소@example.com   # 선택
   ```

**다른 메일 서버(SMTP)**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`와 받는 주소 `NOTIFY_EMAIL_TO`(필수)를 넣습니다.

**Discord · Slack**: 채널 설정에서 웹훅(Incoming Webhook) 주소를 만들어 `NOTIFY_WEBHOOK_URL`에 넣습니다. Discord · Slack이 아닌 주소면 JSON(`event, title, fields, body, link`)으로 보냅니다.

## 내용 수정 방법

`/admin`에 로그인해서 수정하면 저장 즉시 사이트에 반영됩니다. `lib/content.ts`는 DB가 비어 있을 때 처음 한 번 넣는 초기 데이터로만 쓰입니다.

관리자 비밀번호를 잊어버렸으면 서버(또는 `MONGODB_URI`를 운영 DB로 둔 내 컴퓨터)에서 `npm run create-admin`을 같은 아이디로 다시 실행해 새로 정할 수 있습니다.

## 폴더 구조

```
app/(site)/             공개 화면 (홈, 프로젝트 상세, 활동, 방명록)
app/@modal/             이미지 모달 (Intercepting Route)
app/admin/              관리자 화면 (login, (console)/대시보드 · 방명록 · 프로젝트 · 활동 · 기술 · 프로필 · 설정)
app/api/                JSON API, 로그인(auth), 방문 기록(track)
app/media/[id]/         관리자가 올린 이미지 (GridFS)
components/             화면 컴포넌트 (home/, project/, guestbook/, admin/)
lib/portfolio.ts        공개 화면용 MongoDB 조회 + 초기 데이터 + 대체 데이터
lib/actions.ts          공개 Server Action (방명록, 좋아요)
lib/admin/              관리자 Server Action · 조회
lib/guestbook.ts        방명록 (커서 페이지네이션, 작성자 비밀번호, 답글)
lib/notify.ts           알림 (메일 · 웹훅)
lib/stats.ts            대시보드 통계 (aggregation)
lib/content.ts          초기 데이터 (DB가 비어 있을 때 한 번)
auth.ts · proxy.ts      관리자 로그인 · 1차 접근 제어
models/                 mongoose 스키마
scripts/                create-admin(관리자 계정), demo(체험 환경)
e2e/                    Playwright E2E 테스트
```
