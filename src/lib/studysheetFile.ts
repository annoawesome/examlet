/**
 * The portable `.studysheet.json` format. Exports are self-contained and
 * carry no ids, so importing the same file twice creates two sheets
 * instead of overwriting one.
 */
import { z } from 'zod';

import { createId } from './id';
import type { Card, Studysheet, StudysheetWithCards } from './types';

export const FILE_FORMAT = 'examlet.studysheet';
export const FILE_VERSION = 1;
export const FILE_EXTENSION = '.studysheet.json';

const NOT_A_STUDYSHEET = 'This is not an Examlet studysheet file.';
const MISSING_TITLE_OR_CARDS = 'The studysheet is missing its title or cards.';

/**
 * Zod reports issues in the order of each object's keys, so the first issue
 * is the most fundamental problem: wrong format before wrong version before
 * a bad sheet before a bad card. Unknown keys are dropped.
 */
/** One portable sheet: shared by `.studysheet.json` and `.topic.json` files. */
export const portableStudysheetSchema = z.object(
  {
    title: z.string({ error: MISSING_TITLE_OR_CARDS }),
    description: z.string().catch(''),
    cards: z.array(z.object({ term: z.string(), definition: z.string() }), { error: MISSING_TITLE_OR_CARDS }),
  },
  { error: MISSING_TITLE_OR_CARDS },
);

export type PortableStudysheet = z.infer<typeof portableStudysheetSchema>;

const studysheetFileSchema = z.object(
  {
    format: z.literal(FILE_FORMAT, { error: NOT_A_STUDYSHEET }),
    version: z.literal(FILE_VERSION, {
      error: (issue) => `Unsupported studysheet file version: ${String(issue.input)}.`,
    }),
    exportedAt: z.string().catch(''),
    studysheet: portableStudysheetSchema,
  },
  { error: NOT_A_STUDYSHEET },
);

export type StudysheetFile = z.infer<typeof studysheetFileSchema>;

export class StudysheetFileError extends Error {
  override name = 'StudysheetFileError';
}

export function toStudysheetFile({ sheet, cards }: StudysheetWithCards, now = new Date()): StudysheetFile {
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    exportedAt: now.toISOString(),
    studysheet: toPortableStudysheet({ sheet, cards }),
  };
}

export function toPortableStudysheet({ sheet, cards }: StudysheetWithCards): PortableStudysheet {
  return {
    title: sheet.title,
    description: sheet.description,
    cards: cards.map(({ term, definition }) => ({ term, definition })),
  };
}

export function serializeStudysheet(data: StudysheetWithCards, now?: Date): string {
  return JSON.stringify(toStudysheetFile(data, now), null, 2);
}

/** Parses and validates file text, returning a brand new sheet with fresh ids. */
export function parseStudysheetFile(text: string, now = Date.now()): StudysheetWithCards {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new StudysheetFileError('This file is not valid JSON.');
  }

  return fromPortableStudysheet(validate(raw).studysheet, now);
}

/** Builds a brand new stored sheet, with fresh ids, from its portable form. */
export function fromPortableStudysheet(portable: PortableStudysheet, now = Date.now()): StudysheetWithCards {
  const sheet: Studysheet = {
    id: createId(),
    title: portable.title.trim() || 'Imported studysheet',
    description: portable.description,
    createdAt: now,
    updatedAt: now,
  };

  const cards: Card[] = portable.cards.map((card, position) => ({
    id: createId(),
    sheetId: sheet.id,
    term: card.term,
    definition: card.definition,
    position,
  }));

  return { sheet, cards };
}

/** "Modern Algebra: Exam 2" → "modern-algebra-exam-2.studysheet.json" */
export function fileNameFor(title: string, extension = FILE_EXTENSION, fallback = 'studysheet'): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return `${slug || fallback}${extension}`;
}

function validate(raw: unknown): StudysheetFile {
  const result = studysheetFileSchema.safeParse(raw);
  if (result.success) return result.data;

  const [issue] = result.error.issues;
  const [, , cardIndex] = issue?.path ?? [];
  if (typeof cardIndex === 'number') {
    throw new StudysheetFileError(`Card ${cardIndex + 1} needs a text term and definition.`);
  }
  throw new StudysheetFileError(issue?.message ?? NOT_A_STUDYSHEET);
}
