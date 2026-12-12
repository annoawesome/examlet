/**
 * Hash-based routes. Hash routing keeps the app a pure static bundle that
 * works from any host or sub-path with no server rewrite rules.
 */
import type { StudyDirection } from './session';

export type Route =
  | { name: 'home' }
  /** `topicId` only matters for a new sheet: it starts inside that topic. */
  | { name: 'edit'; sheetId: string; topicId?: string }
  | { name: 'study'; sheetId: string; direction: StudyDirection }
  | { name: 'topic'; topicId: string }
  /** `exclude` lists sheet ids left out of the session; by default all are in. */
  | { name: 'topicStudy'; topicId: string; direction: StudyDirection; exclude: string[] }
  | { name: 'exam'; sheetId: string; direction: StudyDirection }
  | { name: 'topicExam'; topicId: string; direction: StudyDirection; exclude: string[] }
  | { name: 'notFound' };

export const NEW_SHEET_ID = 'new';

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);

  if (parts.length === 0) return { name: 'home' };

  const params = new URLSearchParams(query);
  const direction: StudyDirection = params.get('show') === 'definition' ? 'definition' : 'term';
  const [section, id, action] = parts;
  if (!id) return { name: 'notFound' };

  if (section === 'sheets') {
    const sheetId = id;
    if (action === 'edit' && parts.length === 3) {
      const topicId = params.get('topic');
      return topicId ? { name: 'edit', sheetId, topicId } : { name: 'edit', sheetId };
    }
    if (action === 'study' && parts.length === 3) return { name: 'study', sheetId, direction };
    if (action === 'exam' && parts.length === 3) return { name: 'exam', sheetId, direction };
  }

  if (section === 'topics') {
    const topicId = id;
    if (parts.length === 2) return { name: 'topic', topicId };
    if ((action === 'study' || action === 'exam') && parts.length === 3) {
      const exclude = (params.get('exclude') ?? '').split(',').filter(Boolean);
      return { name: action === 'study' ? 'topicStudy' : 'topicExam', topicId, direction, exclude };
    }
  }

  return { name: 'notFound' };
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'home':
    case 'notFound':
      return '#/';
    case 'edit':
      return `#/sheets/${encodeURIComponent(route.sheetId)}/edit${queryString({ topic: route.topicId })}`;
    case 'study':
      return `#/sheets/${encodeURIComponent(route.sheetId)}/study${directionQuery(route.direction)}`;
    case 'exam':
      return `#/sheets/${encodeURIComponent(route.sheetId)}/exam${directionQuery(route.direction)}`;
    case 'topic':
      return `#/topics/${encodeURIComponent(route.topicId)}`;
    case 'topicStudy':
    case 'topicExam': {
      const query = queryString({
        show: route.direction === 'definition' ? 'definition' : undefined,
        exclude: route.exclude.length ? route.exclude.join(',') : undefined,
      });
      return `#/topics/${encodeURIComponent(route.topicId)}/${route.name === 'topicStudy' ? 'study' : 'exam'}${query}`;
    }
  }
}

function directionQuery(direction: StudyDirection): string {
  return direction === 'definition' ? '?show=definition' : '';
}

function queryString(params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : '';
}

export function navigate(route: Route, { replace = false } = {}): void {
  const href = hrefFor(route);

  if (replace) window.location.replace(href);
  else window.location.hash = href;
}
