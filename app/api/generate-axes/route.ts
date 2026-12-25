/**
 * app/api/generate-axes/route.ts
 * Propose 3 axes inédits pour une leçon créée avant que les axes n'existent.
 */

import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { describeAiError } from '@/lib/ai-errors';
import { normalizeAxes } from '@/lib/lesson-format';

const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!).getGenerativeModel({
  model: 'gemini-3.1-flash-lite',
  generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
});

export async function POST(request: NextRequest) {
  try {
    const { topic, covered } = await request.json();
    if (!topic || !covered) {
      return NextResponse.json({ error: 'Paramètres manquants : topic et covered requis' }, { status: 400 });
    }

    const result = await model.generateContent(`
Un élève a lu cette leçon sur « ${topic} » :
${String(covered).slice(0, 10000)}

Propose exactement 3 axes de recherche qui ouvrent un terrain que ce texte n'aborde PAS. Ni résumé, ni approfondissement d'une partie déjà traitée. Chacun change de regard (autre discipline, autre lieu ou époque, conséquence inattendue, question ouverte) et les 3 relèvent de disciplines différentes. Français simple et précis.
"title" nomme la chose concrète qu'on va découvrir, jamais une discipline.
Réponds uniquement par ce JSON : {"axes":[{"title":"...","question":"la question précise à laquelle cet axe répond","discipline":"..."}]}`);

    const axes = normalizeAxes(JSON.parse(result.response.text()).axes);
    if (axes.length < 3) throw new Error('Moins de 3 axes exploitables');
    return NextResponse.json({ axes });
  } catch (err: any) {
    console.error('[API] Erreur generate-axes:', err?.message);
    const { status, error } = describeAiError(err, 'Impossible de proposer des axes. Réessaie.');
    return NextResponse.json({ error }, { status });
  }
}
