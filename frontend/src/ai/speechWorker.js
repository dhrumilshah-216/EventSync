/**
 * speechWorker - Web Worker for Speech-to-Text transcription of voice
 * notes. Intended to run Whisper off the main thread using the packaged
 * whisper models.
 *
 * This is a scaffold signature; install a proper STT engine here.
 */
self.onmessage = async (e) => {
  const { type, payload } = e.data || {};
  try {
    if (type === 'SPEECH_TRANSCRIBE') {
      // TODO: wire up Whisper.cpp / transformers.js with whisper models.
      const transcript = `transcribed:${(payload?.audioUrl || '').slice(0, 40)}`;
      self.postMessage({ ok: true, type, result: { transcript } });
    } else {
      self.postMessage({ ok: false, type, error: 'Unknown command' });
    }
  } catch (err) {
    self.postMessage({ ok: false, type, error: err.message });
  }
};

export {};
