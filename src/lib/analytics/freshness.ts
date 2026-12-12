export function snapshotAge(asOf: string, now: number) {
  const age = now - Date.parse(asOf);
  if (!Number.isFinite(age) || age < -30_000) return { delayed: true, text: 'Update time unavailable' };
  const seconds = Math.max(0, Math.floor(age / 1000));
  const text = seconds < 60 ? `${seconds}s ago`
    : seconds < 3600 ? `${Math.floor(seconds / 60)}m ago` : `${Math.floor(seconds / 3600)}h ago`;
  return { delayed: seconds >= 120, text };
}

export function oldestTimestamp(values: readonly string[]): string | undefined {
  let oldest: string | undefined;
  let earliest = Infinity;
  for (const value of values) {
    const time = Date.parse(value);
    if (time < earliest) {
      earliest = time;
      oldest = value;
    }
  }
  return oldest;
}
