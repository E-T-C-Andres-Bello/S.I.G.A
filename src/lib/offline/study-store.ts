"use client";

import type {
  StudyArtifactItem,
  StudyFlashcardDeckItem,
  StudyFlashcardItem,
  StudyNoteItem,
  StudyNotebookChatMessage,
  StudyNotebookItem,
  StudySessionItem,
  StudyTaskItem,
} from "@/lib/validators/study-zone";

const DB_NAME = "siga_study_zone_v1";
const DB_VERSION = 1;
const STORE_NAME = "study_snapshots";

export interface StudyZoneOfflineSnapshot {
  userId: string;
  savedAt: string;
  weeklyGoalMinutes: number;
  notebooks?: StudyNotebookItem[];
  tasks: StudyTaskItem[];
  decks: StudyFlashcardDeckItem[];
  flashcards: StudyFlashcardItem[];
  sessions: StudySessionItem[];
  notes: StudyNoteItem[];
  artifacts?: StudyArtifactItem[];
  chatByNotebook?: Record<string, StudyNotebookChatMessage[]>;
}

function openStudyStoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("Almacenamiento sin conexión no disponible."));
      return;
    }

    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "userId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("No se pudo abrir el almacén local de estudio."));
  });
}

export async function saveStudyZoneSnapshot(
  snapshot: StudyZoneOfflineSnapshot
): Promise<void> {
  if (!snapshot.userId || typeof window === "undefined") return;
  try {
    const db = await openStudyStoreDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({
        ...snapshot,
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("No se pudo guardar la copia local."));
      };
    });
  } catch {
    // Fallar en silencio si IndexedDB está restringido en navegación privada
  }
}

export async function loadStudyZoneSnapshot(
  userId: string
): Promise<StudyZoneOfflineSnapshot | null> {
  if (!userId || typeof window === "undefined") return null;
  try {
    const db = await openStudyStoreDb();
    return await new Promise<StudyZoneOfflineSnapshot | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(userId);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as StudyZoneOfflineSnapshot | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}
