/**
 * app/api/generate-quiz/route.ts
 * Route API sécurisée pour générer un quiz QCM à partir d'une fiche de connaissance.
 */

import { NextRequest, NextResponse } from 'next/server';
import { describeAiError } from '@/lib/ai-errors';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({
  model: 'gemini-3.1-flash-lite',
  generationConfig: {
    responseMimeType: 'application/json',
    temperature: 0.5,
    maxOutputTokens: 1024,
  },
});

export async function POST(request: NextRequest) {
  console.log('[API] generate-quiz appelé');

  try {
    const body = await request.json();
    const { lessonTitle, lessonSummary, lessonSections, recentLessons, count } = body;

    const numQuestions = count || 4;

    let prompt = '';

    if (recentLessons && Array.isArray(recentLessons) && recentLessons.length > 0) {
      // Quiz de révision global basé sur plusieurs leçons récentes
      const lessonsSummary = recentLessons.map((l: any, i: number) => {
        const title = l.content?.title || l.topic || `Leçon ${i+1}`;
        const theme = l.theme || '';
        const summary = l.content?.summary || '';
        return `- ${title} (${theme}) : ${summary}`;
      }).join('\n');

      console.log('[API] Génération d\'un quiz de révision global pour', recentLessons.length, 'leçons récentes');

      prompt = `
Tu es un professeur expert. Génère un quiz de révision général de 6 questions QCM en FRANÇAIS basées sur ces leçons révisées récemment :

${lessonsSummary}

Règles OBLIGATOIRES :
- Exactement 6 questions
- Distribue les questions de manière équilibrée sur les différentes leçons
- 4 options de réponse chacune (A, B, C, D)
- Exactement 1 bonne réponse par question (correctIndex de 0 à 3)
- Explication claire pour la bonne réponse
- En FRANÇAIS uniquement

Retourne UNIQUEMENT un JSON valide (sans markdown, pas de \`\`\`json) :
{
  "questions": [
    {
      "question": "La question posée ?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Explication de la réponse."
    }
  ]
}
`;
    } else {
      if (!lessonTitle || !lessonSections) {
        return NextResponse.json(
          { error: 'Paramètres manquants : lessonTitle et lessonSections requis' },
          { status: 400 }
        );
      }

      // Construit un résumé de la leçon pour le contexte Gemini
      const lessonContext = lessonSections
        .map((s: any) => `${s.title}: ${s.content?.slice(0, 300) || s.content}`)
        .join('\n');

      console.log(`[API] Génération quiz pour "${lessonTitle}" (${numQuestions} questions)`);

      prompt = `
Tu es un créateur de quiz pédagogique expert. Génère ${numQuestions} questions à choix multiples en FRANÇAIS basées sur cette leçon.

Titre de la leçon : ${lessonTitle}
Résumé : ${lessonSummary || ''}
Contenu :
${lessonContext}

Règles OBLIGATOIRES :
- ${numQuestions} questions exactement
- 4 options de réponse chacune (A, B, C, D)
- Exactement 1 bonne réponse par question
- Les mauvaises réponses doivent être plausibles (pas triviales)
- Explication claire et pédagogique pour la bonne réponse
- Questions variées (compréhension, détail, application)
- En FRANÇAIS uniquement

Retourne UNIQUEMENT un JSON valide (sans markdown) :
{
  "questions": [
    {
      "question": "La question posée ?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Explication détaillée de pourquoi cette réponse est correcte."
    }
  ]
}

correctIndex est l'index (0-3) de la bonne réponse dans le tableau options.
`;
    }

    const result = await model.generateContent(prompt);

    // Vérification du safety filter
    if (result.response.candidates?.[0]?.finishReason === 'SAFETY') {
      console.error('[API] generate-quiz bloqué par le filtre de sécurité Gemini');
      return NextResponse.json({ error: 'Contenu bloqué par le filtre de sécurité' }, { status: 403 });
    }

    let text: string;
    try {
      text = result.response.text();
    } catch (textErr) {
      console.error('[API] Impossible de lire la réponse Gemini (safety ?):', textErr);
      return NextResponse.json({ error: 'Réponse quiz indisponible' }, { status: 500 });
    }

    let quizData;
    try {
      // Nettoyage robuste : extrait le premier objet JSON valide même si Gemini ajoute du markdown
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      const cleanText = jsonMatch ? jsonMatch[0] : text;
      quizData = JSON.parse(cleanText);
    } catch {
      console.error('[API] Erreur parsing quiz JSON:', text.slice(0, 200));
      return NextResponse.json(
        { error: 'Réponse quiz invalide' },
        { status: 500 }
      );
    }

    // Validation basique
    if (!quizData.questions || quizData.questions.length < 2) {
      return NextResponse.json(
        { error: 'Quiz généré invalide' },
        { status: 500 }
      );
    }

    console.log('[API] Quiz généré avec succès:', quizData.questions.length, 'questions');

    return NextResponse.json({ quiz: quizData });
  } catch (err: any) {
    console.error('[API] Erreur generate-quiz:', err?.message);
    const { status, error } = describeAiError(err, 'Erreur lors de la génération du quiz');
    return NextResponse.json({ error }, { status });
  }
}
