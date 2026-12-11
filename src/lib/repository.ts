import {
  CARDS_BY_SHEET_INDEX,
  CARDS_STORE,
  SHEETS_STORE,
  TOPICS_STORE,
  openDatabase,
  requestToPromise,
  transactionDone,
} from './db';
import type { Card, Studysheet, StudysheetSummary, StudysheetWithCards, Topic } from './types';

/** All persistence for studysheets, their cards, and topics. */
export interface StudysheetRepository {
  /** Every sheet, whether or not it belongs to a topic. */
  listSummaries(): Promise<StudysheetSummary[]>;
  get(id: string): Promise<StudysheetWithCards | undefined>;
  /** Writes the sheet and replaces its cards in one atomic transaction. */
  save(sheet: Studysheet, cards: Card[]): Promise<void>;
  delete(id: string): Promise<void>;

  listTopics(): Promise<Topic[]>;
  getTopic(id: string): Promise<Topic | undefined>;
  saveTopic(topic: Topic): Promise<void>;
  /**
   * Deletes a topic. Its sheets are deleted too when `deleteSheets` is set;
   * otherwise they move back to the main list.
   */
  deleteTopic(id: string, options: { deleteSheets: boolean }): Promise<void>;
  /** Moves a sheet into a topic, or out of any topic with `null`. */
  setSheetTopic(sheetId: string, topicId: string | null): Promise<void>;
  /** Writes a topic and all of its sheets in one atomic transaction (imports). */
  saveTopicWithSheets(topic: Topic, sheets: StudysheetWithCards[]): Promise<void>;
}

export function createIndexedDbRepository(dbName?: string): StudysheetRepository {
  let connection: Promise<IDBDatabase> | undefined;
  const db = () => (connection ??= openDatabase(dbName));

  return {
    async listSummaries() {
      const tx = (await db()).transaction([SHEETS_STORE, CARDS_STORE], 'readonly');
      const sheets = await requestToPromise<Studysheet[]>(tx.objectStore(SHEETS_STORE).getAll());
      const bySheet = tx.objectStore(CARDS_STORE).index(CARDS_BY_SHEET_INDEX);

      const summaries = await Promise.all(
        sheets.map(async (sheet) => ({
          ...sheet,
          cardCount: await requestToPromise(bySheet.count(sheet.id)),
        })),
      );

      return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async get(id) {
      const tx = (await db()).transaction([SHEETS_STORE, CARDS_STORE], 'readonly');

      const [sheet, cards] = await Promise.all([
        requestToPromise<Studysheet | undefined>(tx.objectStore(SHEETS_STORE).get(id)),
        requestToPromise<Card[]>(tx.objectStore(CARDS_STORE).index(CARDS_BY_SHEET_INDEX).getAll(id)),
      ]);

      if (!sheet) return undefined;
      return { sheet, cards: cards.sort((a, b) => a.position - b.position) };
    },

    async save(sheet, cards) {
      const tx = (await db()).transaction([SHEETS_STORE, CARDS_STORE], 'readwrite');
      const done = transactionDone(tx);
      const cardStore = tx.objectStore(CARDS_STORE);

      tx.objectStore(SHEETS_STORE).put(sheet);
      await deleteCardsOf(cardStore, sheet.id);
      for (const card of cards) cardStore.put({ ...card, sheetId: sheet.id });

      await done;
    },

    async delete(id) {
      const tx = (await db()).transaction([SHEETS_STORE, CARDS_STORE], 'readwrite');
      const done = transactionDone(tx);

      tx.objectStore(SHEETS_STORE).delete(id);
      await deleteCardsOf(tx.objectStore(CARDS_STORE), id);

      await done;
    },

    async listTopics() {
      const tx = (await db()).transaction(TOPICS_STORE, 'readonly');
      const topics = await requestToPromise<Topic[]>(tx.objectStore(TOPICS_STORE).getAll());
      return topics.sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async getTopic(id) {
      const tx = (await db()).transaction(TOPICS_STORE, 'readonly');
      return requestToPromise<Topic | undefined>(tx.objectStore(TOPICS_STORE).get(id));
    },

    async saveTopic(topic) {
      const tx = (await db()).transaction(TOPICS_STORE, 'readwrite');
      const done = transactionDone(tx);
      tx.objectStore(TOPICS_STORE).put(topic);
      await done;
    },

    async deleteTopic(id, { deleteSheets }) {
      const tx = (await db()).transaction([TOPICS_STORE, SHEETS_STORE, CARDS_STORE], 'readwrite');
      const done = transactionDone(tx);
      const sheetStore = tx.objectStore(SHEETS_STORE);

      tx.objectStore(TOPICS_STORE).delete(id);

      const sheets = await requestToPromise<Studysheet[]>(sheetStore.getAll());
      for (const sheet of sheets) {
        if (sheet.topicId !== id) continue;

        if (deleteSheets) {
          sheetStore.delete(sheet.id);
          await deleteCardsOf(tx.objectStore(CARDS_STORE), sheet.id);
        } else {
          sheetStore.put(withTopic(sheet, null));
        }
      }

      await done;
    },

    async setSheetTopic(sheetId, topicId) {
      const tx = (await db()).transaction(SHEETS_STORE, 'readwrite');
      const done = transactionDone(tx);
      const sheetStore = tx.objectStore(SHEETS_STORE);

      const sheet = await requestToPromise<Studysheet | undefined>(sheetStore.get(sheetId));
      if (sheet) sheetStore.put(withTopic(sheet, topicId));

      await done;
    },

    async saveTopicWithSheets(topic, sheets) {
      const tx = (await db()).transaction([TOPICS_STORE, SHEETS_STORE, CARDS_STORE], 'readwrite');
      const done = transactionDone(tx);
      const sheetStore = tx.objectStore(SHEETS_STORE);
      const cardStore = tx.objectStore(CARDS_STORE);

      tx.objectStore(TOPICS_STORE).put(topic);
      for (const { sheet, cards } of sheets) {
        sheetStore.put(withTopic(sheet, topic.id));
        await deleteCardsOf(cardStore, sheet.id);
        for (const card of cards) cardStore.put({ ...card, sheetId: sheet.id });
      }

      await done;
    },
  };
}

/** A copy of `sheet` in `topicId`, or with no topic at all for `null`. */
export function withTopic(sheet: Studysheet, topicId: string | null): Studysheet {
  const { topicId: _previous, ...rest } = sheet;
  return topicId ? { ...rest, topicId } : rest;
}

async function deleteCardsOf(cardStore: IDBObjectStore, sheetId: string): Promise<void> {
  const keys = await requestToPromise(cardStore.index(CARDS_BY_SHEET_INDEX).getAllKeys(sheetId));
  for (const key of keys) cardStore.delete(key);
}
