/**
 * app/api/generate-lesson/route.ts
 * Génère une leçon, ou l'exploration d'un axe « aller plus loin » (mode: 'axe').
 * La structure n'est pas imposée : l'IA choisit une approche et des blocs adaptés au sujet.
 * Deux temps : un plan détaillé, puis les sections rédigées par paires en parallèle.
 * En un seul appel, le modèle expédie le sujet en 500 mots ; ainsi il l'approfondit vraiment.
 */

import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { describeAiError } from '@/lib/ai-errors';
import { normalizeAxes, normalizeSections, readingMinutes } from '@/lib/lesson-format';

export const maxDuration = 120;

// Un appel normal dure 3 à 8 s. Gemini reste parfois bloqué : on coupe et on relance.
const CALL_TIMEOUT_MS = 13_000;
const MAX_ATTEMPTS = 4;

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
    maxOutputTokens: 7000,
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
Le texte porte la leçon : chaque section contient au moins autant de blocs "texte" que demandé, et ces blocs s'enchaînent comme un vrai raisonnement. Un bloc spécial n'apparaît que s'il montre mieux l'idée qu'un paragraphe. N'utilise pas tous les types et ne répète pas la même composition d'une section à l'autre.
"keyPoints" est facultatif : 2 à 4 points pour une section dense, sinon [].`;

const APPROACHES = [
  "récit chronologique d'un moment décisif", "enquête à partir d'une énigme", "démontage d'un mécanisme pièce par pièce",
  "étude d'un cas unique", 'portrait', 'histoire d\'une controverse', 'idée reçue à déconstruire', 'comparaison de deux mondes',
  "analyse rapprochée d'une œuvre, d'un objet ou d'une expérience", "d'un détail vers la vue d'ensemble",
  "à rebours, des effets vers les causes", "ce qu'on sait, ce qu'on croit, ce qu'on ignore",
];

/** Trois approches tirées au hasard : sans cela, le modèle choisit presque toujours « analyse ». */
const drawApproaches = () =>
  APPROACHES.map(a => ({ a, k: Math.random() })).sort((x, y) => x.k - y.k).slice(0, 3).map(x => x.a);

const planPrompt = (theme: string, topic: string) => `
Tu prépares le plan d'une leçon approfondie en français pour un adulte curieux.
Thématique : ${theme}
Sujet : ${topic}
${STYLE}

[STRUCTURE : À INVENTER POUR CE SUJET]
Choisis l'approche qui éclaire le mieux ce sujet parmi : ${drawApproaches().join(' ; ')}. Si aucune ne convient, prends-en une autre et nomme-la.
Le plan découle de cette approche. Évite le plan scolaire automatique (contexte, déroulement, conséquences, héritage, controverse).
Entre 5 et 7 sections. Chaque section fait avancer la compréhension : si on en retire une, la suivante devient moins claire.
Titres concrets et propres au sujet, comme un titre de chapitre. Jamais "Introduction", "Contexte", "Limites", "Analyse de...", "La genèse de...".
Pour chaque section, "brief" liste 4 à 6 éléments précis à traiter : faits, noms, dates, mécanismes, exemples, objections. Aucun élément n'apparaît dans deux sections.
"paragraphs" : 2 pour une section rapide, 3 pour une section normale, 5 pour la plus difficile ou décisive. Les longueurs doivent varier.
"special" : le type de bloc qui montre le mieux le contenu de cette section, parmi exemple, chronologie, etapes, chiffres, debat, comparaison, citation, definition, ou "" si le texte suffit. N'emploie jamais deux fois le même type dans le plan.

[AXES POUR ALLER PLUS LOIN]
Propose exactement 3 axes qui ouvrent un terrain que ce plan n'aborde PAS. Ni résumés, ni approfondissements d'une section. Chacun change de regard : autre discipline, autre lieu ou époque, conséquence inattendue, question ouverte, point de vue ignoré. Les 3 relèvent de 3 disciplines différentes.
"title" nomme la chose concrète qu'on va découvrir, jamais une discipline. Exemple pour une leçon sur le café : "Le procès des cafés de Londres en 1675", et non "Histoire politique".

Réponds uniquement par ce JSON :
{
  "title": "titre précis, sans point d'exclamation ni style universitaire",
  "approach": "l'approche choisie, en 2 à 6 mots",
  "difficulty": "débutant" ou "intermédiaire" ou "avancé",
  "imageKeywords": ["mot-clé en anglais", "autre mot-clé en anglais"],
  "sections": [{"title":"...","brief":["..."],"paragraphs":3,"special":"exemple"}],
  "didYouKnow": "un fait surprenant et vérifiable absent du plan, ou une chaîne vide",
  "summary": "3 à 4 phrases qui relient les idées de la leçon",
  "axes": [{"title":"...","question":"la question précise à laquelle cet axe répond","discipline":"..."}],
  "sources": [{"title":"...","url":"https://fr.wikipedia.org/..."}],
  "youtubeQuery": "3 à 6 mots en français pour trouver une vidéo courte qui explique le sujet"
}`;

interface PlannedSection { title: string; brief: string[]; paragraphs: number; special: string }

const describe = (s: PlannedSection, i: number) => `${i + 1}. ${s.title} : ${s.brief.join(' ; ')}`;

const sectionsPrompt = (topic: string, approach: string, plan: PlannedSection[], from: number, to: number) => `
Tu rédiges une partie d'une leçon approfondie en français sur « ${topic} » (approche : ${approach}).
${STYLE}

