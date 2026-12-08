const FIRST_PACE = 1001;
const LAST_PACE = 1144;

export interface ExtraStockRow {
  subjectId: string;
  paceNumber: number;
  quantity: number;
}

/** Spare counts keyed by subject, then PACE number. */
export function extraCountsBySubject(
  rows: readonly ExtraStockRow[],
): Map<string, Map<number, number>> {
  const bySubject = new Map<string, Map<number, number>>();
  for (const row of rows) {
    if (row.quantity <= 0) continue;
    const counts = bySubject.get(row.subjectId) ?? new Map<number, number>();
    counts.set(row.paceNumber, row.quantity);
    bySubject.set(row.subjectId, counts);
  }
  return bySubject;
}

/**
 * Reads "1013, 1015-1018" into sorted unique PACE numbers. Accepts commas, spaces and
 * hyphenated ranges; anything outside the 1001 to 1144 catalogue is an error.
 */
export function parsePaceNumberList(text: string): { paceNumbers: number[]; error: string | null } {
  const found = new Set<number>();
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  for (const part of parts) {
    const match = /^(\d{4})(?:-(\d{4}))?$/.exec(part);
    if (!match) return { paceNumbers: [], error: `"${part}" is not a PACE number or range.` };
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start > end) return { paceNumbers: [], error: `${part} runs backwards.` };
    if (start < FIRST_PACE || end > LAST_PACE) {
      return {
        paceNumbers: [],
        error: `${part} is outside the catalogue (${String(FIRST_PACE)} to ${String(LAST_PACE)}).`,
      };
    }
    for (let paceNumber = start; paceNumber <= end; paceNumber += 1) found.add(paceNumber);
  }
  return { paceNumbers: [...found].sort((left, right) => left - right), error: null };
}
