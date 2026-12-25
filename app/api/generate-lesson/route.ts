/**
 * app/api/generate-lesson/route.ts
 * Génère une leçon, ou l'exploration d'un axe « aller plus loin » (mode: 'axe').
 * La structure n'est pas imposée : l'IA choisit une approche et des blocs adaptés au sujet.
 */

import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { describeAiError } from '@/lib/ai-errors';
import { normalizeAxes, normalizeSections, readingMinutes } from '@/lib/lesson-format';

export const maxDuration = 60;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

const model = genAI.getGenerativeModel({
  model: 'gemini-3.1-flash-lite',
  safetySettings: [
    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  ],
  generationConfig: {
    responseMimeType: 'application/json',
    temperature: 0.85,
    maxOutputTokens: 12000,
  },
});

const STYLE = `
[STYLE]
- Contexte strictement éducatif : traite les sujets sensibles de manière factuelle et neutre.
- Français clair et précis. Entre directement dans la matière, sans phrase d'annonce ni conclusion morale.
- Chaque phrase apporte un fait, un mécanisme, un nom, une date, un ordre de grandeur ou un raisonnement. Explique le POURQUOI et le COMMENT, pas seulement le quoi.
- Définis un terme technique la première fois qu'il apparaît.
- Interdits : "À l'ère de", "Dans un monde où", "Au-delà de", "il est crucial de", "véritable catalyseur/pilier/levier", "fascinant", "incroyable", "révolutionnaire", les pléonasmes et les métaphores filées.
- N'invente rien. En cas de doute sur une date, un chiffre ou une citation, ne l'emploie pas. Signale ce qui est débattu ou incertain.`;

const BLOCKS = `
[BLOCS DISPONIBLES] Chaque section contient une liste "blocks" composée librement parmi :
- {"type":"texte","text":"un paragraphe de 60 à 130 mots"}
- {"type":"definition","term":"...","text":"..."}
- {"type":"exemple","title":"...","text":"cas concret, expérience, œuvre ou scène précise, développé"}
- {"type":"citation","text":"...","author":"auteur, œuvre, date"} (uniquement une citation authentique dont tu es certain)
- {"type":"chronologie","items":[{"label":"date","text":"..."}]}
- {"type":"etapes","items":[{"label":"nom de l'étape","text":"..."}]}
- {"type":"chiffres","items":[{"label":"71 %","text":"ce que ce chiffre mesure"}]}
- {"type":"debat","items":[{"label":"qui soutient cette position","text":"son argument"}]}
- {"type":"comparaison","columns":["A","B"],"rows":[{"label":"critère","cells":["pour A","pour B"]}]}
Le texte reste majoritaire. Un bloc spécial n'apparaît que s'il montre mieux l'idée qu'un paragraphe. N'utilise pas tous les types et ne répète pas la même composition d'une section à l'autre.
"keyPoints" est facultatif : 2 à 4 points pour une section dense, sinon [].`;

const lessonPrompt = (theme: string, topic: string) => `
Tu écris une leçon approfondie en français pour un adulte curieux.
Thématique : ${theme}
Sujet : ${topic}
${STYLE}

[STRUCTURE : À INVENTER POUR CE SUJET]
Choisis d'abord l'approche qui éclaire le mieux CE sujet, par exemple : récit chronologique, enquête à partir d'une énigme, démontage d'un mécanisme pièce par pièce, étude d'un cas unique, portrait, controverse, idée reçue à déconstruire, comparaison, analyse d'une œuvre, du détail vers la vue d'ensemble.
Le plan découle de cette approche. Évite le plan scolaire automatique (contexte, déroulement, conséquences, héritage) sauf s'il s'impose vraiment.
Entre 4 et 8 sections, de longueurs inégales : développe longuement ce qui est difficile ou décisif, passe vite sur le reste. Des titres de section précis, propres au sujet, jamais "Introduction", "Contexte" ou "Conclusion".

[PROFONDEUR]
Entre 1300 et 1900 mots au total. Va plus loin qu'un article grand public : mécanismes, causes en chaîne, cas précis, limites, désaccords entre spécialistes, ce qu'on ignore encore.
${BLOCKS}

[AXES POUR ALLER PLUS LOIN]
Propose exactement 3 axes qui ouvrent un terrain que ta leçon n'aborde PAS. Ce ne sont ni des résumés, ni des approfondissements d'une section. Chacun change de regard : autre discipline, autre lieu ou époque, conséquence inattendue, question ouverte, point de vue ignoré. Les 3 relèvent de 3 disciplines différentes.

Réponds uniquement par ce JSON :
{
  "title": "titre précis, sans point d'exclamation",
  "approach": "l'approche choisie, en 2 à 5 mots",
  "difficulty": "débutant" ou "intermédiaire" ou "avancé",
  "imageKeywords": ["mot-clé en anglais", "autre mot-clé en anglais"],
  "sections": [{"title":"...","blocks":[...],"keyPoints":[]}],
  "didYouKnow": "un fait surprenant et vérifiable absent des sections, ou une chaîne vide",
  "summary": "3 à 4 phrases qui relient les idées de la leçon",
  "axes": [{"title":"...","question":"la question précise à laquelle cet axe répond","discipline":"..."}],
  "sources": [{"title":"...","url":"https://fr.wikipedia.org/..."}],
  "youtubeQuery": "3 à 6 mots en français pour trouver une vidéo courte qui explique le sujet"
}`;

