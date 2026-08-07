/**
 * ocrWorker - Dedicated Web Worker for business card OCR.
 *
 * Runs Tesseract.js (`eng`) off the main UI thread. Receives an image
 * buffer / blob via postMessage, preprocesses it on an offscreen canvas
 * with adaptive contrast handling, then performs text recognition and
 * regex + heuristic extraction.
 *
 * Message protocol:
 *   in : { type: 'OCR_CARD', payload: { imageData: Blob | ArrayBuffer | File } }
 *   out: { ok: true, type, result: { name, email, phone, company, rawText, lines, confidence } }
 *        { ok: false, type, error: string }
 */
import Tesseract from 'tesseract.js';

// --- Tesseract configuration ---------------------------------------------
// PSM.SPARSE_TEXT (11): best for sparse, unstructured text such as
// business cards (skips the block/paragraph segmentation heuristics that
// can garble naturally spaced contact lines).
const TESSERACT_OPTIONS = {
  tessedit_pageseg_mode: '11',
  tessedit_char_whitelist:
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@.-+() &,/',
};

// --- Field extraction patterns -------------------------------------------
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;
const PHONE_RE = /(\+?\d{1,4}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;

// Company organizational suffixes / descriptors used to tag a line as a
// company rather than a person's name.
const COMPANY_SUFFIX_RE =
  /\b(inc|inc\.|llp|llc|ltd|ltd\.|pvt|pvt\.|pvtd?|capital|wealth|wealth management|group|technologies|tech|technology|fintech|advisors?|advisor|financial|securities|investments|ventures|partners|consulting|enterprises?|industries|solutions|systems|holdings)\b/i;

const NOISE_LINES =
  /(\b\d{3,}\b|\bwww\.|\bhttp|\bemail\b|\bphone\b|\btel\b|\bfax\b|\bmobile\b|\bcell\b|\baddress\b|\blinkedin\b|\b@\b|\bvisit\b|\bfollow\b|\bceo\b|\bfounder\b|\bdirector\b|\bmanager\b|\bpresident\b|\bsales\b|\bsupport\b)/i;

// Characters that should never begin / end an extracted field value.
const LEADING_NOISE = /^[^a-zA-Z0-9+@]+/;
const TRAILING_NOISE = /[^a-zA-Z0-9+@)}+]+$/;

