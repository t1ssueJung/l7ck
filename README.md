# 두근두근 뽑기 교실

초등학교 수업용 랜덤 뽑기 웹앱입니다. 인형 뽑기, 카레이싱, 제비뽑기, 사다리타기로 학생 번호·이름·모둠 또는 직접 입력한 항목을 뽑습니다. 각 항목의 뽑힌 횟수를 기록해 적게 뽑힌 항목을 우선 선택합니다.

## 시작하기

```bash
npm ci
npm run dev
```

Supabase 설정이 없는 개발 환경에서는 기존 브라우저 저장 방식으로 작동합니다. 교사용 설정의 초기 비밀번호는 `123456!`입니다. Supabase가 연결된 배포에서는 선생님이 이메일과 개별 비밀번호로 계정을 만들며, 초기 공통 비밀번호를 사용하지 않습니다.

## 선생님 계정과 여러 기기 동기화

1. Supabase 프로젝트를 만듭니다.
2. SQL 편집기에서 [`supabase/schema.sql`](supabase/schema.sql)을 실행해 `classrooms` 테이블과 행별 접근 정책을 설정합니다.
3. **Authentication → URL Configuration**에서 Site URL을 GitHub Pages 주소(`https://t1ssuejung.github.io/l7ck/`)로 설정하고, Redirect URLs에도 같은 주소를 추가합니다.
4. GitHub 저장소 **Settings → Secrets and variables → Actions → Variables**에 `SUPABASE_URL`과 `SUPABASE_PUBLISHABLE_KEY`를 추가합니다. 프로젝트의 URL과 publishable key를 사용합니다. `service_role` 키나 비밀 키는 입력하지 않습니다.
5. GitHub Actions의 **Deploy to GitHub Pages**를 다시 실행합니다. 배포 빌드에서 위 값이 `VITE_` 환경 변수로 전달됩니다.

이후 선생님마다 계정을 만들고 자기 명부를 등록합니다. 데이터는 Supabase에서 계정 ID별로 구분하며, 행별 접근 정책이 다른 선생님의 명부 조회와 변경을 차단합니다. 기존 브라우저에 저장한 명부가 있는 경우 첫 로그인 때 계정으로 복사할지 선택할 수 있습니다. 여러 기기를 동시에 열어 수정하는 경우 마지막 저장 내용이 적용됩니다.

## 명부 형식

첫 번째 시트의 첫 줄에 `번호`, `이름` 열이 필요합니다. `성별`, `모둠` 열은 선택입니다. 모둠은 1부터 시작하는 숫자입니다. 엑셀 `.xlsx`, `.xls` 및 `.csv` 파일을 지원하며, 교사용 설정에서 양식을 다운로드할 수 있습니다. 명부를 불러온 후 각 학생의 모둠을 바꿀 수 있습니다.

## GitHub Pages 배포

저장소 **Settings → Pages → Build and deployment**에서 **Source**를 **GitHub Actions**로 선택합니다. `main`에 푸시하면 `.github/workflows/deploy.yml`이 빌드하고 배포합니다.

## 데이터와 보안

Supabase 연결 전에는 명부가 브라우저에만 저장됩니다. 계정 기능을 켜면 학생 명부와 뽑기 기록이 Supabase 프로젝트에 저장됩니다. 공개 저장소에는 실사용 학생 명부를 올리지 마세요. 학교의 학생 개인정보 처리 기준에 맞게 보관 지역, 계정 관리 및 삭제 정책을 확인하세요.
