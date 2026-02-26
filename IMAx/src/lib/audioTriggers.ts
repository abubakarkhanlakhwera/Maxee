/**
 * audioTriggers — Detection utilities for system audio auto-response modes.
 *
 * Auto mode: Detects questions from transcribed speech so AI can respond automatically.
 * General mode: Detects verbal trigger phrases so AI responds only on command.
 */

// ── Question Detection (Auto mode) ─────────────────────────────────────

/** Interrogative starters that indicate a question */
const QUESTION_STARTERS = [
  "what",
  "how",
  "why",
  "when",
  "where",
  "who",
  "which",
  "whose",
  "whom",
  "can you",
  "could you",
  "would you",
  "should i",
  "should we",
  "is it",
  "is there",
  "is this",
  "are there",
  "are you",
  "are we",
  "do you",
  "do we",
  "does it",
  "does this",
  "did you",
  "did they",
  "will you",
  "will it",
  "will this",
  "have you",
  "has it",
  "has anyone",
  "tell me",
  "explain",
  "describe",
  "what's",
  "what is",
  "what are",
  "how do",
  "how does",
  "how can",
  "how would",
  "how is",
];

/**
 * Detect whether transcribed text likely contains a question.
 * Uses both punctuation and interrogative word patterns.
 */
export function isQuestion(text: string): boolean {
  if (!text?.trim()) return false;
  const normalized = text.trim().toLowerCase();

  // Direct question mark
  if (normalized.endsWith("?")) return true;

  // Starts with an interrogative word/phrase
  for (const starter of QUESTION_STARTERS) {
    if (normalized.startsWith(starter + " ") || normalized === starter) {
      return true;
    }
  }

  return false;
}

// ── Trigger Phrase Detection (General mode) ─────────────────────────────

/** Phrases the user can say to trigger a response in General mode */
const TRIGGER_PHRASES = [
  "give a response",
  "give me a response",
  "give response",
  "respond to this",
  "respond now",
  "respond please",
  "answer this",
  "answer that",
  "answer please",
  "answer me",
  "give me an answer",
  "help me with this",
  "help me out",
  "what do you think",
  "your thoughts",
  "your response",
  "go ahead",
  "please respond",
  "can you respond",
  "can you answer",
  "hey imax",
  "hey i max",
  "okay respond",
  "ok respond",
  "please answer",
  "let me know",
  "thoughts on this",
  "weigh in",
  "chime in",
];

/**
 * Detect whether transcribed text contains a trigger phrase for General mode.
 * Returns the matched trigger phrase if found, or null if no trigger detected.
 */
export function detectTriggerPhrase(text: string): string | null {
  if (!text?.trim()) return null;
  const normalized = text.trim().toLowerCase();

  for (const phrase of TRIGGER_PHRASES) {
    if (normalized.includes(phrase)) {
      return phrase;
    }
  }

  return null;
}

/**
 * Strip the trigger phrase from the transcription text so it isn't sent to the AI.
 */
export function stripTriggerPhrase(text: string, trigger: string): string {
  const idx = text.toLowerCase().indexOf(trigger.toLowerCase());
  if (idx === -1) return text;
  const before = text.slice(0, idx).trim();
  const after = text.slice(idx + trigger.length).trim();
  const result = [before, after].filter(Boolean).join(" ");
  return result || text;
}
