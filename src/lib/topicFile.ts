/**
 * The portable `.topic.json` format: one topic with every one of its sheets
 * embedded. Like studysheet files it carries no ids, so each import creates a
 * new topic with new sheets.
 */
import { z } from 'zod';

import { createId } from './id';
import {
  FILE_FORMAT as STUDYSHEET_FORMAT,
  StudysheetFileError,
  fromPortableStudysheet,
  parseStudysheetFile,
  portableStudysheetSchema,
  toPortableStudysheet,
} from './studysheetFile';
import type { StudysheetWithCards, Topic } from './types';

export const TOPIC_FILE_FORMAT = 'examlet.topic';
export const TOPIC_FILE_VERSION = 1;
export const TOPIC_FILE_EXTENSION = '.topic.json';

const NOT_A_TOPIC = 'This is not an Examlet topic file.';
const MISSING_NAME_OR_SHEETS = 'The topic is missing its name or studysheets.';

const topicFileSchema = z.object(
  {
    format: z.literal(TOPIC_FILE_FORMAT, { error: NOT_A_TOPIC }),
    version: z.literal(TOPIC_FILE_VERSION, {
      error: (issue) => `Unsupported topic file version: ${String(issue.input)}.`,
    }),
    exportedAt: z.string().catch(''),
    topic: z.object(
      {
        name: z.string({ error: MISSING_NAME_OR_SHEETS }),
        description: z.string().catch(''),
        studysheets: z.array(portableStudysheetSchema, { error: MISSING_NAME_OR_SHEETS }),
      },
      { error: MISSING_NAME_OR_SHEETS },
    ),
  },
  { error: NOT_A_TOPIC },
);

export type TopicFile = z.infer<typeof topicFileSchema>;

export interface TopicWithSheets {
  topic: Topic;
  sheets: StudysheetWithCards[];
}

export function toTopicFile({ topic, sheets }: TopicWithSheets, now = new Date()): TopicFile {
  return {
    format: TOPIC_FILE_FORMAT,
    version: TOPIC_FILE_VERSION,
    exportedAt: now.toISOString(),
    topic: {
      name: topic.name,
      description: topic.description,
      studysheets: sheets.map(toPortableStudysheet),
    },
  };
}

export function serializeTopic(data: TopicWithSheets, now?: Date): string {
  return JSON.stringify(toTopicFile(data, now), null, 2);
}

/** Parses and validates topic file text into a new topic and sheets with fresh ids. */
export function parseTopicFile(text: string, now = Date.now()): TopicWithSheets {
  return fromTopicFile(validateTopic(parseJson(text)), now);
}

export type ImportedFile = { kind: 'studysheet'; data: StudysheetWithCards } | { kind: 'topic'; data: TopicWithSheets };

/** Reads either kind of Examlet file, choosing by its `format` field. */
export function parseImportFile(text: string, now = Date.now()): ImportedFile {
  const raw = parseJson(text);
  const format = typeof raw === 'object' && raw !== null && 'format' in raw ? raw.format : undefined;

  if (format === TOPIC_FILE_FORMAT) return { kind: 'topic', data: fromTopicFile(validateTopic(raw), now) };
  if (format === STUDYSHEET_FORMAT) return { kind: 'studysheet', data: parseStudysheetFile(text, now) };

  throw new StudysheetFileError('This is not an Examlet studysheet or topic file.');
}

function fromTopicFile(file: TopicFile, now: number): TopicWithSheets {
  const topic: Topic = {
    id: createId(),
    name: file.topic.name.trim() || 'Imported topic',
    description: file.topic.description,
    createdAt: now,
    updatedAt: now,
  };

  // Keep the exported order: the first sheet is the most recently updated.
  const sheets = file.topic.studysheets.map((portable, index) => {
    const { sheet, cards } = fromPortableStudysheet(portable, now - index);
    return { sheet: { ...sheet, topicId: topic.id }, cards };
  });

  return { topic, sheets };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new StudysheetFileError('This file is not valid JSON.');
  }
}

function validateTopic(raw: unknown): TopicFile {
  const result = topicFileSchema.safeParse(raw);
  if (result.success) return result.data;

  const [issue] = result.error.issues;
  // Paths look like ['topic', 'studysheets', sheetIndex, 'cards', cardIndex, …].
  const [, , sheetIndex, , cardIndex] = issue?.path ?? [];
  if (typeof sheetIndex === 'number') {
    const where = `Studysheet ${sheetIndex + 1}`;
    if (typeof cardIndex === 'number') {
      throw new StudysheetFileError(`${where}, card ${cardIndex + 1} needs a text term and definition.`);
    }
    throw new StudysheetFileError(`${where}: ${issue?.message ?? MISSING_NAME_OR_SHEETS}`);
  }
  throw new StudysheetFileError(issue?.message ?? NOT_A_TOPIC);
}
