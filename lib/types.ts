/**
 * lib/types.ts
 * Définitions TypeScript partagées dans toute l'application CogniScroll.
 */

// ─────────────────────────────────────────────
// Profil utilisateur (stocké dans Firestore)
// ─────────────────────────────────────────────

export interface UserSettings {
  dyslexicFont: boolean;       // active la police OpenDyslexic
  audioSpeed: number;           // 0.75 | 1 | 1.25 | 1.5 | 2
  colorTheme: 'dark' | 'light';
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  xp: number;
  level: number;
  streak: number;
  lastActivityDate: string;      // 'YYYY-MM-DD' — pour le calcul de streak
  totalLessonsCompleted: number;
  dailyGoal: number;             // 1, 2, 3 ou 5
  dailyProgress: number;         // remis à 0 chaque jour
  settings: UserSettings;
  badges: string[];              // tableau d'IDs de badges débloqués
  createdAt: any;                // Firestore Timestamp
  themeProgress: Record<string, number>; // { 'histoire': 5, 'science': 2, ... }
}

// ─────────────────────────────────────────────
// Leçons (générées par Gemini)
// ─────────────────────────────────────────────

/** Bloc de contenu : c'est leur combinaison, choisie selon le sujet, qui structure une leçon. */
export type LessonBlock =
  | { type: 'texte'; text: string }
  | { type: 'definition'; term: string; text: string }
  | { type: 'exemple'; title: string; text: string }
  | { type: 'citation'; text: string; author: string }
  | { type: 'chronologie' | 'etapes' | 'chiffres' | 'debat'; items: Array<{ label: string; text: string }> }
  | { type: 'comparaison'; columns: string[]; rows: Array<{ label: string; cells: string[] }> };

export interface LessonSection {
  title: string;
  content: string;          // version texte (quiz, chat, audio, anciennes leçons)
  keyPoints: string[];
  blocks?: LessonBlock[];   // absent sur les leçons créées avant les blocs
}

/** Piste « aller plus loin » : sections est rempli une fois l'axe exploré. */
export interface LessonAxis {
  title: string;
  question: string;
  discipline: string;
  sections?: LessonSection[];
}

export interface LessonVideo {
  id: string;
  title: string;
  channel: string;
  seconds: number;
  vertical: boolean;
}

export interface LessonContent {
  title: string;
  theme: string;
  topic: string;
  estimatedMinutes: number;
  difficulty: 'débutant' | 'intermédiaire' | 'avancé';
  sections: LessonSection[];
  didYouKnow: string;
  summary: string;
  // Champs optionnels enrichis par la génération Gemini + Pexels
  images?: Array<{ url: string; thumb: string; alt: string; credit: string; creditUrl: string }>;
  sources?: Array<{ title: string; url: string }>;
  youtubeQuery?: string;
  approach?: string;        // façon d'aborder le sujet, choisie par l'IA
  axes?: LessonAxis[];
  videos?: LessonVideo[];   // undefined = pas encore cherché, [] = rien de pertinent
}

/** Leçon sauvegardée dans Firestore sous users/{uid}/lessons/{id} */
export interface SavedLesson {
  id: string;
  uid: string;
  theme: string;
  topic: string;
  content: LessonContent;
  completedAt: any;   // Firestore Timestamp
  isFavorite: boolean;
  status?: 'in_progress' | 'completed';
}

/** Défi du jour : une leçon + quiz par date, XP doublé */
export interface DailyChallenge {
  date: string;                                         // 'YYYY-MM-DD'
  themeId: string;
  topic: string;
  lessonId?: string;                                    // ID dans users/{uid}/lessons
  status: 'not_started' | 'in_progress' | 'completed';
  xpEarned?: number;
  quizScore?: number;
  completedAt?: any;                                    // Firestore Timestamp
}

/** Leçon partagée publiquement sous sharedLessons/{shareId} */
export interface SharedLesson {
  id: string;
  ownerUid: string;
  lessonContent: LessonContent;
  theme: string;
  topic: string;
  title: string;
  createdAt: any;                                       // Firestore Timestamp
  viewCount: number;
}

// ─────────────────────────────────────────────
// Quiz
// ─────────────────────────────────────────────

export interface QuizQuestion {
  question: string;
  options: string[];    // 4 options
  correctIndex: number; // index de la bonne réponse (0-3)
  explanation: string;  // explication affichée en cas d'erreur
  imageUrl?: string;     // URL ou Data URI du schéma/image de la question
}

export interface QuizSession {
  lessonId: string;
  lessonTitle: string;
  theme: string;
  questions: QuizQuestion[];
}

export interface QuizResult {
  id: string;
  uid: string;
  lessonId: string;
  lessonTitle: string;
  theme: string;
  score: number;         // nombre de bonnes réponses
  totalQuestions: number;
  stars: number;         // 1 (≥50%) | 2 (≥75%) | 3 (100%)
  completedAt: any;      // Firestore Timestamp
}

// ─────────────────────────────────────────────
// Révision espacée (SM-2)
// ─────────────────────────────────────────────

/** Carte de révision différée sauvegardée dans Firestore */
export interface ReviewCard {
  id: string;
  uid: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  theme: string;
  lessonId: string;
  nextReviewAt: string;  // ISO date string
  interval: number;      // jours avant la prochaine révision
  easeFactor: number;    // facteur d'aisance SM-2 (défaut: 2.5)
  repetitions: number;   // nombre de fois révisée avec succès
}

// ─────────────────────────────────────────────
// Thématiques
// ─────────────────────────────────────────────

export interface Theme {
  id: string;
  name: string;
  colorVar: string;     // variable CSS ex: '--theme-films'
  gradient: string;     // couleur de couverture (valeur CSS de background)
  description: string;
  suggestedTopics: string[];
}

// ─────────────────────────────────────────────
// Gamification
// ─────────────────────────────────────────────

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  rarity: 'commun' | 'rare' | 'épique' | 'légendaire';
}

export interface LevelDefinition {
  level: number;
  name: string;
  xpRequired: number;  // XP total pour atteindre ce niveau
}

// ─────────────────────────────────────────────
// Stats
// ─────────────────────────────────────────────

export interface DailyStats {
  date: string;          // 'YYYY-MM-DD'
  lessonsCompleted: number;
  xpEarned: number;
}

// ─────────────────────────────────────────────
// Cours Personnalisés (Wooflash) — users/{uid}/customCourses/{courseId}
// ─────────────────────────────────────────────

export interface CourseQuestion {
  id: string;
  question: string;
  answer: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  imageUrl?: string;
}

export interface CustomCourse {
  id: string;
  uid: string;
  title: string;
  description?: string;
  createdAt: any;
  questions: CourseQuestion[];
}
