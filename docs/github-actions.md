# GitHub Actions 기능별 안내

예약 시작은 Codex 자동화가 담당합니다. GitHub의 `schedule` 트리거는 제거하고, 기존 4개 워크플로의 수집·배포, 소스 push와 수동 실행 기능은 유지합니다. 과거 실행 기록은 삭제하지 않습니다.

| Actions 표시 이름 | 파일 | 실행 방식 | 용도 |
| --- | --- | --- | --- |
| [01 시장 · 수동 및 화면 갱신](https://github.com/mtljm/investment-monitor/actions/workflows/daily-pages.yml) | `daily-pages.yml` | Codex가 수동 실행 요청 / 관련 소스 push / Run workflow | 선택 시장 갱신 또는 화면만 배포 |
| [02 파일 · 미국 20종목 다운로드](https://github.com/mtljm/investment-monitor/actions/workflows/market-monitor.yml) | `market-monitor.yml` | 수동 | HTML·데이터 아티팩트 생성. 사이트 배포 없음 |
| [03 알림 · Telegram](https://github.com/mtljm/investment-monitor/actions/workflows/daily-telegram.yml) | `daily-telegram.yml` | 수동 | 검증·연결 확인·실제 전송 중 선택 |
| 99 내부 · 공통 수집 및 배포 | `publish-market.yml` | 다른 워크플로에서 호출 | 검증 → 선택 일봉·시간봉 수집 → 병합 → Pages 게시 → 공개 자료 확인 |

## 시장·화면 갱신 선택

**Run workflow → market**에서 대상을 선택합니다.

| market | 처리 |
| --- | --- |
| `reuse` (기본값) | 게시 자료와 비교 이력을 보존하고 화면만 배포 |
| `us` | 미국만 수집하고 나머지는 보존 |
| `asia` | 아시아 지수와 기존 한국 대상의 일봉을 갱신하고 미국 자료는 보존 |
| `all` | 미국·아시아 지수와 한국 일일 자료 갱신 |
| `korea-rebalance` | 한국 전체 목록에서 대상 재선정과 일봉 갱신, 미국·아시아 지수는 보존 |

## Codex 예약

| 대상 | 한국시간 목표 | 수동 실행 입력 |
| --- | --- | --- |
| 미국 | 매일 07:37 | `market=us` |
| 아시아·한국 일일 갱신 | 평일 17:30 | `market=asia` |
| 한국 주간 재선정 | 토요일 10:30 | `market=korea-rebalance` |

Codex 작업은 아래 명령에 해당 대상을 넣어 직접 시작한 다음 실행 ID, 개별 수집 단계, Pages 게시와 공개 스냅샷을 확인합니다. 실패를 단순히 성공으로 간주하지 않으며 일시적인 실패는 최대 1회 재시도합니다.

```sh
gh workflow run daily-pages.yml --repo mtljm/investment-monitor --ref main -f market=us
```

`config/batch-schedules.json`은 목표 시각과 기존 UTC cron 기준을 기록합니다. 실제 예약은 Codex 자동화에 저장되므로 예약 변경 시 두 곳을 함께 수정해야 합니다. JSON을 수정하는 것만으로 자동화 시각이 변경되지는 않습니다. Codex 예약 및 Actions 실행 대기는 지연될 수 있고 정확한 정시 시작은 보장되지 않습니다. 예약 작업의 클라우드 환경과 GitHub 연결도 사용 가능해야 합니다.

GitHub cron을 다시 활성화하려면 먼저 같은 대상의 Codex 예약을 중지하여 중복 실행을 막으세요. push 시 기존 파일별 수집 범위 판정과 공통 게시 잠금은 유지합니다.

## Telegram 선택

**Run workflow → operation**에서 선택합니다. 자동 전송 예약은 없습니다.

- `validate` (기본값): 토큰이나 외부 연결 없이 전송 로직 테스트만 실행합니다.
- `connect`: 등록된 봇의 개인 대화 연결을 확인합니다. 브리핑 전송은 하지 않습니다.
- `send`: 새 시장 자료를 수집해 등록된 개인 대화에 브리핑·ZIP을 실제 전송합니다.

각 선택은 해당 job 하나만 실행합니다. 기존 `TELEGRAM_DELIVERY_ENABLED` 변수는 더 이상 사용하지 않습니다. Codex 시장 예약은 Telegram을 호출하지 않습니다.

## 한국 스캐너 일일·주간 실행

평일 17:30 아시아 갱신은 한국 기존 대상의 일봉만 수집합니다. 토요일 10:30에는 `korea-rebalance`로 전체 목록 재선정을 실행합니다. 한국 실패 시 이전 자료와 원래 시각을 유지하고 아시아 지수 배포는 계속합니다. 전체 워크플로 성공과 별도로 한국 단계와 게시된 `korea_screen_update`를 확인합니다. [설정·실패 처리](korea-screen.md)를 참고하세요.

선택 시장의 실제 1시간·4시간 신호는 별도 단계로 수집합니다. 해당 단계 실패는 일봉 게시를 중단하지 않으며 시간축은 미확인으로 표시합니다. [6원칙·시간봉 정의](trend-principles.md)를 참고하세요.
