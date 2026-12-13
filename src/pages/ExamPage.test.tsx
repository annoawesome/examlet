import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { makeCards } from '../test/fixtures';
import { createTestRepository, renderWithRepository } from '../test/renderWithRepository';
import { StudyPage } from './StudyPage';

async function setup(
  user: UserEvent,
  { count = 3, batchSize = 2, direction = 'term' as 'term' | 'definition', order = 'shuffled' as 'shuffled' | 'sequential' } = {},
) {
  const repository = createTestRepository();
  await repository.save({ id: 's1', title: 'Algebra', description: '', createdAt: 0, updatedAt: 0 }, makeCards(count, 's1'));

  renderWithRepository(<StudyPage sheetId="s1" direction={direction} order={order} mode="exam" />, repository);

  const input = await screen.findByLabelText('Questions per batch');
  await user.clear(input);
  await user.type(input, String(batchSize));
  await user.click(screen.getByRole('button', { name: 'Start exam' }));
}

async function answer(user: UserEvent, text: string) {
  await user.type(screen.getByRole('textbox', { name: /Your answer/ }), text);
  await user.click(screen.getByRole('button', { name: /^Next/ }));
}

function letter() {
  return document.querySelector('.exam-letter')?.textContent;
}

function scoreDetail() {
  return screen.getByText(/Final score/).textContent;
}

describe('StudyPage in exam mode', () => {
  it('answers, grades and reviews batch by batch, then shows the whole exam', async () => {
    const user = userEvent.setup();
    await setup(user);

    expect(screen.getByText(/Question 1 of 2 · Batch 1/)).toBeInTheDocument();
    expect(screen.getByText('Term')).toBeInTheDocument();
    expect(screen.queryByText(/^Definition \d$/)).not.toBeInTheDocument();

    await answer(user, 'my first answer');
    await user.click(screen.getByRole('button', { name: "I don't know" }));

    // The skipped card is not graded.
    expect(screen.getByText(/Grading 1 of 1/)).toBeInTheDocument();
    expect(screen.getByText('my first answer')).toBeInTheDocument();
    expect(screen.getByText(/^Definition \d$/)).toBeInTheDocument();

    await user.keyboard('4'); // Mostly right = 3 points

    expect(screen.getByRole('heading', { name: 'Batch 1 results' })).toBeInTheDocument();
    expect(scoreDetail()).toBe('Final score 3 of 8 points across 2 questions');
    expect(letter()).toBe('F');
    expect(screen.getByText('38%')).toBeInTheDocument();
    expect(screen.getByText(/1\/5 · Skipped/)).toBeInTheDocument();
    expect(screen.getByText(/4\/5 · Mostly right/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continue (1 card left)' }));
    expect(screen.getByText(/Question 1 of 1 · Batch 2/)).toBeInTheDocument();

    await answer(user, 'last answer');
    await user.click(screen.getByRole('button', { name: /Completely right/ }));

    expect(screen.getByRole('heading', { name: 'Batch 2 results' })).toBeInTheDocument();
    expect(letter()).toBe('A');
    expect(screen.getByText(/Exam so far/)).toHaveTextContent('Exam so far: 58% (F) over 3 questions');
    expect(screen.queryByRole('button', { name: /Continue/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Finish exam' }));

    expect(screen.getByRole('heading', { name: 'Exam results' })).toBeInTheDocument();
    expect(scoreDetail()).toBe('Final score 7 of 12 points across 3 questions');
    expect(letter()).toBe('F');
    expect(screen.getByRole('button', { name: 'New exam' })).toBeInTheDocument();
  });

  it('only submits a written answer, with the button or Ctrl+Enter', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 2, batchSize: 2 });

    expect(screen.getByRole('button', { name: /^Next/ })).toBeDisabled();

    await user.type(screen.getByRole('textbox', { name: /Your answer/ }), 'typed');
    await user.keyboard('{Control>}{Enter}{/Control}');

    expect(screen.getByText(/Question 2 of 2/)).toBeInTheDocument();
  });

  it('goes back to edit an earlier answer', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 2, batchSize: 2 });

    await answer(user, 'draft');
    await user.click(screen.getByRole('button', { name: '← Back' }));

    expect(screen.getByRole('textbox', { name: /Your answer/ })).toHaveValue('draft');
  });

  it('retrying a batch replaces its answers and scores', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 1, batchSize: 1 });

    await answer(user, 'wrong idea');
    await user.keyboard('1');
    expect(letter()).toBe('F');

    await user.click(screen.getByRole('button', { name: 'Retry this batch' }));
    expect(screen.getByRole('textbox', { name: /Your answer/ })).toHaveValue('');

    await answer(user, 'right idea');
    await user.keyboard('5');
    await user.click(screen.getByRole('button', { name: 'Finish exam' }));

    expect(scoreDetail()).toBe('Final score 4 of 4 points across 1 question');
    expect(screen.getByText('right idea')).toBeInTheDocument();
    expect(screen.queryByText('wrong idea')).not.toBeInTheDocument();
  });

  it('quitting early leaves out cards that were not answered or graded', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 5, batchSize: 5 });

    await user.click(screen.getByRole('button', { name: "I don't know" }));
    await answer(user, 'not graded');
    await user.click(screen.getByRole('button', { name: 'Quit exam' }));

    expect(screen.getByRole('heading', { name: 'Exam results' })).toBeInTheDocument();
    expect(scoreDetail()).toBe('Final score 0 of 4 points across 1 question');
    expect(screen.queryByText('not graded')).not.toBeInTheDocument();
  });

  it('starts a new exam from the setup screen', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 1, batchSize: 1 });

    await user.click(screen.getByRole('button', { name: 'Quit exam' }));
    expect(screen.getByText(/No answers were scored/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New exam' }));
    expect(screen.getByRole('button', { name: 'Start exam' })).toBeInTheDocument();
  });

  it('asks with the definition in reverse mode', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 1, batchSize: 1, direction: 'definition' });

    expect(screen.getByText(/^Definition \d$/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your answer (term)' })).toBeInTheDocument();
  });

  it('asks the questions in card order when sequential', async () => {
    const user = userEvent.setup();
    await setup(user, { count: 4, batchSize: 2, order: 'sequential' });

    expect(screen.getByText('Term 1')).toBeInTheDocument();
    await answer(user, 'a');
    expect(screen.getByText('Term 2')).toBeInTheDocument();
  });
});
