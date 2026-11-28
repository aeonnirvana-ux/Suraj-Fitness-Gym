import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const COACH_CODE_FORMAT = /^[a-z0-9]+_[0-9]{4}@[a-z0-9]+$/;

// Ephemeral in-memory HMAC signing key for coach verification proofs
const SESSION_HMAC_KEY = crypto.randomBytes(32);

// One-time in-memory first-run bootstrap fallback (used ONLY when COACH_ACCESS_CODE env secret is unset)
let bootstrappedHash: { salt: Buffer; hash: Buffer } | null = null;

function getEnvCoachCodes(): string[] {
  const raw = (process.env.COACH_ACCESS_CODE || '').trim();
  if (!raw || raw === 'name_yearofjoining@nameofthegym') {
    return [];
  }
  return raw
    .split(',')
    .map((c) => c.trim().toLowerCase())
    .filter((c) => c.length > 0);
}

function getCoachConfigStatus(): { configured: boolean; source: 'secret' | 'bootstrap' | 'unconfigured' } {
  if (getEnvCoachCodes().length > 0) {
    return { configured: true, source: 'secret' };
  }
  if (bootstrappedHash) {
    return { configured: true, source: 'bootstrap' };
  }
  return { configured: false, source: 'unconfigured' };
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyCoachAccessCode(candidate: string): boolean {
  const envCodes = getEnvCoachCodes();
  if (envCodes.length > 0) {
    let matched = false;
    for (const validCode of envCodes) {
      if (safeCompareStrings(candidate, validCode)) {
        matched = true;
      }
    }
    return matched;
  }

  if (bootstrappedHash) {
    const derived = crypto.scryptSync(candidate, bootstrappedHash.salt, 64);
    return crypto.timingSafeEqual(derived, bootstrappedHash.hash);
  }

  return false;
}

function createCoachVerificationToken(): string {
  const issuedAt = Date.now();
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${issuedAt}.${nonce}`;
  const sig = crypto.createHmac('sha256', SESSION_HMAC_KEY).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

const app = express();
app.use(express.json({ limit: '128kb' }));

// Simple per-IP rate limiter for coach code endpoints
const verifyAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = verifyAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    verifyAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 15) {
    return false;
  }
  entry.count += 1;
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/coach/config-status', (_req, res) => {
  res.json(getCoachConfigStatus());
});

// One-time bootstrap route when COACH_ACCESS_CODE secret has not been set in Settings > Secrets yet
app.post('/api/coach/bootstrap-code', (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'Too many requests. Please wait one minute.' });
    return;
  }

  const status = getCoachConfigStatus();
  if (status.configured) {
    res.status(409).json({
      error: 'A coach access code is already configured on the server.',
    });
    return;
  }

  const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!COACH_CODE_FORMAT.test(rawCode)) {
    res.status(400).json({
      error: 'Code must match name_yearofjoining@nameofthegym (lowercase letters/numbers, no spaces, 4-digit year).',
    });
    return;
  }

  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(rawCode, salt, 64);
  bootstrappedHash = { salt, hash };

  res.json({
    configured: true,
    source: 'bootstrap',
    coachToken: createCoachVerificationToken(),
  });
});

app.post('/api/coach/verify-code', (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      valid: false,
      error: 'Too many verification attempts. Please wait one minute and try again.',
    });
    return;
  }

  const status = getCoachConfigStatus();
  if (!status.configured) {
    res.status(503).json({
      valid: false,
      unconfigured: true,
      error: 'Coach access code is not configured yet. Set COACH_ACCESS_CODE in Settings > Secrets or complete first-run setup.',
    });
    return;
  }

  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!code) {
    res.status(400).json({ valid: false, error: 'Coach access code is required.' });
    return;
  }

  if (!COACH_CODE_FORMAT.test(code)) {
    res.status(400).json({
      valid: false,
      error: 'Use lowercase format without spaces: name_yearofjoining@nameofthegym',
    });
    return;
  }

  if (!verifyCoachAccessCode(code)) {
    res.status(403).json({
      valid: false,
      error: 'Invalid coach access code. Please check the code issued by your gym.',
    });
    return;
  }

  res.json({
    valid: true,
    coachToken: createCoachVerificationToken(),
  });
});

app.post('/api/gemini/parse-log', async (req, res) => {
  const sentence = typeof req.body?.sentence === 'string' ? req.body.sentence.trim() : '';
  const customHabitName =
    typeof req.body?.customHabitName === 'string' ? req.body.customHabitName.trim().slice(0, 40) : '';

  if (!sentence || sentence.length > 500) {
    res.status(400).json({ error: 'Please enter a valid daily log sentence (1–500 characters).' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Please use Manual Quick Entry below.',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const customHabitInstruction = customHabitName
      ? `- customHabit (boolean or null): Whether the user completed their custom habit "${customHabitName}".`
      : `- customHabit (boolean or null): Whether the user mentioned typing class, extra study/skill habit, or custom daily habit.`;

    const prompt = `Extract daily fitness and habit tracking metrics from this user sentence.
Only set a field if the user explicitly mentions or clearly implies it; otherwise omit or leave null.

User input: "${sentence}"

Field guidance:
- proteinG (number): Total protein intake in grams (0 to 600).
- gym (boolean): True if they went to the gym / lifted weights / did legs, push, pull, upper, lower, workout. False if they explicitly skipped gym.
- cardio (boolean): True if they did cardio (treadmill, running, cycling, incline walk, HIIT, swimming, etc.). False if explicitly skipped.
${customHabitInstruction}
- impulseControl (boolean): True if impulse control / diet discipline / no junk / clean eating succeeded ("impulse control yes", "stayed disciplined"). False if they broke impulse control / cheated.
- sleepHrs (number): Sleep duration in hours (0 to 24), e.g., 8.5.
- bodyWeightKg (number): Body weight in kg (25 to 350). Convert lbs to kg if user writes lbs.
- notes (string): Concise summary of extra workout details mentioned (e.g., "Legs session, 25m treadmill"). Keep under 160 characters.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            proteinG: { type: Type.NUMBER, nullable: true },
            gym: { type: Type.BOOLEAN, nullable: true },
            cardio: { type: Type.BOOLEAN, nullable: true },
            customHabit: { type: Type.BOOLEAN, nullable: true },
            impulseControl: { type: Type.BOOLEAN, nullable: true },
            sleepHrs: { type: Type.NUMBER, nullable: true },
            bodyWeightKg: { type: Type.NUMBER, nullable: true },
            notes: { type: Type.STRING, nullable: true },
          },
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw);

    res.json({
      proteinG:
        typeof parsed.proteinG === 'number' && parsed.proteinG >= 0 && parsed.proteinG <= 600
          ? Math.round(parsed.proteinG)
          : null,
      gym: typeof parsed.gym === 'boolean' ? parsed.gym : null,
      cardio: typeof parsed.cardio === 'boolean' ? parsed.cardio : null,
      customHabit: typeof parsed.customHabit === 'boolean' ? parsed.customHabit : null,
      impulseControl: typeof parsed.impulseControl === 'boolean' ? parsed.impulseControl : null,
      sleepHrs:
        typeof parsed.sleepHrs === 'number' && parsed.sleepHrs >= 0 && parsed.sleepHrs <= 24
          ? Math.round(parsed.sleepHrs * 10) / 10
          : null,
      bodyWeightKg:
        typeof parsed.bodyWeightKg === 'number' && parsed.bodyWeightKg >= 25 && parsed.bodyWeightKg <= 350
          ? Math.round(parsed.bodyWeightKg * 10) / 10
          : null,
      notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 200) : null,
    });
  } catch (err) {
    console.error('Gemini parse-log error:', err);
    res.status(502).json({
      error: 'Could not parse your sentence with Gemini right now. Please try again or use Manual Quick Entry.',
    });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Surj Gym Fitness server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
