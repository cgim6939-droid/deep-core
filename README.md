# 딥 코어 (Deep Core)

브라우저에서 도는 3D 복셀 광산 RPG. 할아버지가 남긴 산골 마을에서 뒷산 광산으로 들어가
땅속 깊이 내려가며 광석을 캐고, 팔고, 장비를 강화한다.

## 바로 하기

**https://deep-core-snowy.vercel.app** (Vercel 배포, 계정은 Neon Postgres 에 저장)

## 로컬에서 실행

[Node.js](https://nodejs.org) 18 이상이 필요하다. 설치할 패키지는 없다.

```
start.bat          # Windows: 서버를 켜고 브라우저를 연다
node server.js     # 또는 직접 실행 → http://localhost:5173
```

5173 포트가 이미 쓰이고 있으면 서버가 다음 포트(5174…)로 자동으로 바꾼다.

## 조작

| 키 | 동작 |
| --- | --- |
| WASD | 이동 |
| 마우스 | 둘러보기 |
| 좌클릭 (누르고 있기) | 캐기 |
| 우클릭 | 든 아이템 쓰기 (사다리·횃불 설치) |
| 1 ~ 0, 마우스 휠 | 핫바 칸 고르기 |
| Space / Shift | 점프·사다리 오르기 / 내려가기 |
| E | 강화장 · 광석 판매대 · 집 이용 |

핫바: 1 도구 · 2 사다리(무제한) · 3 횃불(무제한) · 4~9 가방 속 광석

## 계정과 저장

- 로그인하면 진행 상황이 서버에 저장된다 (비밀번호는 scrypt 해시로만 보관).
  - 배포판: Neon Postgres (`lib/pgstore.js`, `api/handler.js`)
  - 로컬: `data/` 폴더의 JSON 파일 (`server.js`)
  - 두 쪽 모두 같은 로직(`lib/core.js`)을 쓴다.
- 메뉴의 **저장 파일로 내보내기 / 가져오기**로 주소가 다른 곳(로컬 ↔ 배포판)끼리 진행 상황을 옮길 수 있다.
- 게스트로 하면 브라우저(localStorage)에만 저장된다.
- 예전 버전의 게스트 저장은 지워지지 않고, 처음 로그인할 때 계정으로 옮겨진다.
- `data/` 는 `.gitignore` 에 있어 저장소에 올라가지 않는다.

## 구조

| 파일 | 내용 |
| --- | --- |
| `server.js` | 정적 파일 + 계정/저장 API |
| `src/main.js` | 메뉴, 입력, 메인 루프 |
| `src/layout.js` | 마을·산·광산 배치와 지형 높이 |
| `src/worldgen.js` | 복셀 지형 생성 (지층, 동굴, 광석, 갱도) |
| `src/world.js` | 청크 메시, 사다리, 횃불, 레이캐스트 |
| `src/village.js` | 마을 건물 모델 (집, 강화장, 판매대, 광산 입구) |
| `src/viewmodel.js` | 1인칭 손에 든 도구 모델 |
| `src/graphics.js` | 블룸, 하늘, 맵 밖 풍경, 동굴 먼지 |
| `src/storage.js` | 로그인과 저장 (서버/로컬) |
| `src/state.js` | 강화 데이터, 경제, 저장 형식 |
| `src/ui.js` | HUD, 핫바, 시설 패널 |

three.js 는 CDN(jsdelivr)에서 불러온다.
