/**
 * lib/firestore.ts
 * Toutes les opérations de lecture/écriture Firestore pour CogniScroll.
 * Chaque fonction est documentée avec son chemin de document cible.
 */

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  serverTimestamp,
  increment,
  arrayUnion,
  deleteDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  UserProfile,
  SavedLesson,
  QuizResult,
  ReviewCard,
  DailyStats,
  CustomCourse,
  CourseQuestion,
  DailyChallenge,
  SharedLesson,
} from './types';
import { getLevelForXP, computeStreak, getTodayString } from './gamification';

// ─────────────────────────────────────────────
// PROFIL UTILISATEUR — users/{uid}
// ─────────────────────────────────────────────

/** Crée un profil utilisateur à l'inscription */
export async function createUserProfile(
  uid: string,
  email: string,
  displayName: string
): Promise<void> {
  console.log('[FIRESTORE] Création du profil utilisateur:', uid);
  const ref = doc(db, 'users', uid);
  const profile: Omit<UserProfile, 'uid'> = {
    displayName,
    email,
    xp: 0,
    level: 1,
    streak: 0,
    lastActivityDate: '',
    totalLessonsCompleted: 0,
    dailyGoal: 2,
    dailyProgress: 0,
    settings: {
      dyslexicFont: false,
      audioSpeed: 1,
      colorTheme: 'light',
    },
    badges: [],
    createdAt: serverTimestamp(),
    themeProgress: {},
  };
  await setDoc(ref, profile);
}

/** Récupère le profil utilisateur ou null s'il n'existe pas */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  console.log('[FIRESTORE] Lecture profil:', uid);
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid, ...snap.data() } as UserProfile;
}

/** Met à jour des champs partiels du profil */
export async function updateUserProfile(
  uid: string,
  data: Partial<UserProfile>
): Promise<void> {
  console.log('[FIRESTORE] Mise à jour profil:', uid, Object.keys(data));
  await updateDoc(doc(db, 'users', uid), data as any);
}

/**
 * Enregistre l'activité quotidienne :
 * - Mise à jour du streak
 * - Réinitialisation du compteur journalier si nouveau jour
 * - Mise à jour du niveau si l'XP a changé
 */
export async function recordDailyActivity(uid: string, profile: UserProfile): Promise<void> {
  const today = getTodayString();
  const newStreak = computeStreak(profile.lastActivityDate, profile.streak);
  const newLevel = getLevelForXP(profile.xp).level;

  // Réinitialisation du compteur si c'est un nouveau jour
  const isNewDay = profile.lastActivityDate !== today;

  const updates: Partial<UserProfile> = {
    streak: newStreak,
    lastActivityDate: today,
    level: newLevel,
    ...(isNewDay ? { dailyProgress: 0 } : {}),
  };

  console.log(`[FIRESTORE] Activité quotidienne: streak=${newStreak}, newDay=${isNewDay}`);
  await updateDoc(doc(db, 'users', uid), updates as any);
}

/** Ajoute des XP et recalcule le niveau */
export async function addXP(uid: string, amount: number): Promise<void> {
  console.log(`[FIRESTORE] +${amount} XP pour uid:`, uid);
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return;

  const currentXP = snap.data().xp || 0;
  const newXP = currentXP + amount;
  const newLevel = getLevelForXP(newXP).level;

  await updateDoc(doc(db, 'users', uid), {
    xp: newXP,
    level: newLevel,
  });
}

/** Débloque un ou plusieurs badges */
export async function unlockBadges(uid: string, badgeIds: string[]): Promise<void> {
  if (badgeIds.length === 0) return;
  console.log('[FIRESTORE] Déblocage badges:', badgeIds);
  await updateDoc(doc(db, 'users', uid), {
    badges: arrayUnion(...badgeIds),
  });
}

/** Met à jour les paramètres utilisateur */
export async function updateSettings(
  uid: string,
  settings: Partial<UserProfile['settings']>
): Promise<void> {
  console.log('[FIRESTORE] Mise à jour paramètres:', settings);
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const current = snap.data().settings || {};
  await updateDoc(ref, { settings: { ...current, ...settings } });
}

