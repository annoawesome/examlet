import { describe, expect, it } from 'vitest';

import { hrefFor, parseRoute, type Route } from './routes';

describe('parseRoute', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/sheets/abc/edit', { name: 'edit', sheetId: 'abc' }],
    ['#/sheets/abc/study', { name: 'study', sheetId: 'abc', direction: 'term', order: 'shuffled' }],
    ['#/sheets/abc/study?show=definition', { name: 'study', sheetId: 'abc', direction: 'definition', order: 'shuffled' }],
    ['#/nope', { name: 'notFound' }],
    ['#/sheets/abc/edit/extra', { name: 'notFound' }],
    ['#/sheets/new/edit?topic=t1', { name: 'edit', sheetId: 'new', topicId: 't1' }],
    ['#/topics/t1', { name: 'topic', topicId: 't1' }],
    ['#/topics/t1/study', { name: 'topicStudy', topicId: 't1', direction: 'term', order: 'shuffled', exclude: [] }],
    ['#/topics/t1/study?show=definition&exclude=a,b', { name: 'topicStudy', topicId: 't1', direction: 'definition', order: 'shuffled', exclude: ['a', 'b'] }],
    ['#/topics/t1/nope', { name: 'notFound' }],
    ['#/sheets/abc/exam', { name: 'exam', sheetId: 'abc', direction: 'term', order: 'shuffled' }],
    ['#/sheets/abc/exam?show=definition', { name: 'exam', sheetId: 'abc', direction: 'definition', order: 'shuffled' }],
    ['#/topics/t1/exam?exclude=a', { name: 'topicExam', topicId: 't1', direction: 'term', order: 'shuffled', exclude: ['a'] }],
    ['#/sheets/abc/study?order=sequential', { name: 'study', sheetId: 'abc', direction: 'term', order: 'sequential' }],
    ['#/sheets/abc/exam?show=definition&order=sequential', { name: 'exam', sheetId: 'abc', direction: 'definition', order: 'sequential' }],
    ['#/sheets/abc/study?order=bogus', { name: 'study', sheetId: 'abc', direction: 'term', order: 'shuffled' }],
    ['#/topics/t1/exam?exclude=a&order=sequential', { name: 'topicExam', topicId: 't1', direction: 'term', order: 'sequential', exclude: ['a'] }],
  ])('parses %s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it('round-trips through hrefFor', () => {
    const routes: Route[] = [
      { name: 'home' },
      { name: 'edit', sheetId: 'a b/c' },
      { name: 'study', sheetId: 'x', direction: 'definition', order: 'shuffled' },
      { name: 'edit', sheetId: 'new', topicId: 'a b' },
      { name: 'topic', topicId: 'x/y' },
      { name: 'topicStudy', topicId: 't', direction: 'term', order: 'shuffled', exclude: [] },
      { name: 'topicStudy', topicId: 't', direction: 'definition', order: 'shuffled', exclude: ['s1', 's2'] },
      { name: 'exam', sheetId: 'a b', direction: 'definition', order: 'shuffled' },
      { name: 'topicExam', topicId: 't', direction: 'term', order: 'shuffled', exclude: [] },
      { name: 'topicExam', topicId: 't', direction: 'definition', order: 'shuffled', exclude: ['s1'] },
      { name: 'study', sheetId: 'x', direction: 'term', order: 'sequential' },
      { name: 'exam', sheetId: 'x', direction: 'definition', order: 'sequential' },
      { name: 'topicStudy', topicId: 't', direction: 'definition', order: 'sequential', exclude: ['s1', 's2'] },
    ];

    for (const route of routes) expect(parseRoute(hrefFor(route))).toEqual(route);
  });

  it('leaves the default order out of the link', () => {
    expect(hrefFor({ name: 'study', sheetId: 'x', direction: 'term' })).toBe('#/sheets/x/study');
    expect(hrefFor({ name: 'study', sheetId: 'x', direction: 'term', order: 'shuffled' })).toBe('#/sheets/x/study');
    expect(hrefFor({ name: 'study', sheetId: 'x', direction: 'term', order: 'sequential' })).toBe('#/sheets/x/study?order=sequential');
  });
});
