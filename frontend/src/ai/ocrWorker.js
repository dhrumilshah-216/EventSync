/**
 * ocrWorker - Dedicated Web Worker for business card OCR.
 *
 * Runs Tesseract.js (`eng`) off the main UI thread. Receives an image
 * buffer / blob via postMessage, preprocesses it on an offscreen canvas
 * (upscale → grayscale → contrast threshold), then performs text
 * recognition and regex + heuristic extraction.
 *
 * Message protocol:
 *   in : { type: 'OCR_CARD', payload: { imageData: Blob | ArrayBuffer | File } }
 *   out: { ok: true, type, result: { name, email, phone, company, rawText } }
 *        { ok: false, type, error: string }
 */
import Tesseract from 'tesseract.js';

// --- Field extraction patterns -------------------------------------------
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(\+?\d{1,4}[\s-]?)?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}/g;
const COMPANY_INDICATORS =
  /(inc|ltd|llc|corp|corporation|co\.?$|company|gmbh|pte\.?|pvt\.?|s\.?a\.?|group|technolog|tech|solutions|systems|consulting|partners|enterprises?|labs|holdings|industries|ventures|software|digital|global|international)\b/i;
const NOISE_LINES =
  /(\b\d{3,}\b|\bwww\.|\bhttp|\bemail\b|\bphone\b|\btel\b|\bfax\b|\bmobile\b|\bcell\b|\baddress\b|\blinkedin\b|\b@\b|\bvisit\b|\bfollow\b|\bceo\b|\bfounder\b|\bdirector\b|\bmanager\b|\bpresident\b|\bsales\b|\bsupport\b)/i;

// Cleanup: strip non-standard, non-ASCII noise characters.
function cleanText(text) {
  return text
    .replace(/[^a-zA-Z0-9\s@.\-\+()]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Preprocess an image blob on an offscreen canvas to improve OCR accuracy:
 *   1. Upscale to at least 1000px wide.
 *   2. Convert to grayscale (0.299*R + 0.587*G + 0.114*B).
 *   3. Threshold contrast: pixels above light grey → 255 (white), else → 0.
 * Returns a canvas whose data / blob can be passed to Tesseract.
 */
async function preprocessImage(imageBlob) {
  // Decode the image off the main thread.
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

  ctx.drawImage(bitmap, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // 2 & 3) Grayscale + threshold contrast.
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    // Light grey threshold (~128). Above → 255 (white), below → 0 (black).
    const pixel = gray > 128 ? 255 : 0;
    data[i] = pixel;
    data[i + 1] = pixel;
    data[i + 2] = pixel;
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
  return matches && matches.length ? matches[0] : '';
}

/** Extract the first plausible phone number. */
function extractPhone(text) {
  const matches = text.match(PHONE_RE);
  return matches && matches.length ? matches[0].trim() : '';
}

/**
 * Extract company name from the email domain or by scanning lines for
 * common organizational indicators.
 */
function extractCompany(text, email) {
  if (email && email.includes('@')) {
    const domain = email.split('@')[1];
    if (domain) {
      const host = domain.split('.')[0];
      if (
        host &&
        !/^(gmail|yahoo|hotmail|outlook|icloud|aol|protonmail|live|me)$/i.test(host)
      ) {
        return host.charAt(0).toUpperCase() + host.slice(1);
      }
    }
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (COMPANY_INDICATORS.test(line)) {
      let company = line.replace(/[|•·@{}()]/g, '').trim();
      company = company.replace(/[.;,]+$/, '').replace(/\s+/g, ' ').trim();
      if (company && company.length < 60) return company;
    }
  }
  return '';
}

/** Extract a person's name using heuristics. */
function extractName(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    if (EMAIL_RE.test(line)) continue;
    if (PHONE_RE.test(line)) continue;
    if (NOISE_LINES.test(line)) continue;

    const words = line.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 4) {
      const allCapWords = words.every((w) => {
        const clean = w.replace(/[.,:;'’-]/g, '');
        return clean.length > 0 && /^[A-Z][a-z]+$/.test(clean);
      });
      if (allCapWords) {
        return words.join(' ');
      }
    }
  }
  return '';
}

/** Get the first clean, non-empty line of text (fallback for name). */
function firstCleanLine(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (EMAIL_RE.test(line)) continue;
    if (PHONE_RE.test(line)) continue;
    if (/^\d+$/.test(line)) continue;
    return line;
  }
  return '';
}

/** Get the second clean, non-empty line of text (fallback for company). */
function secondCleanLine(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  let count = 0;
  for (const line of lines) {
    if (EMAIL_RE.test(line)) continue;
    if (PHONE_RE.test(line)) continue;
    if (/^\d+$/.test(line)) continue;
    count += 1;
    if (count === 2) return line;
  }
  return '';
}

/** Parse cleaned OCR text into a clean, structured object with fallbacks. */
function parseCard(rawText) {
  const email = extractEmail(rawText);
  const phone = extractPhone(rawText);
  const company = extractCompany(rawText, email) || secondCleanLine(rawText) || '';
  const name = extractName(rawText) || firstCleanLine(rawText) || '';

  return {
    name: name || '',
    email: email || '',
    phone: phone || '',
    company: company || '',
    rawText: rawText || '',
  };
}

self.onmessage = async (e) => {
  const { type, payload } = e.data || {};
  try {
    if (type === 'OCR_CARD') {
      const { imageData } = payload || {};
      if (!imageData) {
        throw new Error('No image provided');
      }

      self.postMessage({ ok: true, type: 'OCR_PROGRESS', progress: { progress: 0.1 } });

      // Preprocess (upscale → grayscale → threshold) for cleaner OCR.
      const enhancedCanvas = await preprocessImage(imageData);
      self.postMessage({ ok: true, type: 'OCR_PROGRESS', progress: { progress: 0.4 } });

      // Run Tesseract.js recognition on the enhanced canvas.
      const {
        data: { text },
      } = await Tesseract.recognize(enhancedCanvas, 'eng', {
        logger: (m) =>
          self.postMessage({ ok: true, type: 'OCR_PROGRESS', progress: m }),
      });

      // Post-process: strip non-ASCII noise characters.
      const cleaned = cleanText(text || '');
      const result = parseCard(cleaned);

      self.postMessage({ ok: true, type, result });
    } else {
      self.postMessage({ ok: false, type, error: 'Unknown command' });
    }
  } catch (err) {
    self.postMessage({ ok: false, type, error: err.message });
  }
};

export {};
