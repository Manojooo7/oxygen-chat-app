// Oxygen (ISS-09): elapsed time on tool cards. The stream carries no
// timestamps, so we time from when this page first saw the tool running.
// ponytail: client clock only. A tool already running when the page loaded
// (a resumed stream after a refresh) gets no timer rather than a wrong one.
const PAGE_LOADED_AT = Date.now();
const RESUME_GRACE_MS = 3000;
const toolTimes = new Map<string, { start: number; end?: number }>();

/** Elapsed ms for a tool call, or null when unknown or too short to show. */
export function trackToolTime(
  toolCallId: string,
  running: boolean,
  now: number,
  loadedAt = PAGE_LOADED_AT,
): number | null {
  let t = toolTimes.get(toolCallId);
  if (!t && running) {
    // Seen running right at page load: its real start is unknown (NaN).
    t = { start: now - loadedAt > RESUME_GRACE_MS ? now : Number.NaN };
    toolTimes.set(toolCallId, t);
  }
  if (!t || Number.isNaN(t.start)) return null;
  if (!running && t.end === undefined) t.end = now;
  const ms = (t.end ?? now) - t.start;
  return !running && ms < 1000 ? null : ms;
}

export const formatElapsed = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
