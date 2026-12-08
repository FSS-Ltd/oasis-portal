import { z } from 'zod';

export const ACE_SUBJECT_CODES = [
  'MATH',
  'ENG',
  'WB',
  'LIT',
  'SOC',
  'SCI',
  'ANSCI',
  'BIBLE',
  'MA',
  'EN',
  'CWL',
  'AS',
  'BS',
  'CUSTOM-WORD-BUILDING',
] as const;

export const paceInventoryOrderStatus = z.enum(['Ordered', 'InTransit', 'Delivered']);

export const paceInventoryOrderInput = z.object({
  paceNumber: z.number().int().min(1001).max(1144),
  quantity: z.number().int().min(1),
});

export const paceInventoryStatusInput = z.object({
  orderId: z.string().trim().min(1),
  status: paceInventoryOrderStatus,
});

export const markPaceOrdersInTransitInput = z.object({
  orderIds: z
    .array(z.string().trim().min(1))
    .min(1)
    .superRefine((orderIds, ctx) => {
      if (new Set(orderIds).size !== orderIds.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'orderIds must be unique' });
      }
    }),
});

export const markPaceOrdersDeliveredInput = markPaceOrdersInTransitInput;

export const diagnosticOutcome = z.enum(['Pass', 'Fail']);

export const DIAGNOSTIC_TESTS = ['Math', 'English', 'WordBuilding', 'Reading'] as const;
export const diagnosticTest = z.enum(DIAGNOSTIC_TESTS);
export type DiagnosticTest = z.infer<typeof diagnosticTest>;

/** Math and English are scored on the PACE chart; the other tests use Level 1-10 Pass/Fail. */
export const DIAGNOSTIC_CHART_TESTS = ['Math', 'English'] as const;

/**
 * Levels each Level 1-9 test actually assesses (Oasis A.C.E. placement map): Reading covers
 * Levels 1-8; Word Building covers Levels 2-9, where Level 9 is Etymology.
 */
export const DIAGNOSTIC_LEVEL_RANGE = {
  Reading: { min: 1, max: 8 },
  WordBuilding: { min: 2, max: 9 },
} as const;

