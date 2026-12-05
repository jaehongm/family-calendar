# 가족 캘린더 (Family Calendar PWA)

아이폰 사파리에서 **일정 텍스트가 잘리지 않고 여러 줄로 한눈에 보이도록** 설계한 모바일 우선 가족 캘린더 PWA입니다.  
**GitHub Pages (정적 PWA) + Google 로그인 (OAuth) + Google Apps Script (Google Calendar 실시간 API)** 구조로 동작하며, 공개 저장소에는 개인 일정·이메일·캘린더 ID가 전혀 저장되지 않습니다.

## 주요 기능

- **잘림 없는 월간 달력**: 일정 제목과 시간을 축약(`...`)하거나 `+N`으로 숨기지 않고 여러 줄로 전체 표시
- **칸 너비 3단계 전환**: `7일 맞춤` · `여유 (좌우 스크롤)` · `넓게 (좌우 스크롤)` 및 `일\~수` / `목\~토` 원터치 이동
- **Google 계정 화이트리스트 로그인**: `ALLOWED_EMAILS`에 등록된 가족 Google 계정만 접속 가능 (최초 1회 로그인 시 90일 세션 유지)
- **실시간 Google Calendar 연동**: 일정 조회, 추가, 수정, 삭제가 Google 캘린더에 즉시 반영
- **이달의 메모 & 구성원 색상**: 탁상달력 상단 메모 편집 및 구성원별 자동 키워드 색상 분류
- **아이폰 PWA 지원**: Safari에서 "홈 화면에 추가" 시 전체화면 앱처럼 실행

## 설정 방법 (최초 1회, 약 5분)

### 1단계: Google Cloud OAuth 클라이언트 ID 발급 (무료)
1. [Google Cloud Console](https://console.cloud.google.com/) 접속 → 새 프로젝트 생성 (예: `family-calendar`)
2. 좌측 **API 및 서비스 → OAuth 동의 화면**:
   - **외부(External)** 선택 → 앱 이름(`가족 캘린더`), 이메일 입력 후 저장
   - **테스트 사용자**에 본인 및 가족 Google 이메일 추가 *(또는 바로 게시 가능 — 이메일 확인만 사용하므로 별도 검수 불필요)*
3. 좌측 **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**:
   - 애플리케이션 유형: **웹 애플리케이션**
   - **승인된 JavaScript 원본**: `https://<본인계정>.github.io`
   - 생성된 **클라이언트 ID (`xxx.apps.googleusercontent.com`)** 복사

### 2단계: Google Apps Script 백엔드 배포
1. [Google Apps Script](https://script.google.com)에서 **새 프로젝트** 생성
2. [`apps-script/Code.gs`](apps-script/Code.gs) 코드를 그대로 붙여넣고 저장
3. 좌측 **프로젝트 설정(⚙️) → 스크립트 속성**에 아래 항목 추가:
   - `CALENDAR_ID`: 연동할 Google 캘린더 ID (`primary` 또는 공유 가족 캘린더 ID)
   - `GOOGLE_CLIENT_ID`: 1단계에서 발급받은 OAuth 클라이언트 ID
   - `ALLOWED_EMAILS`: 접속을 허용할 Google 이메일 목록 (쉼표 구분, 예: `me@gmail.com,spouse@gmail.com`)
   - `CONFIG_FILE_ID` *(권장)*: 카테고리·월간 메모를 저장할 비공개 Google Drive JSON 파일 ID
4. 우측 상단 **배포 → 새 배포 → 유형: 웹 앱**:
   - **다음 사용자 권한으로 실행**: `나`
   - **액세스 권한이 있는 사용자**: `모든 사용자` *(내부에서 Google ID 토큰과 `ALLOWED_EMAILS`를 엄격히 검증합니다)*
   - *(코드 업데이트 시에는 **배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포**를 사용하면 기존 URL이 그대로 유지됩니다.)*
5. 권한 승인 후 생성된 **웹 앱 URL (`https://script.google.com/macros/s/.../exec`)** 복사

### 3단계: 아이폰 연결 및 홈 화면 추가
1. GitHub Pages 주소에 접속해 웹 앱 URL 입력 → **확인** → **Google 계정으로 로그인**
2. 설정(⚙️)에서 **가족 공유 링크 복사**를 눌러 가족에게 전달
3. 가족 아이폰 **Safari**에서 링크 열기 → **Google 계정으로 로그인** (1탭 완료) → 하단 **공유(□↑) → 홈 화면에 추가**

## 보안 구조

- 공개 저장소에는 실제 일정, 이름, 이메일, 캘린더 ID, OAuth 클라이언트 ID가 포함되지 않습니다.
- Apps Script가 매 로그인마다 Google 공식 `tokeninfo`로 ID 토큰의 서명·클라이언트 ID(`aud`)·이메일 인증 여부·`ALLOWED_EMAILS`를 검증한 뒤 90일 HMAC-SHA256 세션 토큰을 발급합니다.
- `ALLOWED_EMAILS`에서 계정을 제거하면 기존 세션도 즉시 차단됩니다.