const axisPrompt = (theme: string, topic: string, axis: { title: string; question: string }, covered: string) => `
Un élève vient de terminer une leçon sur « ${topic} » (${theme}). Il veut explorer un axe nouveau.
Axe : ${axis.title}
Question : ${axis.question}
${STYLE}

[DÉJÀ LU PAR L'ÉLÈVE : NE PAS RÉPÉTER]
${covered}

[CONSIGNE]
Réponds à la question de l'axe par des informations absentes du texte ci-dessus. Ne réexplique aucun fait, exemple, date ou définition déjà donné : tu peux y faire référence en quelques mots, jamais plus.
Entre 2 et 4 sections, 600 à 900 mots au total, titres précis.
${BLOCKS}

Réponds uniquement par ce JSON : {"sections":[{"title":"...","blocks":[...],"keyPoints":[]}]}`;

class BlockedError extends Error {}

/** Appelle Gemini et lit le JSON ; une réponse illisible est retentée une fois. */
async function generateJson(prompt: string): Promise<any> {
  for (let attempt = 1; ; attempt++) {
    const { response } = await model.generateContent(prompt);
    if (response.promptFeedback?.blockReason || response.candidates?.[0]?.finishReason === 'SAFETY') {
      throw new BlockedError();
    }
    try {
      const text = response.text();
      const data = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? text);
      if (normalizeSections(data.sections).length < 2) throw new Error('sections insuffisantes');
      return data;
    } catch (err) {
      console.error(`[API] Réponse Gemini inexploitable (essai ${attempt}, ${response.candidates?.[0]?.finishReason}):`, err);
      if (attempt === 2) throw new Error('Réponse Gemini invalide');
    }
  }
}

async function fetchImages(keywords: unknown) {
  const key = process.env.PEXELS_API_KEY;
  if (!key || !Array.isArray(keywords)) return [];
  const results = await Promise.all(
    keywords.slice(0, 2).map(async keyword => {
      try {
        const res = await fetch(
          `https://api.pexels.com/v1/search?query=${encodeURIComponent(String(keyword))}&per_page=1&orientation=landscape`,
          { headers: { Authorization: key } }
        );
        const photo = res.ok ? (await res.json()).photos?.[0] : null;
        return photo && {
          url: photo.src.large,
          thumb: photo.src.medium,
          alt: photo.alt || String(keyword),
          credit: photo.photographer,
          creditUrl: photo.photographer_url,
        };
      } catch (err) {
        console.warn('[API] Pexels indisponible:', err);
        return null;
      }
    })
  );
  return results.filter(Boolean);
}

export async function POST(request: NextRequest) {
  try {
    const { theme, topic, themeId, mode, axis, covered } = await request.json();

    if (!theme || !topic) {
      return NextResponse.json({ error: 'Paramètres manquants : theme et topic requis' }, { status: 400 });
    }

    if (mode === 'axe') {
      if (!axis?.title || !axis?.question) {
        return NextResponse.json({ error: 'Paramètre manquant : axis requis' }, { status: 400 });
      }
      const data = await generateJson(axisPrompt(theme, topic, axis, String(covered || '').slice(0, 10000)));
      return NextResponse.json({ sections: normalizeSections(data.sections) });
    }

    const data = await generateJson(lessonPrompt(theme, topic));
    const sections = normalizeSections(data.sections);
    const lesson = {
      title: String(data.title || topic),
      theme: themeId || String(theme).toLowerCase(),
      topic,
      approach: String(data.approach || ''),
      estimatedMinutes: readingMinutes(sections),
      difficulty: ['débutant', 'intermédiaire', 'avancé'].includes(data.difficulty) ? data.difficulty : 'intermédiaire',
      sections,
      didYouKnow: String(data.didYouKnow || ''),
      summary: String(data.summary || ''),
      axes: normalizeAxes(data.axes),
      sources: (Array.isArray(data.sources) ? data.sources : [])
        .filter((s: any) => s?.title && /^https?:\/\//.test(s?.url))
        .map((s: any) => ({ title: String(s.title), url: String(s.url) })),
      youtubeQuery: String(data.youtubeQuery || topic),
      images: await fetchImages(data.imageKeywords),
    };

    console.log(`[API] Leçon « ${lesson.title} » — ${lesson.approach}, ${sections.length} sections, ${lesson.axes.length} axes`);
    return NextResponse.json({ lesson });
  } catch (err: any) {
    if (err instanceof BlockedError) {
      return NextResponse.json({ error: "Le sujet a été bloqué par les filtres de sécurité de l'IA." }, { status: 403 });
    }
    console.error('[API] Erreur generate-lesson:', err?.message);
    const { status, error } = describeAiError(err, 'Erreur lors de la génération de la leçon');
    return NextResponse.json({ error }, { status });
  }
}
