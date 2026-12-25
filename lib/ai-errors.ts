/**
 * lib/ai-errors.ts
 * Traduit les erreurs de l'API Gemini en réponses compréhensibles.
 * La cause technique (crédits, clé...) va dans les logs serveur, jamais à l'utilisateur.
 */

export function describeAiError(err: unknown, fallback: string): { status: number; error: string } {
  const status = (err as { status?: number } | null)?.status;
  const message = err instanceof Error ? err.message : String(err);

  if (status === 402 || /prepayment credits|credits are depleted/i.test(message)) {
    console.error('[GEMINI] CRÉDITS ÉPUISÉS — recharger sur https://aistudio.google.com/billing');
    return { status: 503, error: "Le service d'IA est momentanément indisponible. Reviens un peu plus tard." };
  }
  if (status === 401 || status === 403 || /API key not valid|API_KEY_INVALID/i.test(message)) {
    console.error('[GEMINI] CLÉ API REFUSÉE — vérifier GEMINI_API_KEY');
    return { status: 503, error: "Le service d'IA est momentanément indisponible. Reviens un peu plus tard." };
  }
  if (status === 429) {
    return { status: 429, error: "Trop de demandes en ce moment. Réessaie dans une minute." };
  }
  if (status === 500 || status === 503) {
    return { status: 503, error: "L'IA est surchargée. Réessaie dans quelques instants." };
  }
  return { status: 500, error: fallback };
}

/** Erreur renvoyée par nos routes API : son message est destiné à l'utilisateur. */
class ApiError extends Error {}

/** Côté client : construit l'erreur à partir de la réponse d'une route API. */
export async function apiError(res: Response, fallback: string): Promise<Error> {
  const data = await res.json().catch(() => null);
  return new ApiError(typeof data?.error === 'string' ? data.error : fallback);
}

/** Message affichable : celui de l'API, sinon le texte par défaut (ex. coupure réseau). */
export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}
