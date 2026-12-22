// Give scroll, navigation and chart scrubbing priority over decorative WebGL work.
let busyUntil = 0;
export function prioritizeInput(ms = 150) {
  busyUntil = Math.max(busyUntil, performance.now() + ms);
}
export function deferScene(now: number) {
  return now < busyUntil;
}
