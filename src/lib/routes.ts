/**
 * Hash-based routes. Hash routing keeps the app a pure static bundle that
 * works from any host or sub-path with no server rewrite rules.
 */
import type { StudyDirection, StudyOrder } from './session';

export type Route =
  | { name: 'home' }
  /** `topicId` only matters for a new sheet: it starts inside that topic. */
  | { name: 'edit'; sheetId: string; topicId?: string }
  /** `order` defaults to `shuffled`; parsed routes always set it. */
  | { name: 'study'; sheetId: string; direction: StudyDirection; order?: StudyOrder }
  | { name: 'topic'; topicId: string }
  /** `exclude` lists sheet ids left out of the session; by default all are in. */
  | { name: 'topicStudy'; topicId: string; direction: StudyDirection; exclude: string[]; order?: StudyOrder }
  | { name: 'exam'; sheetId: string; direction: StudyDirection; order?: StudyOrder }
  | { name: 'topicExam'; topicId: string; direction: StudyDirection; exclude: string[]; order?: StudyOrder }
  | { name: 'notFound' };

export const NEW_SHEET_ID = 'new';

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);

  if (parts.length === 0) return { name: 'home' };

  const params = new URLSearchParams(query);
  const direction: StudyDirection = params.get('show') === 'definition' ? 'definition' : 'term';
  const order: StudyOrder = params.get('order') === 'sequential' ? 'sequential' : 'shuffled';
  const [section, id, action] = parts;
  if (!id) return { name: 'notFound' };

  if (section === 'sheets') {
    const sheetId = id;
    if (action === 'edit' && parts.length === 3) {
      const topicId = params.get('topic');
      return topicId ? { name: 'edit', sheetId, topicId } : { name: 'edit', sheetId };
    }
    if (action === 'study' && parts.length === 3) return { name: 'study', sheetId, direction, order };
    if (action === 'exam' && parts.length === 3) return { name: 'exam', sheetId, direction, order };
  }

  if (section === 'topics') {
    const topicId = id;
    if (parts.length === 2) return { name: 'topic', topicId };
    if ((action === 'study' || action === 'exam') && parts.length === 3) {
      const exclude = (params.get('exclude') ?? '').split(',').filter(Boolean);
      return { name: action === 'study' ? 'topicStudy' : 'topicExam', topicId, direction, exclude, order };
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
    case 'exam':
      return `#/sheets/${encodeURIComponent(route.sheetId)}/${route.name}${sessionQuery(route)}`;
    case 'topic':
      return `#/topics/${encodeURIComponent(route.topicId)}`;
    case 'topicStudy':
    case 'topicExam': {
      const query = sessionQuery(route, route.exclude.length ? route.exclude.join(',') : undefined);
      return `#/topics/${encodeURIComponent(route.topicId)}/${route.name === 'topicStudy' ? 'study' : 'exam'}${query}`;
    }
  }
}

/** The query of a study or exam route. Defaults (term first, shuffled) are left out. */
function sessionQuery(route: { direction: StudyDirection; order?: StudyOrder }, exclude?: string): string {
  return queryString({
    show: route.direction === 'definition' ? 'definition' : undefined,
    exclude,
    order: route.order === 'sequential' ? 'sequential' : undefined,
  });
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
