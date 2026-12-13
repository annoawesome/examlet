import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { makeCards } from '../test/fixtures';
import { createTestRepository, renderWithRepository } from '../test/renderWithRepository';
import { TopicStudyPage } from './TopicStudyPage';

async function setup(exclude: string[] = []) {
  const repository = createTestRepository();
  await repository.saveTopic({ id: 't1', name: 'Modern Algebra', description: '', createdAt: 0, updatedAt: 0 });
  for (const [id, title, count] of [
    ['rings', 'Rings', 2],
    ['groups', 'Groups', 2],
    ['fields', 'Fields', 1],
  ] as const) {
    await repository.save(
      { id, title, description: '', createdAt: 0, updatedAt: 0, topicId: 't1' },
      makeCards(count, id).map((c) => ({ ...c, id: `${id}-${c.id}`, term: `${title} ${c.term}` })),
    );
  }

  renderWithRepository(<TopicStudyPage topicId="t1" direction="term" exclude={exclude} />, repository);
  await screen.findByText(/Card 1 of/);
}

describe('TopicStudyPage', () => {
  it('studies the cards of every included sheet', async () => {
    await setup(['fields']);

    expect(screen.getByText(/Card 1 of 4/)).toBeInTheDocument();
  });

  it('breaks the score down by studysheet', async () => {
    const user = userEvent.setup();
    await setup();

    for (let i = 0; i < 5; i++) {
      const sheet = document.querySelector('.study-sheet-label')?.textContent;
      await user.keyboard(' ');
      await user.keyboard(sheet === 'Rings' ? '1' : '2');
    }

    expect(screen.getByText('60%')).toBeInTheDocument();
    const rows = within(screen.getByText('By studysheet').parentElement!).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['Rings0% 0/2', 'Fields100% 1/1', 'Groups100% 2/2']);
  });

  it('goes through the oldest sheet first, each in card order, when sequential', async () => {
    const user = userEvent.setup();
    const repository = createTestRepository();
    await repository.saveTopic({ id: 't1', name: 'Modern Algebra', description: '', createdAt: 0, updatedAt: 0 });
    // Updated most recently first, so creation order differs from the topic page's listing.
    for (const [id, title, createdAt, updatedAt] of [
      ['groups', 'Groups', 1, 30],
      ['rings', 'Rings', 2, 10],
      ['fields', 'Fields', 3, 20],
    ] as const) {
      await repository.save(
        { id, title, description: '', createdAt, updatedAt, topicId: 't1' },
        makeCards(2, id).map((c) => ({ ...c, id: `${id}-${c.id}`, term: `${title} ${c.term}` })),
      );
    }

    renderWithRepository(<TopicStudyPage topicId="t1" direction="term" exclude={[]} order="sequential" />, repository);
    await screen.findByText(/Card 1 of/);

    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(document.querySelector('.flashcard-face:not([aria-hidden="true"]) .flashcard-text')?.textContent ?? '');
      await user.keyboard(' ');
      await user.keyboard('2');
    }
    expect(seen).toEqual(['Groups Term 1', 'Groups Term 2', 'Rings Term 1', 'Rings Term 2', 'Fields Term 1', 'Fields Term 2']);
  });
});