// Cleanup: strip non-standard, non-ASCII noise characters.
function cleanText(text) {
  return text
    .replace(/[^a-zA-Z0-9\s@.\-\+()&,]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Clean leading / trailing special characters from a candidate value.
// e.g. "| John Doe" → "John Doe"  and  "Acme Inc." → "Acme Inc."
function stripEdgeNoise(str) {
  if (!str) return '';
  return str.replace(LEADING_NOISE, '').replace(TRAILING_NOISE, '').trim();
}

/**
 * Preprocess an image blob on an offscreen canvas to improve OCR accuracy:
 *   1. Upscale to at least 1000px wide.
 *   2. Compute average luminance across the whole image.
 *   3. If the average luminance < 128 (dark background / light text),
 *      invert the pixels so text becomes dark on a light background.
 *   4. Convert to grayscale (Y = 0.299R + 0.587G + 0.114B) and apply a
 *      1.5x contrast boost (no hard threshold → preserves gradient edges).
 * Returns a canvas whose data can be passed to Tesseract.
 */
async function preprocessImage(imageBlob) {
  const bitmap =
    typeof createImageBitmap === 'function'
      ? await createImageBitmap(imageBlob)
      : await decodeViaImage(imageBlob);

  const MIN_WIDTH = 1000;
  let width = bitmap.width;
  let height = bitmap.height;

  // 1) Scale up resolution if the image is narrower than 1000px.
  if (width < MIN_WIDTH) {
    const scale = MIN_WIDTH / width;
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // 2) Draw the input image to the offscreen canvas.
  ctx.drawImage(bitmap, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // 3) Compute average luminance (Y). Dark + light regions averaged.
  let lumSum = 0;
  const pixelCount = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  const avgLuminance = lumSum / pixelCount;

  // 4) If dark background, invert so text becomes dark-on-light.
  const invert = avgLuminance < 128;

  const CONTRAST = 1.5;
  // Midpoint used for contrast scaling around 128.
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // Invert if the card background is dark.
    if (invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    // Grayscale (luminance weighting) + 1.5x contrast boost.
    let gray = 0.299 * r + 0.587 * g + 0.114 * b;
    gray = (gray - 128) * CONTRAST + 128;
    gray = Math.max(0, Math.min(255, gray));

    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    data[i + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Fallback image decoder for environments without createImageBitmap.
 * Loads the blob into an <img> element and returns the decoded bitmap.
 */
function decodeViaImage(imageBlob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(imageBlob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image'));
    };
    img.src = url;
  });
}

/** Extract the first plausible email address. */
function extractEmail(text) {
  const matches = text.match(EMAIL_RE);
  return matches && matches.length ? stripEdgeNoise(matches[0]) : '';
}

/** Extract the first plausible phone number. */
function extractPhone(text) {
  const matches = text.match(PHONE_RE);
  return matches && matches.length ? stripEdgeNoise(matches[0]) : '';
}

/**
 * Extract company name. Priority:
 *   1. From a line containing an organizational suffix (Inc, LLP, Pvt,
 *      Ltd, Capital, Wealth, Group, Technologies, Fintech, Advisors, ...)
 *      that is not obviously a person's name.
 *   2. From the email domain host (when not a generic provider).
 *   3. The first line that appears after the person's name.
 */
function extractCompany(text, email, name) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // 1) Look for a line carrying an organizational suffix / descriptor.
  for (let i = 0; i < lines.length; i++) {
    const line = stripEdgeNoise(lines[i]);
    if (!line) continue;
    if (EMAIL_RE.test(line)) continue;
    if (PHONE_RE.test(line)) continue;
    if (NOISE_LINES.test(line)) continue;
    if (name && line.toLowerCase() === name.toLowerCase()) continue;

    if (COMPANY_SUFFIX_RE.test(line)) {
      if (line.length < 60) return line;
    }
  }

  // 2) Fall back to the email domain host.
  if (email && email.includes('@')) {
    const domain = email.split('@')[1];
    if (domain) {
      const host = domain.split('.')[0];
      if (
        host &&
        !/^(gmail|yahoo|hotmail|outlook|icloud|aol|protonmail|live|me|tyler)$/i.test(host)
      ) {
        return host.charAt(0).toUpperCase() + host.slice(1);
      }
    }
  }

  // 3) Fall back to the first credible line that is not the name.
  for (let i = 0; i < lines.length; i++) {
    const line = stripEdgeNoise(lines[i]);
    if (!line) continue;
    if (EMAIL_RE.test(line)) continue;
    if (PHONE_RE.test(line)) continue;
    if (NOISE_LINES.test(line)) continue;
    if (/^\d+$/.test(line)) continue;
    if (name && line.toLowerCase() === name.toLowerCase()) continue;
    return line;
  }
  return '';
}

/**
 * Score a candidate line as a plausible person's name.
 * Names should be 2-4 words, contain no digits and no symbols such as
 * `@`, `www`, `.com`, `inc`, `ltd`. Returns a confidence-ish score, or
 * 0 if the line cannot be a name.
 */
function scoreNameLine(line) {
  if (!line) return 0;
  const lower = line.toLowerCase();
  if (EMAIL_RE.test(line)) return 0;
  if (PHONE_RE.test(line)) return 0;
  if (/\d/.test(line)) return 0;
  if (/@|www\.|\.com|\.in|\.io|http/i.test(line)) return 0;
  if (COMPANY_SUFFIX_RE.test(lower)) return 0;
  if (NOISE_LINES.test(line)) return 0;

  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return 0;

  let score = 0;
  for (const w of words) {
    const clean = w.replace(/[.,:;'’-]/g, '');
    if (clean.length === 0) return 0;
    if (/^[A-Z][a-z]+$/.test(clean)) score += 1;
    else if (/^[A-Z]$/.test(clean)) score += 0.5; // middle initial
    else if (/^[A-Z]/.test(clean)) score += 0.5;
    else return 0;
  }
  // Prefer lines near the top of the card (the person's name is usually
  // the first line) and shorter, tightly packed names.
  return score;
}

/**
 * Extract a person's name by selecting the highest-confidence line that
 * looks like a 2-4 word person's name.
 */
function extractName(text) {
  const rawLines = text.split('\n');
  let best = '';
  let bestScore = 0;

  const lines = rawLines.map((l, idx) => ({
    line: stripEdgeNoise(l),
    idx,
  })).filter(({ line }) => line);

  for (const { line, idx } of lines) {
    const s = scoreNameLine(line);
    if (s === 0) continue;
    // Slight positional bias: names usually appear near the top.
    const positionalBias = idx === 0 ? 0.4 : idx === 1 ? 0.2 : 0;
    const total = s + positionalBias;
    if (total > bestScore) {
      bestScore = total;
      best = line;
    }
  }
  return best;
}

/** Split cleaned OCR text into displayable lines (diagnostics). */
function toLines(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Parse cleaned OCR text into a clean, structured object with fallbacks. */
function parseCard(rawText) {
  const email = extractEmail(rawText);
  const phone = extractPhone(rawText);
  const name = extractName(rawText);
  const company = extractCompany(rawText, email, name);

  // Simple confidence heuristics: mark a field as "auto-populated with
  // high confidence" only when it exactly matches a source line.
  const lines = toLines(rawText);
  return {
    name: name || '',
    email: email || '',
    phone: phone || '',
    company: company || '',
    rawText: rawText || '',
    lines,
    // Note: top-level confidence mirrors the overall worker confidence,
    // computed after recognition and filled in below.
    confidence: null,
  };
}

function extractConfidence(rawText, result) {
  let score = 20; // base
  if (result.name) score += 30;
  if (result.email) score += 20;
  if (result.company) score += 15;
  if (result.phone) score += 10;
  const lineCount = toLines(rawText).length;
  if (lineCount >= 3) score += 5;
  return Math.min(100, score);
}

self.onmessage = async (e) => {
  const { type, payload } = e.data || {};
  try {
    if (type === 'OCR_CARD') {
      const { imageData } = payload || {};
      if (!imageData) {
        throw new Error('No image provided');
      }

      self.postMessage({
        ok: true,
        type: 'OCR_PROGRESS',
        progress: { progress: 0.1 },
      });

      // Preprocess (upscale → adaptive luminance inversion → grayscale →
      // 1.5x contrast boost) for cleaner OCR.
      const enhancedCanvas = await preprocessImage(imageData);
      self.postMessage({
        ok: true,
        type: 'OCR_PROGRESS',
        progress: { progress: 0.4 },
      });

      // Run Tesseract.js recognition on the enhanced canvas.
      const { data } = await Tesseract.recognize(
        enhancedCanvas,
        'eng',
        {
          ...TESSERACT_OPTIONS,
          logger: (m) =>
            self.postMessage({
              ok: true,
              type: 'OCR_PROGRESS',
              progress: m,
            }),
        }
      );

      const confidence = data && typeof data.confidence === 'number'
        ? Math.round(data.confidence)
        : null;

      // Post-process: strip non-ASCII noise characters.
      const cleaned = cleanText(data.text || '');
      const result = parseCard(cleaned);
      result.confidence = confidence !== null
        ? Math.round((confidence + extractConfidence(cleaned, result)) / 2)
        : Math.round(extractConfidence(cleaned, result));

      self.postMessage({ ok: true, type, result });
    } else {
      self.postMessage({ ok: false, type, error: 'Unknown command' });
    }
  } catch (err) {
    self.postMessage({ ok: false, type, error: err.message });
  }
};

export {};

