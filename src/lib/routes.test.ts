import { describe, expect, it } from 'vitest';

import { hrefFor, parseRoute, type Route } from './routes';

describe('parseRoute', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/sheets/abc/edit', { name: 'edit', sheetId: 'abc' }],
    ['#/sheets/abc/study', { name: 'study', sheetId: 'abc', direction: 'term' }],
    ['#/sheets/abc/study?show=definition', { name: 'study', sheetId: 'abc', direction: 'definition' }],
    ['#/nope', { name: 'notFound' }],
    ['#/sheets/abc/edit/extra', { name: 'notFound' }],
    ['#/sheets/new/edit?topic=t1', { name: 'edit', sheetId: 'new', topicId: 't1' }],
    ['#/topics/t1', { name: 'topic', topicId: 't1' }],
    ['#/topics/t1/study', { name: 'topicStudy', topicId: 't1', direction: 'term', exclude: [] }],
    ['#/topics/t1/study?show=definition&exclude=a,b', { name: 'topicStudy', topicId: 't1', direction: 'definition', exclude: ['a', 'b'] }],
    ['#/topics/t1/nope', { name: 'notFound' }],
    ['#/sheets/abc/exam', { name: 'exam', sheetId: 'abc', direction: 'term' }],
    ['#/sheets/abc/exam?show=definition', { name: 'exam', sheetId: 'abc', direction: 'definition' }],
    ['#/topics/t1/exam?exclude=a', { name: 'topicExam', topicId: 't1', direction: 'term', exclude: ['a'] }],
  ])('parses %s', (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it('round-trips through hrefFor', () => {
    const routes: Route[] = [
      { name: 'home' },
      { name: 'edit', sheetId: 'a b/c' },
      { name: 'study', sheetId: 'x', direction: 'definition' },
      { name: 'edit', sheetId: 'new', topicId: 'a b' },
      { name: 'topic', topicId: 'x/y' },
      { name: 'topicStudy', topicId: 't', direction: 'term', exclude: [] },
      { name: 'topicStudy', topicId: 't', direction: 'definition', exclude: ['s1', 's2'] },
      { name: 'exam', sheetId: 'a b', direction: 'definition' },
      { name: 'topicExam', topicId: 't', direction: 'term', exclude: [] },
      { name: 'topicExam', topicId: 't', direction: 'definition', exclude: ['s1'] },
    ];

    for (const route of routes) expect(parseRoute(hrefFor(route))).toEqual(route);
  });
});
