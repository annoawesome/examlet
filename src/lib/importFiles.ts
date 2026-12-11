import type { StudysheetRepository } from './repository';
import { withTopic } from './repository';
import { FILE_EXTENSION, StudysheetFileError, fileNameFor } from './studysheetFile';
import { TOPIC_FILE_EXTENSION, parseImportFile, serializeTopic } from './topicFile';
import type { Studysheet, Topic } from './types';

/** What the import file pickers accept: both kinds of Examlet file. */
export const IMPORT_ACCEPT = `${FILE_EXTENSION},${TOPIC_FILE_EXTENSION},application/json,.json`;

export interface ImportResult {
  /** Names of what was created: sheet titles and topic names. */
  imported: string[];
  /** One readable message per file that could not be imported. */
  failed: string[];
}

/**
 * Imports `.studysheet.json` and `.topic.json` files. With `intoTopicId`,
 * studysheets (including every sheet inside a topic file) land in that topic
 * instead of creating new topics.
 */
export async function importFiles(
  repository: StudysheetRepository,
  files: readonly Pick<File, 'name' | 'text'>[],
  intoTopicId?: string,
): Promise<ImportResult> {
  const result: ImportResult = { imported: [], failed: [] };

  for (const file of files) {
    try {
      const parsed = parseImportFile(await file.text());

      if (parsed.kind === 'studysheet') {
        const { sheet, cards } = parsed.data;
        await repository.save(intoTopicId ? withTopic(sheet, intoTopicId) : sheet, cards);
        result.imported.push(sheet.title);
      } else if (intoTopicId) {
        for (const { sheet, cards } of parsed.data.sheets) {
          await repository.save(withTopic(sheet, intoTopicId), cards);
          result.imported.push(sheet.title);
        }
      } else {
        await repository.saveTopicWithSheets(parsed.data.topic, parsed.data.sheets);
        result.imported.push(parsed.data.topic.name);
      }
    } catch (error) {
      const reason = error instanceof StudysheetFileError ? error.message : 'Could not read the file.';
      result.failed.push(`${file.name}: ${reason}`);
    }
  }

  return result;
}

export function importNotice({ imported, failed }: ImportResult): { tone: 'error' | 'success'; text: string } | null {
  if (failed.length) return { tone: 'error', text: failed.join(' ') };
  if (imported.length) return { tone: 'success', text: `Imported ${imported.join(', ')}.` };
  return null;
}

/** Loads every sheet of a topic and builds its `.topic.json` download. */
export async function exportTopic(
  repository: StudysheetRepository,
  topic: Topic,
  sheets: readonly Pick<Studysheet, 'id'>[],
): Promise<{ fileName: string; text: string }> {
  const loaded = await Promise.all(sheets.map((sheet) => repository.get(sheet.id)));
  return {
    fileName: fileNameFor(topic.name, TOPIC_FILE_EXTENSION, 'topic'),
    text: serializeTopic({ topic, sheets: loaded.filter((sheet) => sheet !== undefined) }),
  };
}
