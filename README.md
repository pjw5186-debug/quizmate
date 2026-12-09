# QuizMate

학습 자료를 업로드하거나 붙여넣으면 Gemini API로 객관식/OX/단답형/빈칸 문제를 생성하는 반응형 웹앱입니다.

## 지원 파일
- PDF (텍스트가 포함된 PDF; 스캔 PDF는 OCR 미지원)
- HWPX
- TXT / MD / CSV
- 구형 HWP는 한글에서 HWPX 또는 PDF로 변환 후 업로드

## 배포 (무료 플랜으로 시작)
1. GitHub 계정으로 새 저장소 `quizmate`를 만듭니다.
2. 이 폴더의 파일을 저장소에 업로드합니다.
3. Vercel에 가입하고 `Add New > Project`에서 GitHub 저장소를 가져옵니다.
4. Framework Preset은 Vite로 두고 배포합니다.
5. Vercel 프로젝트의 `Settings > Environment Variables`에서
   - Name: `GEMINI_API_KEY`
   - Value: Google AI Studio에서 발급받은 API 키
   를 등록합니다.
6. `Deployments`에서 최신 배포를 재배포합니다.

## 로컬 실행
```bash
npm install
npm run dev
```

## 주의
- Gemini API 키는 브라우저 코드에 넣지 않습니다. Vercel 환경 변수에만 저장합니다.
- Gemini 무료 사용량은 모델/지역/시점에 따라 제한될 수 있습니다.
- 무료 등급에서는 Google의 데이터 사용 정책이 적용될 수 있으므로 개인정보·민감정보가 든 자료는 올리지 마세요.
- 문제의 정답과 해설은 AI가 생성하므로 제출 전 자료와 대조해 확인하세요.