// ─────────────────────────────────────────────
// LEÇONS — users/{uid}/lessons/{lessonId}
// ─────────────────────────────────────────────

/** Démarre une leçon (sauvegarde initiale en statut in_progress sans XP) */
export async function startLesson(
  uid: string,
  lesson: Omit<SavedLesson, 'id' | 'uid'>
): Promise<string> {
  console.log('[FIRESTORE] Démarrage leçon:', lesson.content.title);
  const ref = collection(db, 'users', uid, 'lessons');
  const docRef = await addDoc(ref, {
    ...lesson,
    uid,
    status: 'in_progress',
    startedAt: serverTimestamp(), // on garde la trace du début
    completedAt: null,
  });
  return docRef.id;
}

/** Met à jour le contenu d'une leçon (vidéos trouvées, axe exploré) */
export async function updateLessonContent(
  uid: string,
  lessonId: string,
  content: SavedLesson['content']
): Promise<void> {
  // Passage par JSON : Firestore refuse les valeurs undefined
  await updateDoc(doc(db, 'users', uid, 'lessons', lessonId), {
    content: JSON.parse(JSON.stringify(content)),
  });
}

/** Marque une leçon comme complétée et attribue l'XP/statistiques */
export async function completeLesson(
  uid: string,
  lessonId: string,
  theme: string
): Promise<void> {
  console.log('[FIRESTORE] Complétion leçon:', lessonId);
  const docRef = doc(db, 'users', uid, 'lessons', lessonId);
  await updateDoc(docRef, {
    status: 'completed',
    completedAt: serverTimestamp(),
  });

  // Mise à jour des compteurs du profil
  const themeKey = `themeProgress.${theme}`;
  await updateDoc(doc(db, 'users', uid), {
    totalLessonsCompleted: increment(1),
    dailyProgress: increment(1),
    [themeKey]: increment(1),
  });
}

/** Récupère la dernière leçon en cours (s'il y en a une) */
export async function getInProgressLesson(uid: string): Promise<SavedLesson | null> {
  console.log('[FIRESTORE] Recherche leçon en cours:', uid);
  const q = query(
    collection(db, 'users', uid, 'lessons'),
    where('status', '==', 'in_progress'),
    orderBy('startedAt', 'desc'),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as SavedLesson;
}

/** Sauvegarde une leçon terminée (legacy pour rétrocompatibilité / PDF) */
export async function saveLesson(
  uid: string,
  lesson: Omit<SavedLesson, 'id' | 'uid'>
): Promise<string> {
  console.log('[FIRESTORE] Sauvegarde leçon (legacy):', lesson.content.title);
  const ref = collection(db, 'users', uid, 'lessons');
  const docRef = await addDoc(ref, {
    ...lesson,
    uid,
    status: 'completed',
    completedAt: serverTimestamp(),
  });

  // Mise à jour des compteurs du profil
  const themeKey = `themeProgress.${lesson.theme}`;
  await updateDoc(doc(db, 'users', uid), {
    totalLessonsCompleted: increment(1),
    dailyProgress: increment(1),
    [themeKey]: increment(1),
  });

  return docRef.id;
}

/** Récupère les dernières leçons de l'utilisateur */
export async function getRecentLessons(
  uid: string,
  maxResults = 10
): Promise<SavedLesson[]> {
  console.log('[FIRESTORE] Lecture leçons récentes:', uid);
  const q = query(
    collection(db, 'users', uid, 'lessons'),
    orderBy('completedAt', 'desc'),
    limit(maxResults)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedLesson);
}

/** Récupère les leçons favorites */
export async function getFavoriteLessons(uid: string): Promise<SavedLesson[]> {
  console.log('[FIRESTORE] Lecture favoris:', uid);
  // Pas d'orderBy ici pour éviter de nécessiter un index composite Firestore
  // On trie côté client après récupération
  const q = query(
    collection(db, 'users', uid, 'lessons'),
    where('isFavorite', '==', true)
  );
  const snap = await getDocs(q);
  const lessons = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedLesson);
  // Tri côté client par date décroissante
  return lessons.sort((a, b) => {
    const aDate = a.completedAt?.toDate ? a.completedAt.toDate() : new Date(a.completedAt || 0);
    const bDate = b.completedAt?.toDate ? b.completedAt.toDate() : new Date(b.completedAt || 0);
    return bDate.getTime() - aDate.getTime();
  });
}

