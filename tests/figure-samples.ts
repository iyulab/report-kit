/** One report with a figure of every kind, the way a model is told to write them. */
export const FIGURES = `# 주간 설비 점검

압축기 2호의 진동이 경보값을 넘었습니다.

\`\`\`u-widget
{ "widget": "compose", "layout": "row", "children": [
  { "widget": "metric", "data": { "label": "진동", "value": 7.2, "unit": "mm/s", "change": 12.5, "trend": "up" } },
  { "widget": "metric", "data": { "label": "멈춘 시간", "value": 6, "unit": "시간" } },
  { "widget": "gauge", "data": { "label": "점검", "value": 92 }, "options": { "min": 0, "max": 100, "unit": "%" } }
] }
\`\`\`

## 진동

\`\`\`u-widget
{ "widget": "chart.line", "title": "압축기 2호의 진동", "data": [
  { "week": "11-15", "v": 4.1 }, { "week": "11-22", "v": 4.6 }, { "week": "11-29", "v": 5.2 }, { "week": "12-06", "v": 5.9 }, { "week": "12-13", "v": 6.4 }, { "week": "12-20", "v": 7.2 }
], "mapping": { "x": "week", "y": "v" } }
\`\`\`

## 교체 순서

\`\`\`declart
{ "kind": "flow", "lang": "ko", "title": "베어링 교체", "items": [ { "label": "정지" }, { "label": "분해", "status": "warning" }, { "label": "교체" }, { "label": "시운전", "status": "success" } ] }
\`\`\`

## 판단

\`\`\`mermaid
flowchart TD
  A["진동 6.3 mm/s 넘음"] --> B{"교체 주기 지남?"}
  B -->|예| C["야간에 교체"]
  B -->|아니오| D["이틀 뒤 다시 측정"]
\`\`\`

\`\`\`mermaid
gantt
  title 다음 두 주
  dateFormat YYYY-MM-DD
  section 압축기 2호
  교체 :a, 2026-12-22, 1d
  재측정 :b, after a, 2d
  section 송풍기 3호
  벨트 조정 :2026-12-28, 2d
\`\`\`

## 사다리

\`\`\`u-scene
{ "preset": "leaningMember", "title": "4 m 사다리, 벽에서 1 m", "memberLength": 4, "baseDistance": 1, "height": 3.873, "band": { "fromDeg": 70, "toDeg": 80, "label": "안전" }, "labels": { "length": "4 m", "height": "3.87 m", "base": "1 m", "angle": "75.5°" } }
\`\`\`

\`\`\`u-widget
{ "widget": "steps", "title": "진행", "data": [ { "label": "부품 확인", "status": "done" }, { "label": "교체", "status": "active" }, { "label": "재측정", "status": "pending" } ] }
\`\`\`
`;
