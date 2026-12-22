/** How a prescription's frequency maps onto a round, and whether the next dose is due. */
export type DueState =
  | { kind: 'due' }
  | { kind: 'overdue' }
  | { kind: 'ok'; next: number }
  | { kind: 'prn' }
  | { kind: 'done' }
  | { kind: 'held' }
  | { kind: 'unknown' };

type Schedule = { kind: 'interval'; hours: number } | { kind: 'prn' } | { kind: 'once' } | { kind: 'unknown' };

export function parseFrequency(frequency: string): Schedule {
  const f = frequency.toLowerCase();
  if (/\bprn\b|as needed|as required|sos/.test(f)) return { kind: 'prn' };
  const q = f.match(/\bq\s?(\d{1,2})\s?h/);
  if (q) return { kind: 'interval', hours: Number(q[1]) };
  const every = f.match(/every\s+(\d{1,2})\s*(?:h|hours?)/);
  if (every) return { kind: 'interval', hours: Number(every[1]) };
  if (/\b(qds|qid)\b|four times/.test(f)) return { kind: 'interval', hours: 6 };
  if (/\b(tds|tid)\b|three times/.test(f)) return { kind: 'interval', hours: 8 };
  if (/\b(bd|bid)\b|twice/.test(f)) return { kind: 'interval', hours: 12 };
  if (/\b(od|qd|hs|nocte|mane)\b|daily|once a day|at night/.test(f)) return { kind: 'interval', hours: 24 };
  if (/weekly|once a week/.test(f)) return { kind: 'interval', hours: 168 };
  if (/\bstat\b|once|single dose/.test(f)) return { kind: 'once' };
  return { kind: 'unknown' };
}

export function dueState(frequency: string, lastAt: string | null, now: number): DueState {
  const s = parseFrequency(frequency);
  if (s.kind === 'prn') return { kind: 'prn' };
  if (s.kind === 'unknown') return lastAt ? { kind: 'unknown' } : { kind: 'due' };
  if (s.kind === 'once') return lastAt ? { kind: 'done' } : { kind: 'due' };
  if (!lastAt) return { kind: 'due' };
  const last = new Date(lastAt).getTime();
  const interval = s.hours * 3600_000;
  const elapsed = now - last;
  if (elapsed >= interval * 1.25) return { kind: 'overdue' };
  if (elapsed >= interval * 0.85) return { kind: 'due' };
  return { kind: 'ok', next: last + interval };
}
