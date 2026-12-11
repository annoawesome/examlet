import { describe, expect, it } from 'vitest';

import exampleFile from '../../examples/modern-algebra-exam-2.studysheet.json?raw';
import { makeCards } from '../test/fixtures';
import { StudysheetFileError } from './studysheetFile';
import { TOPIC_FILE_FORMAT, parseImportFile, parseTopicFile, serializeTopic } from './topicFile';
import type { Topic } from './types';

const topic: Topic = { id: 'topic-1', name: 'Modern Algebra', description: 'Final exam', createdAt: 1, updatedAt: 2 };

function sheetWith(id: string, title: string, cardCount: number) {
  return {
    sheet: { id, title, description: `${title} notes`, createdAt: 1, updatedAt: 1, topicId: topic.id },
    cards: makeCards(cardCount, id),
  };
}

describe('serializeTopic / parseTopicFile', () => {
  it('round-trips a topic and all of its sheets with fresh ids', () => {
    const sheets = [sheetWith('rings', 'Rings', 2), sheetWith('groups', 'Groups', 3)];
    const text = serializeTopic({ topic, sheets }, new Date('2026-01-01T00:00:00Z'));

    const imported = parseTopicFile(text, 1000);

    expect(imported.topic.id).not.toBe(topic.id);
    expect(imported.topic).toMatchObject({ name: 'Modern Algebra', description: 'Final exam', createdAt: 1000 });
    expect(imported.sheets.map(({ sheet }) => sheet.title)).toEqual(['Rings', 'Groups']);
    expect(imported.sheets.map(({ cards }) => cards.length)).toEqual([2, 3]);

    for (const { sheet, cards } of imported.sheets) {
      expect(sheet.topicId).toBe(imported.topic.id);
      expect(['rings', 'groups']).not.toContain(sheet.id);
      expect(cards.every((card) => card.sheetId === sheet.id)).toBe(true);
    }
  });

  it('carries no internal ids in the file', () => {
    const text = serializeTopic({ topic, sheets: [sheetWith('rings', 'Rings', 1)] });

    expect(text).not.toContain('topic-1');
    expect(text).not.toContain('"rings"');
    expect(JSON.parse(text)).toMatchObject({ format: TOPIC_FILE_FORMAT, version: 1 });
  });

  it.each([
    ['not JSON', 'nope', 'not valid JSON'],
    ['a wrong format', JSON.stringify({ format: 'other', version: 1 }), 'not an Examlet topic'],
    ['a future version', JSON.stringify({ format: TOPIC_FILE_FORMAT, version: 9, topic: {} }), 'Unsupported topic file version: 9'],
    ['a missing name', JSON.stringify({ format: TOPIC_FILE_FORMAT, version: 1, topic: { studysheets: [] } }), 'missing its name'],
    [
      'a bad card',
      JSON.stringify({
        format: TOPIC_FILE_FORMAT,
        version: 1,
        topic: { name: 'T', studysheets: [{ title: 'A', cards: [] }, { title: 'B', cards: [{ term: 'x' }] }] },
      }),
      'Studysheet 2, card 1 needs a text term and definition.',
    ],
  ])('rejects %s', (_, text, message) => {
    expect(() => parseTopicFile(text)).toThrow(StudysheetFileError);
    expect(() => parseTopicFile(text)).toThrow(message);
  });
});

describe('parseImportFile', () => {
  it('reads existing studysheet files unchanged', () => {
    const result = parseImportFile(exampleFile);

    expect(result.kind).toBe('studysheet');
    if (result.kind === 'studysheet') expect(result.data.sheet.topicId).toBeUndefined();
  });

  it('reads topic files', () => {
    const result = parseImportFile(serializeTopic({ topic, sheets: [sheetWith('rings', 'Rings', 1)] }));

    expect(result.kind).toBe('topic');
  });

  it('rejects anything else', () => {
    expect(() => parseImportFile('{"nope":1}')).toThrow('not an Examlet studysheet or topic file');
  });
});
