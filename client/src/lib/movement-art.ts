// 그림이 있는 동작: public/movements/<slug>-a.svg(시작), <slug>-b.svg(끝).
// 그림을 추가하면 여기에 slug를 더한다. 없는 동작은 카테고리 아이콘으로 대신한다.
export const MOVEMENT_ART: ReadonlySet<string> = new Set([
  "air-squat", "back-squat", "front-squat", "deadlift", "clean",
  "snatch", "thruster", "push-up", "pull-up", "burpee",
  "wall-ball", "kettlebell-swing", "box-jump", "double-under", "row",
  "sit-up", "lunge", "strict-press", "toes-to-bar", "plank",
]);