[PLAN COMPLET, pour situer ta partie]
${plan.map(describe).join('\n')}

[TA PARTIE] Rédige uniquement les sections suivantes, avec exactement ces titres :
${plan.slice(from, to).map((s, i) => `${from + i + 1}. « ${s.title} » : au moins ${s.paragraphs} blocs "texte" de 90 à 130 mots chacun, ${s.special ? `plus un bloc "${s.special}" bien rempli, placé là où il aide à comprendre` : 'sans autre type de bloc'}.`).join('\n')}
Traite chaque élément prévu en l'expliquant vraiment : d'où ça vient, comment ça marche, pourquoi ça compte, un exemple précis. N'empiète pas sur les autres sections du plan.
${BLOCKS}

Réponds uniquement par ce JSON : {"sections":[{"title":"...","blocks":[...],"keyPoints":[]}]}`;

const axisPrompt = (theme: string, topic: string, axis: { title: string; question: string }, covered: string) => `
Un élève vient de terminer une leçon sur « ${topic} » (${theme}). Il veut explorer un axe nouveau.
Axe : ${axis.title}
Question : ${axis.question}
${STYLE}

[DÉJÀ LU PAR L'ÉLÈVE : NE PAS RÉPÉTER]
${covered}

[CONSIGNE]
Réponds à la question de l'axe par des informations absentes du texte ci-dessus. Ne réexplique aucun fait, exemple, date ou définition déjà donné : tu peux y faire référence en quelques mots, jamais plus.
Rédige 3 sections aux titres concrets. Chacune contient au moins 2 blocs "texte" de 90 à 130 mots, plus 0 ou 1 bloc spécial.
${BLOCKS}

Réponds uniquement par ce JSON : {"sections":[{"title":"...","blocks":[...],"keyPoints":[]}]}`;

class BlockedError extends Error {}

/** Appelle Gemini et vérifie le JSON. Réponse inexploitable, blocage ou service saturé : on réessaie. */
async function generateJson<T>(prompt: string, parse: (data: any) => T | null): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { response } = await model.generateContent(prompt, { timeout: CALL_TIMEOUT_MS });
      if (response.promptFeedback?.blockReason || response.candidates?.[0]?.finishReason === 'SAFETY') {
        throw new BlockedError();
      }
      const text = response.text();
      const parsed = parse(JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? text));
      if (!parsed) throw new Error('Réponse Gemini incomplète');
      return parsed;
    } catch (err: any) {
      // Clé refusée ou crédits épuisés : inutile d'insister
      if (attempt === MAX_ATTEMPTS || err instanceof BlockedError || [400, 401, 402, 403, 404].includes(err?.status)) throw err;
      console.warn('[API] Nouvel essai après :', err?.message);
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
}

const parseSections = (min: number, max = min) => (data: any) => {
  const sections = normalizeSections(data.sections);
  return sections.length >= min ? sections.slice(0, max) : null;
};

const SPECIAL_BLOCKS = new Set(['exemple', 'chronologie', 'etapes', 'chiffres', 'debat', 'comparaison', 'citation', 'definition']);

function parsePlan(data: any) {
  const sections: PlannedSection[] = (Array.isArray(data.sections) ? data.sections : [])
    .map((s: any) => ({
      title: String(s?.title || '').replace(/^\s*\d+\s*[.)]\s*/, '').trim(),
      brief: (Array.isArray(s?.brief) ? s.brief : []).map(String),
      paragraphs: Math.min(5, Math.max(2, Number(s?.paragraphs) || 3)),
      special: SPECIAL_BLOCKS.has(s?.special) ? s.special : '',
    }))
    .filter((s: PlannedSection) => s.title && s.brief.length > 0)
    .slice(0, 7);
  return sections.length >= 4 ? { ...data, sections } : null;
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
      const sections = await generateJson(axisPrompt(theme, topic, axis, String(covered || '').slice(0, 10000)), parseSections(2, 4));
      return NextResponse.json({ sections });
    }

    const data = await generateJson(planPrompt(theme, topic), parsePlan);
    const plan: PlannedSection[] = data.sections;
    const pairs = Array.from({ length: Math.ceil(plan.length / 2) }, (_, i) => i * 2);
    const [images, ...written] = await Promise.all([
      fetchImages(data.imageKeywords),
      ...pairs.map(from => {
        const to = Math.min(from + 2, plan.length);
        return generateJson(sectionsPrompt(topic, String(data.approach || ''), plan, from, to), parseSections(to - from));
      }),
    ]);
    // Le titre du plan fait foi : le modèle le recopie parfois avec un numéro ou des guillemets
    const sections = written.flat().map((s, i) => ({ ...s, title: plan[i].title }));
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
      images,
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