/** Toggle le statut favori d'une leçon */
export async function toggleFavorite(
  uid: string,
  lessonId: string,
  isFavorite: boolean
): Promise<void> {
  console.log('[FIRESTORE] Toggle favori:', lessonId, isFavorite);
  await updateDoc(doc(db, 'users', uid, 'lessons', lessonId), { isFavorite });
}

/** Récupère les leçons d'un thème */
export async function getLessonsByTheme(
  uid: string,
  theme: string
): Promise<SavedLesson[]> {
  // Pas d'orderBy pour éviter un index composite Firestore — tri client-side
  const q = query(
    collection(db, 'users', uid, 'lessons'),
    where('theme', '==', theme)
  );
  const snap = await getDocs(q);
  const lessons = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SavedLesson);
  return lessons.sort((a, b) => {
    const aDate = a.completedAt?.toDate ? a.completedAt.toDate() : new Date(a.completedAt || 0);
    const bDate = b.completedAt?.toDate ? b.completedAt.toDate() : new Date(b.completedAt || 0);
    return aDate.getTime() - bDate.getTime(); // ordre croissant pour la roadmap (niveau 1 en premier)
  });
}

// ─────────────────────────────────────────────
// QUIZ — users/{uid}/quizResults/{quizId}
// ─────────────────────────────────────────────

/** Sauvegarde le résultat d'un quiz */
export async function saveQuizResult(
  uid: string,
  result: Omit<QuizResult, 'id' | 'uid'>
): Promise<string> {
  console.log('[FIRESTORE] Sauvegarde quiz:', result.lessonId, 'score:', result.score);
  const ref = collection(db, 'users', uid, 'quizResults');
  const docRef = await addDoc(ref, {
    ...result,
    uid,
    completedAt: serverTimestamp(),
  });
  return docRef.id;
}

/** Récupère les résultats de quiz récents */
export async function getRecentQuizResults(
  uid: string,
  maxResults = 20
): Promise<QuizResult[]> {
  const q = query(
    collection(db, 'users', uid, 'quizResults'),
    orderBy('completedAt', 'desc'),
    limit(maxResults)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as QuizResult);
}

// ─────────────────────────────────────────────
// RÉVISION ESPACÉE — users/{uid}/reviews/{reviewId}
// ─────────────────────────────────────────────

/** Ajoute des cartes de révision (réponses incorrectes) */
export async function addReviewCards(
  uid: string,
  cards: Omit<ReviewCard, 'id'>[]
): Promise<void> {
  console.log('[FIRESTORE] Ajout cartes révision:', cards.length);
  const ref = collection(db, 'users', uid, 'reviews');
  for (const card of cards) {
    await addDoc(ref, card);
  }
}

/** Récupère toutes les cartes de révision dues */
export async function getDueReviewCards(uid: string): Promise<ReviewCard[]> {
  const today = new Date().toISOString().split('T')[0];
  const q = query(
    collection(db, 'users', uid, 'reviews'),
    where('nextReviewAt', '<=', today),
    orderBy('nextReviewAt')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ReviewCard);
}

/** Récupère toutes les cartes de révision pour la pratique libre (triées par urgence) */
export async function getAllReviewCards(uid: string, maxResults = 50): Promise<ReviewCard[]> {
  // BUG 12 FIX — Tri par nextReviewAt pour prioriser les cartes les plus urgentes
  const q = query(
    collection(db, 'users', uid, 'reviews'),
    orderBy('nextReviewAt', 'asc'),
    limit(maxResults)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ReviewCard);
}

