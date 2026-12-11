import { describe, expect, it } from 'vitest';

import { newTopic, partitionSheets, summarizeTopics } from './topics';
import type { StudysheetSummary, Topic } from './types';

const topic = (id: string): Topic => ({ id, name: id, description: '', createdAt: 0, updatedAt: 0 });
const sheet = (id: string, cardCount: number, topicId?: string): StudysheetSummary => ({
  id,
  title: id,
  description: '',
  createdAt: 0,
  updatedAt: 0,
  cardCount,
  ...(topicId ? { topicId } : {}),
});

describe('partitionSheets', () => {
  it('hides sheets that belong to a topic from the main list', () => {
    const { unassigned, byTopic } = partitionSheets([sheet('a', 1), sheet('b', 2, 't1'), sheet('c', 3, 't1')], [topic('t1')]);

    expect(unassigned.map((s) => s.id)).toEqual(['a']);
    expect(byTopic.get('t1')?.map((s) => s.id)).toEqual(['b', 'c']);
  });

  it('keeps sheets whose topic is gone reachable in the main list', () => {
    const { unassigned } = partitionSheets([sheet('orphan', 1, 'deleted')], []);

    expect(unassigned.map((s) => s.id)).toEqual(['orphan']);
  });
});

describe('summarizeTopics', () => {
  it('counts sheets and cards per topic', () => {
    const summaries = summarizeTopics([topic('t1'), topic('t2')], [sheet('a', 2, 't1'), sheet('b', 3, 't1'), sheet('c', 5)]);

    expect(summaries.map(({ id, sheetCount, cardCount }) => [id, sheetCount, cardCount])).toEqual([
      ['t1', 2, 5],
      ['t2', 0, 0],
    ]);
  });
});

describe('newTopic', () => {
  it('trims the name and falls back to a default', () => {
    expect(newTopic('  Algebra ').name).toBe('Algebra');
    expect(newTopic('   ').name).toBe('Untitled topic');
  });
});
