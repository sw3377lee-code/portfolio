# 시우의 포트폴리오

Next.js App Router와 Supabase Auth, PostgreSQL, Storage를 사용하는 한국어 포트폴리오입니다.

## 실행 준비

VS Code에서 상위 portfolio 폴더를 열었다면 터미널에서 먼저 cd siwoo-app을 실행하세요. PowerShell 스크립트 실행 제한을 피하기 위해 아래 명령은 npm.cmd를 사용합니다.

Node.js 20.9 이상을 설치하고 이 폴더에서 다음을 실행합니다.

```powershell
npm.cmd install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Supabase 프로젝트의 URL과 publishable key를 `.env.local`에 입력합니다. 이 파일은 Git에 올리지 않습니다. 관리자 비밀번호나 service role/secret key는 입력하지 않습니다.

## Supabase 설정

1. Supabase 프로젝트의 SQL Editor에서 `supabase/migrations/0001_portfolio.sql`을 한 번 실행합니다. 기존 프로젝트의 정책이나 테이블과 충돌하지 않는지 먼저 확인합니다.
2. `supabase/seed.sql`을 실행합니다. 프로필이 이미 있으면 초기 항목을 다시 삽입하지 않습니다.
3. Authentication 설정에서 **Allow new users to sign up**을 끄고 Email 로그인 방식은 유지합니다.
4. Authentication > Users에서 관리자 계정을 직접 생성합니다. 계정의 UUID를 복사해 SQL Editor에서 다음을 실행합니다.

```sql
insert into public.portfolio_admins (user_id)
values ('여기에-관리자-UUID'::uuid)
on conflict (user_id) do nothing;
```

마이그레이션은 `portfolio-media` 비공개 버킷과 파일 접근 정책을 만듭니다. JPG, PNG, WebP, PDF를 파일당 10MB까지 허용합니다. 배포 시에도 동일한 환경변수를 서버에 설정하고 Supabase Auth의 Site URL 및 Redirect URLs를 실제 주소에 맞춥니다. 비밀번호 복구 기능은 현재 제공하지 않습니다.

## 로컬 실행

기존 설치를 다시 실행할 때는 `.env.local`과 Supabase 데이터를 그대로 사용합니다. VS Code에서 상위 `portfolio` 폴더를 열었다면 PowerShell에서 다음을 실행하세요. 이미 `siwoo-app` 안에 있으면 첫 줄은 생략합니다.

```powershell
cd siwoo-app
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

[공개 화면](http://127.0.0.1:3000)과 [관리자 로그인](http://127.0.0.1:3000/login)을 같은 주소로 열어 주세요. 서버를 종료하려면 실행한 터미널에서 Ctrl+C를 누릅니다.

## 편집 방법

- 로그인 후 각 영역의 **수정 · 추가**를 누릅니다. 기존 항목은 편집창 아래 목록에서 **수정**을 선택합니다. 모바일에서는 편집창이 전체 화면으로 열립니다.
- 새 항목에 이미지를 함께 저장할 수 있습니다. 기존 항목은 **첨부파일**에서 이미지나 PDF를 선택하고 **파일 올리기**를 누릅니다. 이미지 설명은 선택 사항이며, 첨부파일은 본문과 별도로 저장됩니다. 첨부 이미지의 메타데이터 제거는 기존 항목에 파일을 올릴 때 선택할 수 있습니다.
- **공개하기**를 켜면 태그, 외부 링크, 이미지, PDF와 파일명이 방문자에게 표시됩니다. 상장이나 활동 사진을 올리기 전에 학교, 증명서 번호, 얼굴, 위치 정보와 파일명을 확인하세요. 보유 기술은 이름, 설명, 태그만 입력하며 첨부파일을 추가할 수 있습니다.
- **소개 수정**에서는 소개 문구를 먼저 저장한 뒤 사진을 바꿀 수 있습니다. 사진을 교체하거나 삭제한 뒤 정리 경고가 나타나면 같은 브라우저의 **소개 수정 → 사진 정리 재시도**를 누릅니다. 현재 사용 중인 사진을 확인한 후 남은 사진을 정리합니다.
- 저장 전 **닫기**나 Esc를 누르면 변경사항을 버릴지 확인합니다. 이미 저장한 본문과 첨부파일은 편집창을 닫아도 유지됩니다. 동시에 수정했다는 안내가 뜨면 작성 중인 내용을 따로 복사해 두고 **최신 내용 불러오기**를 선택하세요.

## 검증

테스트는 `siwoo-app` 폴더에서 Node.js 22.18 이상으로 실행합니다. 브라우저 검사는 Windows와 Microsoft Edge가 필요하며 개발 서버를 실행해 둔 상태에서 별도 터미널을 사용합니다.

```powershell
node --test tests/avatar.test.mjs tests/delete-entry.test.mjs tests/upload-entry.test.mjs
node tests/migration.mjs
node_modules\.bin\tsc.cmd --noEmit --incremental false
npm.cmd run lint
npm.cmd run build
node tests/public-layout.mjs
```

- 파일 테스트는 모의 HTTP 응답으로 저장 실패, 응답 유실, 수정 충돌, 삭제와 재시도를 확인합니다. DB 테스트는 PGlite와 모의 Auth 및 Storage 스키마로 초기 데이터, 권한, 정렬과 삭제를 확인합니다.
- Edge 검사는 실제 로컬 공개 페이지와 별도 테스트 데이터로 렌더링한 편집창을 360·390·768·1440px에서 확인합니다. 편집창 검사는 관리자 인증이나 실제 저장 요청을 수행하지 않습니다.
- 실제 Supabase 검증에는 별도의 테스트 계정과 테스트용 자료를 사용하세요. 사진 추가·교체·삭제 후 새로고침하고 다른 기기에서도 동일한지 확인합니다. 비관리자 계정에서는 비공개 항목과 파일에 접근할 수 없어야 합니다. 실제 휴대폰의 키보드와 화면 읽기 기능도 별도로 확인합니다.

## 파일 접근과 복구

파일은 비공개 버킷에 저장되고 접근 권한을 확인한 뒤 120초간 유효한 서명 URL을 발급합니다. 공개 항목을 비공개로 바꿔도 이미 발급된 URL은 만료될 때까지 접근될 수 있습니다.

저장 여부를 확인하지 못했다는 안내가 나오면 중복 업로드 전에 새로고침해 저장된 내용을 확인하세요. 정리 목록은 현재 브라우저에만 보관됩니다. 파일 정리를 재시도해도 실패하거나 브라우저에 정리 목록을 저장할 수 없다면 안내된 경로와 `portfolio_assets.object_path`, `portfolio_profile.avatar_asset_id`를 대조하세요. 사용 중인 파일을 직접 삭제하지 마세요.