/** Met à jour une carte de révision après réponse */
export async function updateReviewCard(
  uid: string,
  cardId: string,
  updates: Partial<ReviewCard>
): Promise<void> {
  console.log('[FIRESTORE] MAJ carte révision:', cardId);
  await updateDoc(doc(db, 'users', uid, 'reviews', cardId), updates as any);
}

/** Supprime une carte de révision maîtrisée (intervalle > 21 jours) */
export async function deleteReviewCard(uid: string, cardId: string): Promise<void> {
  console.log('[FIRESTORE] Suppression carte maîtrisée:', cardId);
  await deleteDoc(doc(db, 'users', uid, 'reviews', cardId));
}

// ─────────────────────────────────────────────
// STATISTIQUES JOURNALIÈRES — users/{uid}/dailyStats/{date}
// ─────────────────────────────────────────────

/** Enregistre ou met à jour les stats du jour */
export async function recordDailyStats(
  uid: string,
  xpEarned: number
): Promise<void> {
  const today = getTodayString();
  const ref = doc(db, 'users', uid, 'dailyStats', today);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    await updateDoc(ref, {
      lessonsCompleted: increment(1),
      xpEarned: increment(xpEarned),
    });
  } else {
    await setDoc(ref, {
      date: today,
      lessonsCompleted: 1,
      xpEarned,
    } as DailyStats);
  }
}

/** Récupère les stats des 7 derniers jours */
export async function getWeeklyStats(uid: string): Promise<DailyStats[]> {
  const today = new Date();
  const stats: DailyStats[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const snap = await getDoc(doc(db, 'users', uid, 'dailyStats', dateStr));
    if (snap.exists()) {
      stats.push(snap.data() as DailyStats);
    } else {
      stats.push({ date: dateStr, lessonsCompleted: 0, xpEarned: 0 });
    }
  }

  return stats;
}

// ─────────────────────────────────────────────
// COURS PERSONNALISÉS (Wooflash) — users/{uid}/customCourses/{courseId}
// ─────────────────────────────────────────────

/** Purge et assainit une question sous forme de Plain Object JavaScript strict pour Firestore */
function sanitizeQuestion(q: any, i: number = 0): Record<string, any> {
  const cleanQ: Record<string, any> = {
    id: String(q.id || `q_${Date.now()}_${i}_${Math.floor(Math.random() * 1000)}`),
    question: String(q.question || ''),
    answer: String(q.answer || ''),
    options: Array.isArray(q.options)
      ? q.options.map((opt: any) => String(opt || ''))
      : ['Option A', 'Option B', 'Option C', 'Option D'],
    correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
    explanation: String(q.explanation || ''),
  };

  if (q.imageUrl && typeof q.imageUrl === 'string' && q.imageUrl.trim() !== '') {
    cleanQ.imageUrl = String(q.imageUrl);
  }

  return cleanQ;
}

