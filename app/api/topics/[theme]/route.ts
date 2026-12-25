/**
 * app/api/topics/[theme]/route.ts
 * Sujets du jour d'un thème. La réponse est mise en cache par le CDN pour la journée :
 * tous les utilisateurs partagent un seul appel à l'IA par thème et par jour.
 */

import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getThemeById } from '@/lib/themes';
import { hashString } from '@/lib/daily-topics';

const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!).getGenerativeModel({
  model: 'gemini-3.1-flash-lite',
  generationConfig: { responseMimeType: 'application/json', temperature: 1 },
});

// L'IA n'a pas de mémoire d'un jour à l'autre : ces angles tournants évitent qu'elle repropose les mêmes sujets.
const ANGLES = [
  "l'Afrique subsaharienne", "l'Asie de l'Est", "l'Asie du Sud", "l'Amérique latine", 'le monde arabe et persan',
  "l'Europe de l'Est", "l'Océanie et les peuples autochtones", "l'Antiquité", 'le Moyen Âge', 'le XVIIe et le XVIIIe siècle',
  'le XIXe siècle', "l'entre-deux-guerres", 'les années 1960 à 1980', 'les vingt dernières années',
  'un échec ou un scandale', 'une femme méconnue', 'un objet ou une technique', 'une querelle entre deux personnes ou deux écoles',
  'une idée reçue à démonter', 'une rencontre avec une autre discipline', 'un lieu précis', 'une œuvre ou une expérience unique',
];

export async function GET(request: NextRequest, { params }: { params: Promise<{ theme: string }> }) {
  const theme = getThemeById((await params).theme);
  const date = request.nextUrl.searchParams.get('date') || '';
  // La date fait partie de la clé de cache : on n'accepte que celle du jour
  if (!theme || date !== new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: 'Thème ou date invalide' }, { status: 400 });
  }

  try {
    const start = hashString(date + theme.id);
    const angles = Array.from({ length: 6 }, (_, i) => ANGLES[(start + i * 5) % ANGLES.length]);

    const result = await model.generateContent(`
Propose 12 sujets de leçon en français sur le thème « ${theme.name} » (${theme.description}).
- 4 sujets incontournables, mais pris sous un angle précis plutôt que général.
- 8 sujets moins connus. Au moins 6 d'entre eux s'inspirent chacun d'un de ces angles : ${angles.join(' ; ')}.
- Chaque sujet est réel, documenté, assez riche pour une leçon entière, et tient en 3 à 10 mots.
- Aucune pseudo-science ni légende présentée comme un fait établi.
- Formulation simple et concrète. Pas de point d'exclamation ni de titre accrocheur du type « Le secret de... ».
- Évite ces sujets déjà proposés : ${theme.suggestedTopics.join(' ; ')}.
Mélange l'ordre. Réponds uniquement par ce JSON : {"topics":["..."]}`);

    const topics = (JSON.parse(result.response.text()).topics as unknown[])
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(0, 12);
    if (topics.length < 6) throw new Error('Trop peu de sujets');

    return NextResponse.json({ topics }, { headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
  } catch (err: any) {
    console.error('[TOPICS] Erreur:', err?.message);
    return NextResponse.json({ error: 'Sujets du jour indisponibles' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
