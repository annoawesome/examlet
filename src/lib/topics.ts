/** Pure helpers for grouping studysheets into topics. */
import { createId } from './id';
import type { StudysheetSummary, Topic, TopicSummary } from './types';

export function newTopic(name: string, description = '', now = Date.now()): Topic {
  return {
    id: createId(),
    name: name.trim() || 'Untitled topic',
    description: description.trim(),
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Splits sheets into those shown on their own and those inside a topic. A
 * sheet whose topic no longer exists is treated as unassigned, so it can never
 * become unreachable.
 */
export function partitionSheets(
  sheets: readonly StudysheetSummary[],
  topics: readonly Topic[],
): { unassigned: StudysheetSummary[]; byTopic: Map<string, StudysheetSummary[]> } {
  const topicIds = new Set(topics.map((topic) => topic.id));
  const unassigned: StudysheetSummary[] = [];
  const byTopic = new Map<string, StudysheetSummary[]>(topics.map((topic) => [topic.id, []]));

  for (const sheet of sheets) {
    if (sheet.topicId && topicIds.has(sheet.topicId)) byTopic.get(sheet.topicId)!.push(sheet);
    else unassigned.push(sheet);
  }

  return { unassigned, byTopic };
}

/** Topics with their sheet and card counts, in the order given. */
export function summarizeTopics(topics: readonly Topic[], sheets: readonly StudysheetSummary[]): TopicSummary[] {
  const { byTopic } = partitionSheets(sheets, topics);

  return topics.map((topic) => {
    const members = byTopic.get(topic.id) ?? [];
    return {
      ...topic,
      sheetCount: members.length,
      cardCount: members.reduce((sum, sheet) => sum + sheet.cardCount, 0),
    };
  });
}

export function sheetsInTopic(sheets: readonly StudysheetSummary[], topicId: string): StudysheetSummary[] {
  return sheets.filter((sheet) => sheet.topicId === topicId);
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
