/** A named group of cards, e.g. "Modern Algebra Exam 2". */
export interface Studysheet {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  /**
   * The topic this sheet belongs to. Absent for sheets listed on their own
   * (and for every sheet saved before topics existed).
   */
  topicId?: string;
}

/** A collection of studysheets about one subject, e.g. "Modern Algebra". */
export interface Topic {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

/** What the home page needs to list a topic. */
export interface TopicSummary extends Topic {
  sheetCount: number;
  cardCount: number;
}

/** One flashcard. `position` keeps the author's ordering inside a sheet. */
export interface Card {
  id: string;
  sheetId: string;
  term: string;
  definition: string;
  position: number;
}

/** What the home page needs to list a sheet without loading every card. */
export interface StudysheetSummary extends Studysheet {
  cardCount: number;
}

/** A sheet together with its cards, ordered by `position`. */
export interface StudysheetWithCards {
  sheet: Studysheet;
  cards: Card[];
}

/** The unsaved shape of a card while it is being edited. */
export interface CardDraft {
  id: string;
  term: string;
  definition: string;
}
