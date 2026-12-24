import type { ReportIssue } from '../src/viewer.js';
import { writeReport } from '../src/index.js';

const day = (back: number) => new Date(Date.UTC(2026, 11, 20 - back)).toISOString().slice(0, 10);

/** Weekly issues, newest first. The 4th could not be made, the 7th is flawed. */
export const issues = (count: number): ReportIssue[] => Array.from({ length: count }, (_, i) => ({
  issue: day(i * 7), period: { from: day(i * 7 + 6), to: day(i * 7) }, state: i === 3 ? 'failed' : i === 6 ? 'flawed' : 'ready',
}));

export const BODY = `# 주간 설비 점검

## 요약

**압축기 2호의 베어링을 이번 주 안에 바꿔야 합니다.** 진동이 여섯 주 사이 4.1 에서 7.2 mm/s 로 올라 경보값 6.3 을 넘었습니다[1]. 나머지 설비는 정상입니다.

- 멈춘 시간 6시간 — 지난주보다 2시간 줄었습니다.
- 정기 점검 12건 가운데 11건을 마쳤습니다[2].

## 압축기 2호

12월 첫 주부터 오름이 빨라졌습니다.

### 까닭

마지막 교체 뒤 17,840시간을 돌았습니다. 제조사가 권하는 주기는 16,000시간입니다[3].

### 할 일

야간 정지 시간에 네 단계로 진행합니다. 부품은 창고에 두 개 있습니다.

## 설비별 점검

| 설비 | 한 일 | 멈춘 시간 | 진동 mm/s |
|---|---|--:|--:|
| 압축기 1호 | 정기 점검 | 0시간 | 2.1 |
| 펌프 2호 | 필터 교체 | 2시간 | 3.4 |
| 송풍기 3호 | 벨트 조정 | 4시간 | 4.7 |

## 다음 주

송풍기 3호의 벨트를 조정하고, 압축기 2호의 진동을 교체 뒤 이틀 동안 다시 잽니다.
`;

export const SOURCES = [
  { title: '진동 측정 기록', url: 'https://example.com/vibration', note: '압축기 2호, 11월 8일 – 12월 20일' },
  { title: '점검 계획표', url: 'javascript:alert(1)' },
  { title: '압축기 정비 지침서 4판, 32쪽' },
];

export function documentOf({ issue, period, state }: ReportIssue, body = BODY): string {
  const problems = state === 'failed' ? [{ code: 'open-fence', text: '글이 중간에 끊겼습니다 — 표를 닫지 않은 채 끝났습니다.' }]
    : state === 'flawed' ? [{ code: 'bad-block', text: '그림 하나를 그리지 못해 그 자리에 원문이 있습니다.' }] : [];
  return writeReport({ title: '주간 설비 점검', issue, period, made: `${issue}T21:00:00+09:00`, state, problems, sources: state === 'failed' ? [] : SOURCES, body: state === 'failed' ? '' : body });
}
