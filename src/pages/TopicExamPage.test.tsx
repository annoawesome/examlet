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
    ['groups', 'Groups', 1],
    ['fields', 'Fields', 1],
  ] as const) {
    await repository.save(
      { id, title, description: '', createdAt: 0, updatedAt: 0, topicId: 't1' },
      makeCards(count, id).map((c) => ({ ...c, id: `${id}-${c.id}`, term: `${title} ${c.term}` })),
    );
  }

  renderWithRepository(<TopicStudyPage topicId="t1" direction="term" exclude={exclude} mode="exam" />, repository);
  await screen.findByRole('button', { name: 'Start exam' });
}

describe('TopicStudyPage in exam mode', () => {
  it('examines the included sheets and breaks the score down by sheet', async () => {
    const user = userEvent.setup();
    await setup(['fields']);

    expect(screen.getByText(/There are 3 cards/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start exam' }));

    for (let i = 0; i < 3; i++) {
      expect(document.querySelector('.study-sheet-label')?.textContent).toMatch(/Rings|Groups/);
      await user.type(screen.getByRole('textbox', { name: /Your answer/ }), 'answer');
      await user.click(screen.getByRole('button', { name: /^Next/ }));
    }

    for (let i = 0; i < 3; i++) {
      const sheet = document.querySelector('.study-sheet-label')?.textContent;
      await user.keyboard(sheet === 'Rings' ? '1' : '5');
    }

    await user.click(screen.getByRole('button', { name: 'Finish exam' }));

    const rows = within(screen.getByText('By studysheet').parentElement!).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['Rings0% 0/8', 'Groups100% 4/4']);
  });
});
