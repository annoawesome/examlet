import { beforeEach, describe, expect, it } from 'vitest';

import { makeCards, uniqueDbName } from '../test/fixtures';
import { createIndexedDbRepository, type StudysheetRepository } from './repository';
import type { Studysheet, Topic } from './types';

function sheet(id: string, updatedAt: number): Studysheet {
  return { id, title: `Sheet ${id}`, description: '', createdAt: 0, updatedAt };
}

describe('IndexedDB repository', () => {
  let repo: StudysheetRepository;

  beforeEach(() => {
    repo = createIndexedDbRepository(uniqueDbName());
  });

  it('saves and loads a sheet with ordered cards', async () => {
    const cards = makeCards(3, 's1').reverse();
    await repo.save(sheet('s1', 1), cards);

    const loaded = await repo.get('s1');

    expect(loaded?.sheet.title).toBe('Sheet s1');
    expect(loaded?.cards.map((c) => c.position)).toEqual([0, 1, 2]);
  });

  it('returns undefined for unknown sheets', async () => {
    expect(await repo.get('missing')).toBeUndefined();
  });

  it('replaces cards on save instead of accumulating them', async () => {
    await repo.save(sheet('s1', 1), makeCards(5, 's1'));
    await repo.save(sheet('s1', 2), makeCards(2, 's1'));

    expect((await repo.get('s1'))?.cards).toHaveLength(2);
  });

  it('lists summaries with card counts, most recently updated first', async () => {
    await repo.save(sheet('old', 1), makeCards(1, 'old').map((c) => ({ ...c, id: `old-${c.id}` })));
    await repo.save(sheet('new', 2), makeCards(3, 'new').map((c) => ({ ...c, id: `new-${c.id}` })));

    const summaries = await repo.listSummaries();

    expect(summaries.map((s) => [s.id, s.cardCount])).toEqual([
      ['new', 3],
      ['old', 1],
    ]);
  });

  it('deletes a sheet and only its cards', async () => {
    await repo.save(sheet('a', 1), makeCards(2, 'a').map((c) => ({ ...c, id: `a-${c.id}` })));
    await repo.save(sheet('b', 1), makeCards(2, 'b').map((c) => ({ ...c, id: `b-${c.id}` })));

    await repo.delete('a');

    expect(await repo.get('a')).toBeUndefined();
    expect((await repo.get('b'))?.cards).toHaveLength(2);
  });

  it('stores large definitions', async () => {
    const huge = 'x'.repeat(200_000);
    await repo.save(sheet('s1', 1), [{ ...makeCards(1, 's1')[0]!, definition: huge }]);

    expect((await repo.get('s1'))?.cards[0]?.definition).toHaveLength(200_000);
  });

  describe('topics', () => {
    const topic: Topic = { id: 't1', name: 'Algebra', description: '', createdAt: 0, updatedAt: 0 };
    const cardsOf = (id: string, count: number) => makeCards(count, id).map((c) => ({ ...c, id: `${id}-${c.id}` }));

    it('saves, lists and loads topics', async () => {
      await repo.saveTopic(topic);
      await repo.saveTopic({ ...topic, id: 't2', updatedAt: 5 });

      expect((await repo.listTopics()).map((t) => t.id)).toEqual(['t2', 't1']);
      expect(await repo.getTopic('t1')).toEqual(topic);
      expect(await repo.getTopic('missing')).toBeUndefined();
    });

    it('moves sheets into and out of a topic', async () => {
      await repo.save(sheet('s1', 1), cardsOf('s1', 1));

      await repo.setSheetTopic('s1', 't1');
      expect((await repo.get('s1'))?.sheet.topicId).toBe('t1');

      await repo.setSheetTopic('s1', null);
      expect((await repo.get('s1'))?.sheet).not.toHaveProperty('topicId');
    });

    it('keeps the sheets of a deleted topic when asked', async () => {
      await repo.saveTopic(topic);
      await repo.save({ ...sheet('in', 1), topicId: 't1' }, cardsOf('in', 2));
      await repo.save(sheet('out', 1), cardsOf('out', 1));

      await repo.deleteTopic('t1', { deleteSheets: false });

      expect(await repo.getTopic('t1')).toBeUndefined();
      const kept = await repo.get('in');
      expect(kept?.sheet).not.toHaveProperty('topicId');
      expect(kept?.cards).toHaveLength(2);
    });

    it('deletes a topic with its sheets and their cards only', async () => {
      await repo.saveTopic(topic);
      await repo.save({ ...sheet('in', 1), topicId: 't1' }, cardsOf('in', 2));
      await repo.save(sheet('out', 1), cardsOf('out', 1));

      await repo.deleteTopic('t1', { deleteSheets: true });

      expect(await repo.get('in')).toBeUndefined();
      expect((await repo.get('out'))?.cards).toHaveLength(1);
    });

    it('saves a topic with its sheets at once', async () => {
      await repo.saveTopicWithSheets(topic, [{ sheet: sheet('a', 1), cards: cardsOf('a', 3) }]);

      expect(await repo.getTopic('t1')).toEqual(topic);
      const saved = await repo.get('a');
      expect(saved?.sheet.topicId).toBe('t1');
      expect(saved?.cards).toHaveLength(3);
    });
  });
});