/** Sauvegarde un nouveau cours personnalisé */
export async function saveCustomCourse(
  uid: string,
  course: Omit<CustomCourse, 'id' | 'uid'>
): Promise<string> {
  console.log('[FIRESTORE] Sauvegarde cours personnalisé:', course.title);
  const ref = collection(db, 'users', uid, 'customCourses');
  
  const cleanQuestions = Array.isArray(course.questions)
    ? course.questions.map((q, i) => sanitizeQuestion(q, i))
    : [];

  const docRef = await addDoc(ref, {
    title: String(course.title || 'Mon Cours'),
    description: String(course.description || ''),
    questions: cleanQuestions,
    uid: String(uid),
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

/** Récupère tous les cours personnalisés d'un utilisateur */
export async function getCustomCourses(uid: string): Promise<CustomCourse[]> {
  console.log('[FIRESTORE] Lecture cours personnalisés pour:', uid);
  const q = query(collection(db, 'users', uid, 'customCourses'));
  const snap = await getDocs(q);
  const courses = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CustomCourse);
  return courses.sort((a, b) => {
    const aDate = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
    const bDate = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
    return bDate.getTime() - aDate.getTime();
  });
}

/** Récupère un cours personnalisé par son ID */
export async function getCustomCourseById(
  uid: string,
  courseId: string
): Promise<CustomCourse | null> {
  console.log('[FIRESTORE] Lecture cours:', courseId);
  const snap = await getDoc(doc(db, 'users', uid, 'customCourses', courseId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as CustomCourse;
}

/** Met à jour un cours personnalisé (titre, description, ou questions) */
export async function updateCustomCourse(
  uid: string,
  courseId: string,
  updates: Partial<CustomCourse>
): Promise<void> {
  console.log('[FIRESTORE] Mise à jour cours:', courseId, Object.keys(updates));
  const cleanUpdates: Record<string, any> = {};
  if (updates.title !== undefined) cleanUpdates.title = String(updates.title);
  if (updates.description !== undefined) cleanUpdates.description = String(updates.description);
  if (Array.isArray(updates.questions)) {
    cleanUpdates.questions = updates.questions.map((q, i) => sanitizeQuestion(q, i));
  }
  await updateDoc(doc(db, 'users', uid, 'customCourses', courseId), cleanUpdates);
}

/** Supprime un cours personnalisé */
export async function deleteCustomCourse(
  uid: string,
  courseId: string
): Promise<void> {
  console.log('[FIRESTORE] Suppression cours:', courseId);
  await deleteDoc(doc(db, 'users', uid, 'customCourses', courseId));
}

// ─────────────────────────────────────────────
// DÉFI DU JOUR — users/{uid}/dailyChallenge/{date}
// ─────────────────────────────────────────────

/** Récupère le défi du jour pour l'utilisateur (ou null si pas encore créé) */
export async function getTodayChallenge(uid: string): Promise<DailyChallenge | null> {
  const today = getTodayString();
  const ref = doc(db, 'users', uid, 'dailyChallenge', today);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  console.log('[FIRESTORE] Défi du jour chargé:', snap.data().status);
  return snap.data() as DailyChallenge;
}

/** Crée ou met à jour le défi du jour */
export async function saveTodayChallenge(
  uid: string,
  data: Partial<DailyChallenge>
): Promise<void> {
  const today = getTodayString();
  const ref = doc(db, 'users', uid, 'dailyChallenge', today);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    console.log('[FIRESTORE] MAJ défi du jour:', data);
    await updateDoc(ref, data as any);
  } else {
    console.log('[FIRESTORE] Création défi du jour:', today);
    await setDoc(ref, { date: today, ...data });
  }
}

// ─────────────────────────────────────────────
// LEÇONS PARTAGÉES — sharedLessons/{shareId} (collection racine publique)
// ─────────────────────────────────────────────

import type { LessonContent } from './types';

/**
 * Copie le contenu d'une leçon dans la collection publique sharedLessons.
 * @returns L'ID du document partagé
 */
export async function shareLesson(
  lesson: LessonContent,
  ownerUid: string,
  theme: string
): Promise<string> {
  console.log('[FIRESTORE] Partage de la leçon:', lesson.title);
  const ref = collection(db, 'sharedLessons');
  const docRef = await addDoc(ref, {
    ownerUid,
    lessonContent: lesson,
    theme,
    topic: lesson.topic,
    title: lesson.title,
    createdAt: serverTimestamp(),
    viewCount: 0,
  });
  console.log('[FIRESTORE] Leçon partagée avec l\'ID:', docRef.id);
  return docRef.id;
}

/** Récupère une leçon partagée (accessible sans authentification) */
export async function getSharedLesson(shareId: string): Promise<SharedLesson | null> {
  const snap = await getDoc(doc(db, 'sharedLessons', shareId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as SharedLesson;
}

/** Incrémente le compteur de vues d'une leçon partagée */
export async function incrementShareViewCount(shareId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'sharedLessons', shareId), { viewCount: increment(1) });
  } catch {
    // Silencieux : la vue n'est pas critique
    console.warn('[FIRESTORE] Impossible d\'incrémenter les vues:', shareId);
  }
}

