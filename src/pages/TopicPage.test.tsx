import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { makeCards } from '../test/fixtures';
import { createTestRepository, renderWithRepository } from '../test/renderWithRepository';
import { TopicPage } from './TopicPage';

async function setup() {
  const repository = createTestRepository();
  await repository.saveTopic({ id: 't1', name: 'Modern Algebra', description: '', createdAt: 0, updatedAt: 0 });
  const sheet = (id: string, title: string, topicId?: string) => ({ id, title, description: '', createdAt: 0, updatedAt: 0, ...(topicId ? { topicId } : {}) });
  const cards = (id: string, count: number) => makeCards(count, id).map((c) => ({ ...c, id: `${id}-${c.id}` }));

  await repository.save(sheet('rings', 'Rings', 't1'), cards('rings', 2));
  await repository.save(sheet('groups', 'Groups', 't1'), cards('groups', 3));
  await repository.save(sheet('bio', 'Cell Biology'), cards('bio', 1));

  renderWithRepository(<TopicPage topicId="t1" />, repository);
  await screen.findByDisplayValue('Modern Algebra');
  return repository;
}

describe('TopicPage', () => {
  it('studies every sheet by default and lets the user leave some out', async () => {
    const user = userEvent.setup();
    await setup();

    expect(screen.getByText('5 cards from 2 studysheets')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study 5 cards' })).toHaveAttribute('href', '#/topics/t1/study');

    await user.click(screen.getByRole('checkbox', { name: /Rings/ }));

    expect(screen.getByText('3 cards from 1 studysheet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Study 3 cards' })).toHaveAttribute('href', '#/topics/t1/study?exclude=rings');
  });

  it('adds and removes studysheets', async () => {
    const user = userEvent.setup();
    const repository = await setup();

    await user.click(screen.getByRole('button', { name: 'Add Cell Biology to topic' }));
    expect(await screen.findByRole('heading', { name: 'Cell Biology' })).toBeInTheDocument();
    expect((await repository.get('bio'))?.sheet.topicId).toBe('t1');

    await user.click(screen.getByRole('button', { name: 'Remove Rings from topic' }));
    expect(await screen.findByRole('button', { name: 'Add Rings to topic' })).toBeInTheDocument();
    expect((await repository.get('rings'))?.sheet.topicId).toBeUndefined();
  });

  it('saves edits to the name and description', async () => {
    const user = userEvent.setup();
    const repository = await setup();

    await user.type(screen.getByPlaceholderText(/What does this topic cover/), 'Rings and groups');
    await screen.findByText('All changes saved', {}, { timeout: 2000 });

    expect((await repository.getTopic('t1'))?.description).toBe('Rings and groups');
  });
});