export function diagnosticLevelsFor(test: 'Reading' | 'WordBuilding'): number[] {
  const { min, max } = DIAGNOSTIC_LEVEL_RANGE[test];
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

/** Each level holds twelve PACEs, so Level 1 starts at 1001, Level 2 at 1013, and so on. */
export function firstPaceOfLevel(level: number): number {
  return 1001 + (level - 1) * 12;
}

/**
 * Provisional start PACE: the first level failed begins at the first PACE of that level.
 * A pass places nothing by itself. Returns null for a pass or for a level the test does
 * not assess. Reference only; the full diagnostic report decides.
 */
export function recommendedStartPace(
  test: 'Reading' | 'WordBuilding',
  level: number,
  outcome: 'Pass' | 'Fail' | null,
): number | null {
  if (outcome !== 'Fail') return null;
  const { min, max } = DIAGNOSTIC_LEVEL_RANGE[test];
  return level >= min && level <= max ? firstPaceOfLevel(level) : null;
}

export function isDiagnosticChartTest(test: DiagnosticTest | null | undefined): boolean {
  return test === 'Math' || test === 'English';
}

export interface LevelPlacement {
  /** The lowest level failed in the sitting, or null when nothing was failed. */
  firstFailedLevel: number | null;
  /** First PACE of that level; null when there is no failed level to place from. */
  recommendedStartPace: number | null;
  /** Why the Head should check the full report: every level passed, or a pass above a fail. */
  review: 'allPassed' | 'conflict' | null;
}

/**
 * Placement for a Reading or Word Building sitting: begin at the first PACE of the first
 * level failed. If every tested level passes there is nothing to place from, and a pass
 * above the first fail is inconsistent, so both are flagged for manual review.
 */
export function placementFromLevels(
  test: 'Reading' | 'WordBuilding',
  passedLevels: readonly number[],
  failedLevels: readonly number[],
): LevelPlacement {
  const firstFailedLevel = failedLevels.length > 0 ? Math.min(...failedLevels) : null;
  if (firstFailedLevel === null) {
    return { firstFailedLevel: null, recommendedStartPace: null, review: 'allPassed' };
  }
  const conflict = passedLevels.some((level) => level > firstFailedLevel);
  return {
    firstFailedLevel,
    recommendedStartPace: recommendedStartPace(test, firstFailedLevel, 'Fail'),
    review: conflict ? 'conflict' : null,
  };
}

const diagnosticPaceNumber = z.number().int().min(1001).max(1144);

const diagnosticLevelResult = z.object({
  level: z.number().int().min(1).max(9),
  outcome: diagnosticOutcome,
});

/** One sitting: Pass or Fail for each level the student was tested on. */
const diagnosticLevelInput = z
  .object({
    studentId: z.string().trim().min(1),
    test: z.enum(['WordBuilding', 'Reading']),
    levelResults: z.array(diagnosticLevelResult).min(1),
  })
  .superRefine(({ test, levelResults }, ctx) => {
    const { min, max } = DIAGNOSTIC_LEVEL_RANGE[test];
    const seen = new Set<number>();
    levelResults.forEach(({ level }, index) => {
      if (level < min || level > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${test === 'Reading' ? 'Reading' : 'Word Building'} assesses Levels ${String(min)}-${String(max)}`,
          path: ['levelResults', index, 'level'],
        });
      }
      if (seen.has(level)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Each level can only be recorded once',
          path: ['levelResults', index, 'level'],
        });
      }
      seen.add(level);
    });
  });

const diagnosticChartInput = z
  .object({
    studentId: z.string().trim().min(1),
    test: z.enum(DIAGNOSTIC_CHART_TESTS),
    attemptedPaceNumbers: z.array(diagnosticPaceNumber).min(1),
    circledPaceNumbers: z.array(diagnosticPaceNumber),
  })
  .superRefine(({ attemptedPaceNumbers, circledPaceNumbers }, ctx) => {
    if (new Set(attemptedPaceNumbers).size !== attemptedPaceNumbers.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'attemptedPaceNumbers must not contain duplicates',
        path: ['attemptedPaceNumbers'],
      });
    }
    const attempted = new Set(attemptedPaceNumbers);
    if (
      new Set(circledPaceNumbers).size !== circledPaceNumbers.length ||
      circledPaceNumbers.some((paceNumber) => !attempted.has(paceNumber))
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'circledPaceNumbers must be unique and among the attempted PACEs',
        path: ['circledPaceNumbers'],
      });
    }
  });

export const diagnosticResultInput = z.union([diagnosticChartInput, diagnosticLevelInput]);
export type DiagnosticResultInput = z.infer<typeof diagnosticResultInput>;

export interface PacePlacement {
  /** Circled PACEs below the performance level, to be completed before moving on. */
  learningGaps: number[];
  /** The PACE the student advances from; null when the whole catalogue was passed. */
  performanceLevelPace: number | null;
}

/**
 * Reads a PACE chart the way the printed diagnostic does. Three circled PACEs in a row
 * (adjacent attempts) end the test and the student advances from the first of them.
 * Without such a run the student advances from the PACE after the last one passed.
 */
export function derivePacePlacement(
  attemptedPaceNumbers: readonly number[],
  circledPaceNumbers: readonly number[],
): PacePlacement {
  const attempted = [...new Set(attemptedPaceNumbers)].sort((left, right) => left - right);
  const circled = new Set(circledPaceNumbers);
  let performanceLevelPace: number | null = null;
  for (let index = 0; index + 2 < attempted.length; index += 1) {
    const [first, second, third] = [attempted[index], attempted[index + 1], attempted[index + 2]];
    if (
      first !== undefined &&
      second !== undefined &&
      third !== undefined &&
      circled.has(first) &&
      circled.has(second) &&
      circled.has(third)
    ) {
      performanceLevelPace = first;
      break;
    }
  }
  if (performanceLevelPace === null) {
    const passed = attempted.filter((paceNumber) => !circled.has(paceNumber));
    const lastPassed = passed.length ? Math.max(...passed) : null;
    const next = lastPassed === null ? attempted[0] : lastPassed + 1;
    performanceLevelPace = next !== undefined && next <= 1144 ? next : null;
  }
  const boundary = performanceLevelPace ?? Number.POSITIVE_INFINITY;
  return {
    learningGaps: attempted.filter(
      (paceNumber) => circled.has(paceNumber) && paceNumber < boundary,
    ),
    performanceLevelPace,
  };
}

export const PACE_CATALOGUE = Array.from({ length: 144 }, (_, index) => 1001 + index);

export function paceLevelForNumber(paceNumber: number): number {
  return Math.floor((paceNumber - 1001) / 12) + 1;
}

export function availablePacesAhead(
  currentPaceNumber: number,
  paceNumbers: readonly number[],
): number[] {
  return [...new Set(paceNumbers)]
    .filter((paceNumber) => paceNumber > currentPaceNumber)
    .sort((left, right) => left - right);
}

export const PACE_REORDER_THRESHOLD = 3;

/**
 * True while fewer than three PACEs ahead of the current one are covered. Pass every
 * supplied or on-order PACE as `coveredPaceNumbers`. `remainingInCatalogue` caps the
 * threshold near the end of the catalogue, where fewer than three PACEs are left to order.
 */
export function requiresPaceReorder(
  currentPaceNumber: number,
  coveredPaceNumbers: readonly number[],
  remainingInCatalogue: number = PACE_REORDER_THRESHOLD,
): boolean {
  const coveredCount = availablePacesAhead(currentPaceNumber, coveredPaceNumbers).length;
  return (
    currentPaceNumber < 1144 &&
    coveredCount < Math.min(PACE_REORDER_THRESHOLD, remainingInCatalogue)
  );
}

const studentPaceNumbersInput = z
  .object({
    studentId: z.string().trim().min(1),
    subjectId: z.string().trim().min(1),
    paceNumbers: z.array(z.number().int().min(1001).max(1144)).min(1),
  })
  .superRefine(({ paceNumbers }, ctx) => {
    if (new Set(paceNumbers).size !== paceNumbers.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'paceNumbers must not contain duplicates',
        path: ['paceNumbers'],
      });
    }
  });

export const bulkPaceInventoryOrderInput = studentPaceNumbersInput;

export const currentStudentPaceSupplyInput = studentPaceNumbersInput;

const catalogPaceNumber = z.number().int().min(1001).max(1144);

function hasDuplicates(values: readonly number[]): boolean {
  return new Set(values).size !== values.length;
}

/** Adds `quantity` spares of each PACE number for one subject. */
export const addPaceExtrasInput = z
  .object({
    subjectId: z.string().trim().min(1),
    paceNumbers: z.array(catalogPaceNumber).min(1),
    quantity: z.number().int().min(1).max(100),
  })
  .refine(({ paceNumbers }) => !hasDuplicates(paceNumbers), {
    message: 'paceNumbers must not contain duplicates',
    path: ['paceNumbers'],
  });

/** Sets the spare count for one PACE; zero clears it. */
export const setPaceExtraQuantityInput = z.object({
  subjectId: z.string().trim().min(1),
  paceNumber: catalogPaceNumber,
  quantity: z.number().int().min(0).max(999),
});

/** Takes `extrasPaceNumbers` from spare stock and orders `orderPaceNumbers`, in one step. */
export const orderWithExtrasInput = z
  .object({
    studentId: z.string().trim().min(1),
    subjectId: z.string().trim().min(1),
    extrasPaceNumbers: z.array(catalogPaceNumber).default([]),
    orderPaceNumbers: z.array(catalogPaceNumber).default([]),
  })
  .superRefine(({ extrasPaceNumbers, orderPaceNumbers }, ctx) => {
    const all = [...extrasPaceNumbers, ...orderPaceNumbers];
    if (all.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'choose at least one PACE' });
    } else if (hasDuplicates(all)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'a PACE can be taken from extras or ordered, not both or twice',
      });
    }
  });

export const deleteDiagnosticResultInput = z.object({
  diagnosticId: z.string().trim().min(1),
});
