# 🍌 나노바나나 워터마크 제거기 (Nano Banana Watermark Remover)

구글 제미나이(Gemini) · 나노바나나(Nano Banana) 생성 이미지의 우측 하단 반짝이(✦) 워터마크를 **서버 업로드 없이 100% 브라우저 로컬 환경**에서 화질 손실 없이 복원하는 정적 웹 애플리케이션입니다.

- **라이브 웹서비스**: [https://ko9ma7.github.io/nano-banana-watermark-remover/](https://ko9ma7.github.io/nano-banana-watermark-remover/)
- **제작 / 정리**: [KO9MA LAB 네이버 블로그](https://blog.naver.com/ko9ma7)

---

## ✨ 주요 기능

1. **나노바나나 · 제미나이 자동 제거 (무손실 역 알파 블렌딩)**
   - `48×48`, `96×96`, `2026.05 최신 96×96` 알파맵 3종 중 정규화 교차상관(Normalized Cross-Correlation)으로 최적 템플릿을 자동 감지합니다.
   - AI로 주변을 뭉개는 방식이 아니라 **역 알파 블렌딩(Reverse Alpha Blending)** 공식으로 원래 픽셀 값을 역산합니다.
2. **전/후 비교 슬라이더 & 4배 확대 검증 루페**
   - 워터마크 영역을 4배로 확대해 제거 전후 픽셀이 얼마나 깔끔하게 복원되었는지 바로 확인할 수 있습니다.
3. **일반 이미지 수동 브러시 지우개 모드**
   - 나노바나나 마크 외 일반 사진의 텍스트·로고도 브러시로 칠해 주변 픽셀 확산(Diffusion Inpainting)으로 지울 수 있습니다.
4. **제로-빌드(Zero-Build) 정적 구조**
   - `npm install`이나 빌드 과정 없이 순수 HTML/CSS/JS로만 동작해 **GitHub Fork 후 1분 만에 GitHub Pages로 배포**할 수 있습니다.

---

## 📐 핵심 기술 원리 (Reverse Alpha Blending)

구글 제미나이·나노바나나는 이미지 우측 하단에 고정된 알파(투명도) 패턴 `α`를 사용해 흰색(255) 반짝이 로고를 합성합니다.

```text
합성 공식: Watermarked = α × 255 + (1 - α) × Original
복원 공식: Original    = (Watermarked - α × 255) / (1 - α)
```

이 저장소에는 검은 배경(`#000000`)에서 추출한 알파맵(`assets/bg_48.png`, `assets/bg_96.png`, `assets/bg_96_20260520.png`)이 포함되어 있어, HTML5 Canvas `getImageData()`로 픽셀마다 역산 공식을 적용해 0.05초 만에 복원을 끝냅니다.

---

## 🍴 1분 만에 Fork해서 나만의 무료 웹서비스 만들기

코딩을 전혀 몰라도 GitHub 계정만 있으면 무료로 개인 전용 워터마크 제거 사이트를 띄울 수 있습니다.

1. 이 저장소 우측 상단의 **`Fork`** 버튼을 눌러 내 계정으로 복사합니다.
2. 복사된 내 저장소 상단 메뉴에서 **`Settings`** → 왼쪽 사이드바 **`Pages`**를 클릭합니다.
3. **Build and deployment → Branch**를 **`main`** / **`/(root)`**로 선택하고 **`Save`**를 누릅니다.
4. 약 1분 뒤 상단에 생성된 `https://<내아이디>.github.io/nano-banana-watermark-remover/` 주소로 접속하면 완료!

---

## ⚠️ SynthID 및 사용 안내

- 이 도구는 **눈에 보이는 우측 하단 로고(✦)**만 제거합니다. 이미지 내부에 삽입된 구글의 비가시적 디지털 워터마크(**SynthID**)는 제거되지 않습니다.
- 개인 작업물 정리 등 합법적이고 투명한 용도로 활용해 주세요.

---

## 📄 라이선스 및 크레딧

- **License**: MIT License (`LICENSE`, `THIRD_PARTY_LICENSES.txt` 참고)
- **Credits**: 알파맵 에셋 및 Reverse Alpha Blending 알고리즘 구조는 [GargantuaX/gemini-watermark-remover](https://github.com/GargantuaX/gemini-watermark-remover) (MIT) 및 [allenk/GeminiWatermarkTool](https://github.com/allenk/GeminiWatermarkTool)의 연구를 참고했습니다.
