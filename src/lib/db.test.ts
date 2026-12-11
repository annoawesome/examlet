import { describe, expect, it, vi } from 'vitest';

import { uniqueDbName } from '../test/fixtures';
import { DB_VERSION, TOPICS_STORE, openDatabase, requestToPromise } from './db';
import { createIndexedDbRepository } from './repository';

describe('openDatabase', () => {
  it('steps aside when a newer version of the app upgrades the schema', async () => {
    const name = uniqueDbName();
    const onVersionChange = vi.fn();
    await openDatabase(name, onVersionChange);

    // Without the old connection closing, this open would stay blocked.
    const newer = await requestToPromise(indexedDB.open(name, DB_VERSION + 1));

    expect(newer.version).toBe(DB_VERSION + 1);
    expect(onVersionChange).toHaveBeenCalledOnce();
    newer.close();
  });

  it('upgrades a version 1 database without losing its sheets', async () => {
    const name = uniqueDbName();
    const v1 = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('studysheets', { keyPath: 'id' });
        request.result.createObjectStore('cards', { keyPath: 'id' }).createIndex('bySheetId', 'sheetId');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = v1.transaction(['studysheets', 'cards'], 'readwrite');
    tx.objectStore('studysheets').put({ id: 's1', title: 'Old', description: '', createdAt: 0, updatedAt: 0 });
    tx.objectStore('cards').put({ id: 'c1', sheetId: 's1', term: 't', definition: 'd', position: 0 });
    await new Promise((resolve) => (tx.oncomplete = resolve));
    v1.close();

    const upgraded = await openDatabase(name, () => {});
    expect(upgraded.objectStoreNames.contains(TOPICS_STORE)).toBe(true);
    upgraded.close();

    const repo = createIndexedDbRepository(name);
    expect(await repo.listSummaries()).toMatchObject([{ id: 's1', title: 'Old', cardCount: 1 }]);
    expect(await repo.listTopics()).toEqual([]);
  });
});
