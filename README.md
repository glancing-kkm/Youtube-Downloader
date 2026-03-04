# YouTube Downloader Web

유튜브 영상 URL을 입력하면 서버에서 파일을 생성해 브라우저로 다운로드해주는 웹사이트입니다.

## 기능
- YouTube URL 유효성 검사
- 포맷 선택: 영상(MP4) / 음원(MP3)
- 영상 화질 선택: 최고 화질 / 1080p / 720p / 480p
- `yt-dlp` 기반 다운로드
- 다크톤 + 레드/화이트 포인트 UI
- 모바일/데스크톱 반응형 레이아웃

## 준비물
- Node.js 18+
- `yt-dlp`
- `ffmpeg`

## 실행
```bash
npm install
npm start
```

브라우저에서 `http://localhost:3000` 접속

## 주의
저작권이 있는 콘텐츠는 권리자 허용 범위 내에서만 사용하세요.
