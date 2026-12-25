/**
 * lib/auth-errors.ts
 * Messages en français pour les erreurs Firebase Auth.
 * Renvoie null quand il n'y a rien à afficher (popup fermée par l'utilisateur).
 */

export function getAuthErrorMessage(err: unknown, fallback: string): string | null {
  switch ((err as { code?: string } | null)?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'Ton navigateur a bloqué la fenêtre Google. Autorise les pop-ups puis réessaie.';
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      return "La connexion Google n'est pas disponible sur ce site pour le moment.";
    case 'auth/account-exists-with-different-credential':
      return 'Un compte existe déjà avec cet email. Connecte-toi avec ton mot de passe.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email ou mot de passe incorrect.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cet email.';
    case 'auth/invalid-email':
      return 'Adresse email invalide.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Réessaie dans quelques minutes.';
    case 'auth/network-request-failed':
      return 'Problème de connexion internet. Réessaie.';
    default:
      return fallback;
  }
}
