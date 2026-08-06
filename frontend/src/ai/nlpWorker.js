/**
 * nlpWorker - Web Worker for Natural Language Processing: intent
 * classification and entity extraction from free-text notes, extracted
 * card text, or conversation transcripts.
 *
 * Implements a lightweight keyword-based ML intent classifier
 * (`predictLeadIntent`) that scores conversation context and assigns a
 * High / Medium / Low priority. Runs off the main thread.
 *
 * Message protocol:
 *   in : { type: 'NLP_CLASSIFY', payload: { text: string } }
 *   out: { ok: true, type, result: {
 *           predictedIntent: "High" | "Medium" | "Low",
 *           confidence: number,   // 0-100
 *           matchedKeywords: string[]
 *         } }
 */

// --- Intent keyword dictionaries -----------------------------------------
const HIGH_KEYWORDS = [
  'invest',
  'portfolio',
  'aum',
  'wealth',
  'immediate',
  'crore',
  'lakh',
  'funds',
  'advisory',
  'client',
  'urgent',
  'callback',
];

const MEDIUM_KEYWORDS = [
  'send ppt',
  'brochure',
  'info',
  'share',
  'explore',
  'later',
  'next week',
  'meeting',
];

const LOW_KEYWORDS = [
  'student',
  'vendor',
  'browser',
  'general',
  'partner',
  'no budget',
];

// Weights per priority tier (used to compute the 0..1 sentiment score).
const TIER_WEIGHT = { high: 1.0, medium: 0.6, low: 0.2 };

/**
 * Strip punctuation and normalize text for keyword matching.
 */
function normalize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Predict a lead's investment intent from free-text context.
 *
 * @param {string} text Extracted card text, RM notes, or transcript.
 * @returns {{ predictedIntent: string, confidence: number, matchedKeywords: string[] }}
 */
export function predictLeadIntent(text) {
  const normalized = normalize(text);
  const matchedKeywords = [];

  // Count matches per tier (deduplicated).
  const highMatches = HIGH_KEYWORDS.filter((kw) => {
    const found = normalized.includes(kw);
    if (found) matchedKeywords.push(kw);
    return found;
  });
  const mediumMatches = MEDIUM_KEYWORDS.filter((kw) => {
    const found = normalized.includes(kw);
    if (found) matchedKeywords.push(kw);
    return found;
  });
  const lowMatches = LOW_KEYWORDS.filter((kw) => {
    const found = normalized.includes(kw);
    if (found) matchedKeywords.push(kw);
    return found;
  });

  // Compute tier scores.
  const score =
    1.0 * highMatches.length + 0.6 * mediumMatches.length + 0.2 * lowMatches.length;

  // Determine the predicted intent by dominant tier.
  let predictedIntent = 'Low';
  if (highMatches.length > 0) {
    predictedIntent = 'High';
  } else if (mediumMatches.length > 0) {
    predictedIntent = 'Medium';
  } else if (lowMatches.length > 0) {
    predictedIntent = 'Low';
  }

  // Compute a 0..1 sentiment/intent score from raw text length & matches.
  const textLen = Math.min(normalized.length, 500);
  const hasSignal = highMatches.length + mediumMatches.length + lowMatches.length;
  const rawScore = hasSignal > 0 ? score / hasSignal : 0;
  const lengthFactor = Math.min(0.2 + textLen / 1000, 1.0);
  const sentimentScore = Math.max(0, Math.min(1, rawScore * 0.8 + lengthFactor * 0.2));

  // Confidence percentage based on match strength and signal presence.
  const dominantWeight = TIER_WEIGHT[predictedIntent.toLowerCase()] ?? 0.2;
  const confidence = Math.round(
    Math.max(0, Math.min(100, sentimentScore * 100 * (0.5 + hasSignal * 0.15)))
  );

  return {
    predictedIntent,
    confidence: confidence || (hasSignal > 0 ? 40 : 15),
    matchedKeywords: Array.from(new Set(matchedKeywords)),
    score: Number(sentimentScore.toFixed(2)),
  };
}

self.onmessage = async (e) => {
  const { type, payload } = e.data || {};
  try {
    if (type === 'NLP_CLASSIFY') {
      const text = payload?.text || '';
      const result = predictLeadIntent(text);
      self.postMessage({ ok: true, type, result });
    } else {
      self.postMessage({ ok: false, type, error: 'Unknown command' });
    }
  } catch (err) {
    self.postMessage({ ok: false, type, error: err.message });
  }
};

export {};
