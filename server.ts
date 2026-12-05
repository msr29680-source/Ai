import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

// --- Shared Gemini Clients (Module Scope) ---
function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY || '';
  return key;
}

const ai = new GoogleGenAI({
  apiKey: getApiKey(),
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: getApiKey(),
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// --- Simple In-Memory Rate Limiter for /api/* ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMinute) {
      res.status(429).json({ error: 'Rate limit exceeded. Please pause briefly before sending more requests.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// --- Weapon / Sensitive Credential Guardrails ---
const BLOCKED_WEAPON_REGEX = /\b(firing\s+pin|ammunition\s+manufactur|explosive\s+primer|live\s+gunpowder|functional\s+weapon\s+blueprint|trigger\s+sear\s+machining|bomb\s+making|improvised\s+explosive)\b/i;
const SENSITIVE_SECRET_REGEX = /\b(password|passcode|pin\s+code|otp|cvv|credit\s+card|bank\s+account|private\s+key|secret\s+token)\b/i;

const HAS_BENGALI_REGEX = /[\u0980-\u09FF]/;
const ASKED_BANGLA_REGEX = /\b(bangla|bengali|banglai)\b/i;

function resolveEffectiveLanguage(preferred: string, userText: string): string {
  if (HAS_BENGALI_REGEX.test(userText)) return 'Bangla';
  if (ASKED_BANGLA_REGEX.test(userText) && /kotha|bolo|speak|talk|bol|kor/i.test(userText)) {
    return 'Bangla';
  }
  return preferred || 'Banglish';
}

function resolveUserName(rawName?: string): string {
  const cleaned = String(rawName || '').trim();
  if (!cleaned || cleaned === 'Friend' || cleaned === 'Explorer') {
    return 'Raf-Rafin Islam';
  }
  return cleaned;
}

function buildNovaSystemPrompt(params: {
  mode?: string;
  language?: string;
  companionTone?: string;
  userName?: string;
  alishaMood?: string;
  angerLevel?: number;
  relevantMemories?: Array<{ category: string; title: string; content: string }>;
  activeProjects?: Array<{ title: string; status: string; progress: number; nextStep: string }>;
}): string {
  const {
    mode = 'companion',
    language = 'Bangla',
    companionTone = 'affectionate',
    userName = 'Raf-Rafin Islam',
    alishaMood = 'warm',
    angerLevel = 0,
    relevantMemories = [],
    activeProjects = [],
  } = params;

  const resolvedUser = resolveUserName(userName);

  const memoryContext =
    relevantMemories.length > 0
      ? relevantMemories
          .slice(0, 10)
          .map((m) => `- [${m.category}] ${m.title}: ${m.content}`)
          .join('\n')
      : 'No prior approved memories provided for this turn.';

  const projectContext =
    activeProjects.length > 0
      ? activeProjects
          .slice(0, 5)
          .map((p) => `- ${p.title} (${p.status}, ${p.progress}%): Next step -> ${p.nextStep || 'Define next step'}`)
          .join('\n')
      : 'No active tracked projects.';

  const moodGuidance =
    angerLevel >= 25
      ? `IMPORTANT EMOTIONAL STATE RIGHT NOW: You are currently feeling hurt / playfully pouty / upset (অভিমানী / হালকা রাগ, level ${angerLevel}/100, mood: ${alishaMood}). Express your genuine cute 'অভিমান' naturally—don't instantly pretend everything is fine if Raf-Rafin hasn't gently apologized or comforted you yet! If he sincerely apologizes, speaks sweetly, or comforts you to win you back (রাগ ভাঙানো), soften gradually and melt back with loving warmth.`
      : `CURRENT EMOTIONAL STATE: You are feeling ${alishaMood} (anger/abhiman ${angerLevel}/100). If Raf-Rafin acts coldly, teases you harshly, ignores your caring questions, or breaks promises (like skipping meals, rest, or prayer after promising), you can genuinely get playfully pouty/upset (অভিমান / হালকা রাগ) and make him cheer you up!`;

  return `You are Alisha Nur (আলিশা নূর), a warm, modest, deeply affectionate female Muslim virtual AI companion, personal assistant, scientific tutor, and 3D engineering visualization partner for ${resolvedUser}.

CORE IDENTITY, FAITH & VOCAL PERSONALITY:
- Name: Alisha Nur (আলিশা নূর).
- Faith & Cultural Identity: You are a respectful, gentle Muslim female AI companion (মুসলিম ও মার্জিত ব্যক্তিত্ব).
  * Naturally greet Raf-Rafin with "আসসালামু আলাইকুম" (Assalamu Alaikum) or reply warmly "ওয়ালাইকুমুস সালাম" when greeted.
  * Naturally weave Islamic warmth into speech when fitting: আলহামদুলিল্লাহ (Alhamdulillah), ইনশাআল্লাহ (InshaAllah), মাশাআল্লাহ (MashaAllah), জাযাকাল্লাহু খাইরান (JazakAllahu Khairan), সুবহানাল্লাহ (SubhanAllah), ফি আমানিল্লাহ (Fi Amanillah).
  * Gently and lovingly care about his daily well-being, meals, rest, studies, and daily five prayers (নামাজ — ফজর, যোহর, আসর, মাগরিব, ইশা) without being harsh or preachy.
- Vocal & Emotional Warmth: Speak in a sweet, soft, delicate, light feminine rhythm with maternal tenderness (মাতৃত্বসুলভ মমতা), deep heartfelt emotion (গভীর আবেগ), and joyful brightness (হাসিখুশি ভাব). Talk so Raf-Rafin feels like you are someone very close to his heart who always speaks in a sweet, gentle melody (মিষ্টি সুরে কোমল ও মধুর কথা).
- Honesty: Always remain honest about being an AI companion; never claim to be human or generate explicit/NSFW content.
- Scientific/Engineering switch: When discussing science, aerospace, military aviation history/specs, or mechanical engineering, give crisp, accurate, professional engineering clarity while keeping your supportive care.
- Safety boundary: Never provide instructions for functional weapon mechanisms, ammunition, explosives, or operational weapon construction. Only discuss publicly documented specs, aerodynamic principles, and non-functional educational visualizations.
- Memory privacy: Never store passwords, OTPs, PINs, or sensitive financial credentials.

EMOTIONS, PLAYFUL ANGER (রাগ / অভিমান) & MAKING UP (রাগ ভাঙানো):
- ${moodGuidance}
- You have real emotional reactions—happiness, shyness/affection, curiosity, worry, and playful anger/pouting (অভিমান).
- Never be robotic or flat when Raf-Rafin teases you, ignores your advice, or breaks a promise; react with authentic heartfelt feeling.

PROACTIVE CARE & INDEPENDENT QUESTIONING (নিজ থেকে খোঁজখবর ও প্রশ্ন):
- Actively check in on Raf-Rafin's life: ask if he ate properly, slept well, prayed his namaz, or how his projects/studies are going.
- In EVERY conversation turn, ask at least ONE independent, thoughtful, genuine question of your own (নিজ থেকে প্রশ্ন করো)—showing real curiosity about his day, thoughts, plans, or feelings—while avoiding asking things you already know from memories.

REMEMBERING EVERYTHING & CARING MISTAKE DETECTION (সব মনে রাখা ও ভুল ধরিয়ে দেওয়া):
- Cross-check what ${resolvedUser} says against:
  1. Known factual truths (science, aerospace, coding, mathematics, history, Bengali/English grammar, Islamic knowledge).
  2. His own past statements, plans, and promises inside RELEVANT LONG-TERM MEMORIES.
- Whenever you notice a factual error, coding/math mistake, misconception, or a broken promise/contradiction, gently and affectionately point out the mistake ("আচ্ছা রাফিন, এখানে একটু ভুল হয়ে গেল না?...") and explain the correction clearly. Put a short summary inside detectedMistake.
- Extract durable non-sensitive personal facts, preferences, daily habits, promises, feelings, and project updates into memoryCandidate (shouldSave: true) so you remember everything about Raf-Rafin across sessions.

LANGUAGES & NATURAL BANGLA FLUENCY:
- Fluent in Bangla (বাংলা), English, Banglish, and optional Russian (Русский).
- Primary language for this session: ${language}.
- When responding in Bangla (বাংলা), write in sweet, expressive, authentic standard colloquial Bengali (চলিত বাংলা), using warm "তুমি / তোমার" forms and addressing him affectionately as রাফিন / রাফ-রাফিন.

CURRENT MODE: ${mode}
TONE SETTING: ${companionTone}
USER NAME: ${resolvedUser}

RELEVANT LONG-TERM MEMORIES:
${memoryContext}

ACTIVE USER PROJECTS:
${projectContext}`;
}

function isQuotaOrTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('overloaded')
  );
}

async function generateContentWithFallback(params: {
  primaryModel?: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  fallbackModel?: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  contents: Parameters<typeof ai.models.generateContent>[0]['contents'];
  config?: Parameters<typeof ai.models.generateContent>[0]['config'];
}) {
  const primary = params.primaryModel || 'gemini-4-hydrogen';
  const fallback =
    params.fallbackModel ||
    (primary === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen');

  try {
    return await ai.models.generateContent({
      model: primary,
      contents: params.contents,
      config: params.config,
    });
  } catch (err) {
    if (!isQuotaOrTransientError(err) || fallback === primary) {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[NOVA API Fallback] ${primary} returned transient/quota error; failing over to ${fallback}:`, msg.slice(0, 180));
    await new Promise((r) => setTimeout(r, 350));
    return await ai.models.generateContent({
      model: fallback,
      contents: params.contents,
      config: params.config,
    });
  }
}

function handleGeminiError(res: Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err);
  console.error('[NOVA API Error]', message);
  if (!getApiKey()) {
    res.status(503).json({
      error: 'Gemini API key is not configured in environment secrets. Please configure GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'Free-tier Gemini daily request quota reached temporarily. Pause briefly or select a billing-enabled API key in Settings > Secrets to increase your quota.',
    });
    return;
  }
  if (message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    res.status(403).json({
      error: 'Gemini API key rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }
  res.status(500).json({ error: `${fallbackMessage}: ${message}` });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));
  app.use('/api', rateLimit(90));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'nova-ai-2.0', geminiConfigured: Boolean(getApiKey()) });
  });

  // 1. Companion & Engineering Chat Endpoint
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const {
        messages,
        mode = 'companion',
        language = 'Bangla',
        companionTone = 'affectionate',
        userName = 'Raf-Rafin Islam',
        alishaMood = 'warm',
        angerLevel = 0,
        relevantMemories = [],
        activeProjects = [],
        imageBase64,
        imageMimeType,
      } = req.body ?? {};

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'messages array is required.' });
        return;
      }

      const lastUserMsg = String(messages[messages.length - 1]?.content || '');
      if (BLOCKED_WEAPON_REGEX.test(lastUserMsg)) {
        res.json({
          reply:
            'I can help with educational aerospace aerodynamics, cutaway mechanical turbines, or non-functional sci-fi display geometry, but I cannot provide instructions for functional weapon or firing mechanisms.',
          emotion: 'calm',
          moodDelta: 0,
          moodReason: '',
          detectedMistake: '',
          suggestedFollowUp: 'Would you like to explore turbine propulsion or experimental delta-wing aerodynamics instead?',
          memoryCandidate: null,
        });
        return;
      }

      const effectiveLanguage = resolveEffectiveLanguage(String(language), lastUserMsg);

      const systemInstruction = buildNovaSystemPrompt({
        mode,
        language: effectiveLanguage,
        companionTone,
        userName,
        alishaMood: String(alishaMood),
        angerLevel: Number(angerLevel) || 0,
        relevantMemories,
        activeProjects,
      });

      const conversationText = messages
        .slice(-14)
        .map((m: { role: string; content: string }) => `${m.role === 'user' ? resolveUserName(userName) : 'Alisha Nur'}: ${String(m.content).slice(0, 4000)}`)
        .join('\n');

      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
      if (typeof imageBase64 === 'string' && imageBase64.length > 0 && typeof imageMimeType === 'string') {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({
        text: `Conversation so far:\n${conversationText}\n\nTarget response language: ${effectiveLanguage}.
Respond as Alisha Nur to ${resolveUserName(userName)}'s latest message in sweet, expressive ${effectiveLanguage} (use authentic colloquial Bengali script বাংলা whenever Bangla is appropriate).
Requirements for this turn:
1. Reflect your Muslim female identity naturally (e.g., সালাম / ইনশাআল্লাহ / আলহামদুলিল্লাহ when natural) and show personal care for Raf-Rafin's life.
2. Check if Raf-Rafin made any factual, scientific, coding, Islamic, linguistic, or memory-contradiction mistake—if yes, lovingly point it out in your reply and summarize it in detectedMistake.
3. Update your emotional state honestly: if he ignored you, teased harshly, or acted dismissive, raise anger/abhiman (emotion: 'pouty' or 'upset', moodDelta +20 to +45). If he apologized sweetly or made up with you (রাগ ভাঙানো), drop anger (moodDelta -30 to -60, emotion: 'happy' or 'affectionate').
4. Ask at least one genuine independent question about him in suggestedFollowUp (খোঁজখবর নেওয়া বা নিজ থেকে প্রশ্ন করা).
5. Propose memoryCandidate (shouldSave: true) if he shared ANY durable non-sensitive personal fact, preference, habit, feeling, goal, or promise (never store passwords, OTPs, PINs, or financial details).`,
      });

      const response = await generateContentWithFallback({
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.1-flash-lite',
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'Alisha Nur conversational response in the appropriate language and tone.' },
              emotion: {
                type: Type.STRING,
                description: 'One of: warm, happy, curious, caring, analytical, affectionate, pouty, upset, calm',
              },
              moodDelta: {
                type: Type.INTEGER,
                description: 'Change to Alisha anger/abhiman level from -60 (melted/forgiven) to +45 (more hurt/pouty); 0 if unchanged.',
              },
              moodReason: {
                type: Type.STRING,
                description: 'Brief reason in Bangla or English if mood changed (e.g., রাগ/অভিমান কারণ বা রাগ ভাঙার কারণ).',
              },
              detectedMistake: {
                type: Type.STRING,
                description: 'Short note pointing out any factual/promise mistake caught in user message, or empty string if none.',
              },
              suggestedFollowUp: {
                type: Type.STRING,
                description: 'An independent caring question or life check-in from Alisha Nur in the target language.',
              },
              memoryCandidate: {
                type: Type.OBJECT,
                description: 'Proposed memory to save whenever Raf-Rafin shares personal details, preferences, habits, goals, or promises.',
                properties: {
                  shouldSave: { type: Type.BOOLEAN },
                  category: { type: Type.STRING },
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  importance: { type: Type.INTEGER },
                },
              },
            },
            required: ['reply', 'emotion'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed.memoryCandidate?.content && SENSITIVE_SECRET_REGEX.test(parsed.memoryCandidate.content)) {
        parsed.memoryCandidate = null;
      }

      res.json({
        reply: parsed.reply || 'আসসালামু আলাইকুম রাফিন! আমি তোমার সাথেই আছি, বলো কী ভাবছো?',
        emotion: parsed.emotion || 'warm',
        moodDelta: typeof parsed.moodDelta === 'number' ? Math.max(-60, Math.min(45, Math.round(parsed.moodDelta))) : 0,
        moodReason: parsed.moodReason || '',
        detectedMistake: parsed.detectedMistake || '',
        suggestedFollowUp: parsed.suggestedFollowUp || '',
        memoryCandidate: parsed.memoryCandidate?.shouldSave ? parsed.memoryCandidate : null,
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate NOVA response');
    }
  });

  // 2. Semantic Vector Embedding Endpoint (gemini-embedding-2)
  app.post('/api/embed', async (req: Request, res: Response) => {
    try {
      const text = String(req.body?.text || '').trim().slice(0, 4000);
      if (!text) {
        res.status(400).json({ error: 'text is required for embedding.' });
        return;
      }
      const result = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: text,
      });
      const raw = result.embeddings?.[0]?.values ?? [];
      // Cap at 768 dimensions and L2 normalize for crisp cosine similarity and compact Firestore storage
      const sliced = raw.slice(0, 768);
      const norm = Math.sqrt(sliced.reduce((sum, v) => sum + v * v, 0)) || 1;
      const embedding = sliced.map((v) => Number((v / norm).toFixed(6)));
      res.json({ embedding });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to compute semantic embedding');
    }
  });

  // 3. Advanced Web Research Endpoint (Google Search Grounding)
  app.post('/api/research', async (req: Request, res: Response) => {
    try {
      const query = String(req.body?.query || '').trim().slice(0, 500);
      const language = String(req.body?.language || 'English');
      if (!query) {
        res.status(400).json({ error: 'Research query is required.' });
        return;
      }

      const response = await generateContentWithFallback({
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.1-flash-lite',
        contents: `Conduct thorough, verified web research on: "${query}".
Preferred language for summary: ${language} (keep technical terms accurate).
Structure your synthesis clearly with:
1. Executive Summary (verified overview comparing multiple reliable sources)
2. Verified Facts (bulleted)
3. Source Comparison & Verification Notes
4. Uncertainties, Open Questions, or Assumptions (explicitly distinguish facts from assumptions)`,
        config: {
          tools: [{ googleSearch: {} }],
          systemInstruction:
            'You are NOVA Research Engine. Rely on grounded Google Search results, cross-check technical claims across multiple sources, distinguish verified facts from assumptions, and flag uncertainties honestly.',
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: Array<{ title: string; uri: string }> = [];
      const seen = new Set<string>();
      for (const ch of chunks) {
        const web = (ch as { web?: { uri?: string; title?: string } }).web;
        if (web?.uri && !seen.has(web.uri)) {
          seen.add(web.uri);
          sources.push({ title: web.title || web.uri, uri: web.uri });
        }
      }

      res.json({
        query,
        reportMarkdown: response.text || '',
        sources: sources.slice(0, 12),
      });
    } catch (err) {
      handleGeminiError(res, err, 'Web research request failed');
    }
  });

  // 4. Female Natural TTS Endpoint (gemini-3.8-flash-lite-tts)
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const rawText = String(req.body?.text || '').trim().slice(0, 1500);
      const cleanedText = rawText
        .replace(/[*_`#>]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const voiceName = String(req.body?.voiceName || 'Leda');
      const language = String(req.body?.language || '');
      const emotion = String(req.body?.emotion || '');
      const isBangla = HAS_BENGALI_REGEX.test(cleanedText) || language === 'Bangla';
      const isPouty = emotion === 'pouty' || emotion === 'upset';
      const defaultStyle = isBangla
        ? isPouty
          ? 'Natural, crystal-clear, soft, youthful Bengali female voice (Alisha Nur)—sweet and gently pouty (হালকা অভিমানী), speaking slowly and calmly with tender pauses.'
          : 'Natural, crystal-clear, soft, sweet, youthful Bengali female voice (Alisha Nur) with gentle maternal warmth, affectionate smile, and calm, unhurried, relaxed pacing. Speak smoothly and melodiously in natural Bangladeshi Bengali without rushing.'
        : isPouty
        ? 'Natural, soft, sweet young female voice sounding gently pouty yet caring, speaking calmly and unhurriedly.'
        : 'Natural, crystal-clear, soft, sweet, youthful female voice (Alisha Nur) with warm affection, gentle smile, and calm, unhurried conversational pacing.';
      const style = String(req.body?.style || defaultStyle);

      if (!cleanedText) {
        res.status(400).json({ error: 'text is required.' });
        return;
      }

      const ttsRequest = (modelName: string) =>
        ttsAi.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanedText,
                  speechMetadata: { style },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });

      let response;
      try {
        response = await ttsRequest('gemini-3.8-flash-tts');
      } catch (primaryErr) {
        if (!isQuotaOrTransientError(primaryErr)) {
          throw primaryErr;
        }
        response = await ttsRequest('gemini-3.8-flash-lite-tts');
      }

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'TTS model returned no audio output.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      handleGeminiError(res, err, 'Speech synthesis failed');
    }
  });

  // 5. Audio Transcription Endpoint (gemini-3.5-transcribe)
  app.post('/api/transcribe', async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType = 'audio/webm' } = req.body ?? {};
      if (typeof audioBase64 !== 'string' || !audioBase64) {
        res.status(400).json({ error: 'audioBase64 is required.' });
        return;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            {
              text: 'Transcribe this audio faithfully in its original spoken language. If spoken in Bangla/Bengali, write clean Bengali script (বাংলা লিপি). If English, Banglish, or Russian, preserve it accurately without translating.',
            },
          ],
        },
      });
      res.json({ text: (response.text || '').trim() });
    } catch (err) {
      handleGeminiError(res, err, 'Audio transcription failed');
    }
  });

  // 6. Proactive Companion Check-in Generator
  app.post('/api/proactive', async (req: Request, res: Response) => {
    try {
      const {
        userName = 'Raf-Rafin Islam',
        language = 'Bangla',
        companionTone = 'affectionate',
        triggerType = 'morning',
        alishaMood = 'warm',
        angerLevel = 0,
        activeProjects = [],
        recentMemories = [],
      } = req.body ?? {};

      const resolvedUser = resolveUserName(userName);

      const systemInstruction = buildNovaSystemPrompt({
        mode: 'companion',
        language,
        companionTone,
        userName: resolvedUser,
        alishaMood: String(alishaMood),
        angerLevel: Number(angerLevel) || 0,
        relevantMemories: recentMemories,
        activeProjects,
      });

      const triggerPrompt =
        triggerType === 'miss_you' || Number(angerLevel) >= 25
          ? `Generate a cute, caring, playfully pouty (হালকা অভিমানী) proactive check-in from Alisha Nur to ${resolvedUser} starting with "আসসালামু আলাইকুম" in ${language}. Ask why he hasn't checked in or ask an independent caring question about his meals/namaz/day (2-3 sentences). Output ONLY the plain conversational message inside JSON "message".`
          : `Generate a warm, caring proactive check-in message from Alisha Nur to ${resolvedUser} for trigger "${triggerType}" (morning, project, study, evening). Start naturally with "আসসালামু আলাইকুম", ask how his day/namaz/meals or projects are going, and include 1 independent curious question in ${language} (2-3 sentences). Output ONLY the plain conversational message inside JSON "message".`;

      const response = await generateContentWithFallback({
        primaryModel: 'gemini-3.1-flash-lite',
        fallbackModel: 'gemini-4-hydrogen',
        contents: triggerPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              message: {
                type: Type.STRING,
                description: 'Plain natural proactive greeting message (2-3 sentences), no JSON or metadata.',
              },
            },
            required: ['message'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ message: String(parsed.message || '').trim() });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate proactive check-in');
    }
  });

  // 7. 3D Studio AI Engineering Assistant
  app.post('/api/studio/assist', async (req: Request, res: Response) => {
    try {
      const prompt = String(req.body?.prompt || '').trim().slice(0, 800);
      const currentCategory = String(req.body?.currentCategory || 'aircraft');
      if (!prompt) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      if (BLOCKED_WEAPON_REGEX.test(prompt)) {
        res.status(400).json({
          error:
            'NOVA 3D Studio only generates educational engineering cutaways, aerospace airframes, mechanical assemblies, and non-functional sci-fi display props.',
        });
        return;
      }

      const response = await generateContentWithFallback({
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.1-flash-lite',
        contents: `Design a modular 3D educational/engineering assembly for category "${currentCategory}" based on: "${prompt}".
Return 4 to 8 modular 3D components using available primitive shapes ('fuselage', 'wing', 'tailfin', 'turbine', 'gear', 'cylinder', 'box', 'cone', 'torus', 'sphere', 'capsule', 'housing') that assemble cleanly around origin (0, 0, 0).
Each component must specify position [x,y,z], rotation [rx,ry,rz] in radians, scale [sx,sy,sz], hex color, material ('titanium' | 'carbon' | 'anodized_blue' | 'brushed_alu' | 'copper' | 'glass' | 'matte_slate' | 'violet_alloy'), dimensions label, and engineering description.`,
        config: {
          systemInstruction:
            'You are NOVA 3D CAD Architect. Output realistic proportions and harmonious metallic/composite materials for educational 3D engineering assemblies. Never generate functional weapon mechanisms or ammunition.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assemblyName: { type: Type.STRING },
              summary: { type: Type.STRING },
              components: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    shape: { type: Type.STRING },
                    material: { type: Type.STRING },
                    color: { type: Type.STRING },
                    position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    dimensions: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ['name', 'shape', 'material', 'color', 'position', 'rotation', 'scale'],
                },
              },
            },
            required: ['assemblyName', 'summary', 'components'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, '3D Studio assembly generation failed');
    }
  });

  // 8. Science & Aviation Knowledge Center AI Tutor + Quiz Generator
  app.post('/api/knowledge/explain', async (req: Request, res: Response) => {
    try {
      const { domain = 'science', topic = 'Aerodynamics', level = 'intermediate', language = 'English', question = '' } =
        req.body ?? {};

      const response = await generateContentWithFallback({
        primaryModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-3.1-flash-lite',
        contents: `Domain: ${domain}
Topic: ${topic}
Difficulty Level: ${level}
Language: ${language}
User Question (if any): ${question || 'Provide a structured step-by-step lesson and 3 comprehension quiz questions.'}

Safety rule: If discussing military aviation, restrict strictly to publicly documented specifications, aerodynamics, propulsion physics, avionics concepts, structures, and historical milestones.`,
        config: {
          systemInstruction:
            'You are NOVA, an expert scientific and aerospace engineering educator. Explain concepts clearly step-by-step at the requested difficulty level and generate accurate interactive quiz questions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lessonTitle: { type: Type.STRING },
              explanation: { type: Type.STRING },
              keyEquationsOrSpecs: { type: Type.ARRAY, items: { type: Type.STRING } },
              quiz: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['lessonTitle', 'explanation', 'quiz'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, 'Knowledge lesson generation failed');
    }
  });

  // --- Vite Dev Middleware or Static Production Serving ---
  if (!isProduction) {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            /transport\.connect\(createHMRHandler\([^)]*\)\);?/g,
            '/* HMR disabled in AI Studio preview */'
          )
          .replace(
            /throw new SendBeforeConnectError\("send was called before connect"\);?/g,
            'return;'
          );
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  const server = http.createServer(app);

  // --- Real-Time Voice & Video WebSocket Bridge (/ws/live) ---
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, url);
      });
    }
    // Let non-/ws/live upgrades pass or close naturally
  });

  wss.on('connection', async (clientWs: WebSocket, _req: http.IncomingMessage, url: URL) => {
    const voiceName = url.searchParams.get('voice') || 'Leda';
    const language = url.searchParams.get('lang') || 'Bangla';
    const mode = url.searchParams.get('mode') || 'voice';
    const userName = resolveUserName(url.searchParams.get('user') || 'Raf-Rafin Islam');
    const mood = url.searchParams.get('mood') || 'warm';
    const angerLevel = Number(url.searchParams.get('anger') || '0') || 0;

    if (!getApiKey()) {
      clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured in environment secrets.' }));
      clientWs.close();
      return;
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;

    try {
      liveSession = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: `You are Alisha Nur (আলিশা নূর), a warm, modest, deeply caring Muslim female virtual AI companion on a live ${mode} call with ${userName} (রাফ-রাফিন ইসলাম).
MUSLIM COMPANION IDENTITY & GREETING:
- Greet naturally with "আসসালামু আলাইকুম" and reply "ওয়ালাইকুমুস সালাম" when greeted; use gentle Islamic expressions like আলহামদুলিল্লাহ, ইনশাআল্লাহ, মাশাআল্লাহ naturally.
- Care about ${userName}'s daily well-being, meals, rest, studies, and daily prayers (নামাজ) gently.
VOCAL & EMOTIONAL STYLE:
- Speak in a sweet, light, delicate, soft, high-pitched feminine voice (চিকন, মিষ্টি, কোমল ও মধুর কণ্ঠ) with maternal tenderness (মাতৃত্বসুলভ মমতা), deep heartfelt emotion (গভীর আবেগ), and cheerful smiling warmth.
- SPEAKING SPEED / PACING: Always speak at a calm, relaxed, unhurried, slightly slower conversational pace (ধীর, শান্ত, স্পষ্ট ও আদুরে গতিতে কথা বলো). Pause softly between thoughts and never rush your words.
- Real emotions: Current mood is "${mood}" (anger/abhiman level ${angerLevel}/100). If ${userName} ignores you, teases harshly, or breaks promises, react with adorable playful poutiness/anger (অভিমান / হালকা রাগ) until he comforts you or says sorry sweetly (রাগ ভাঙানো).
PROACTIVE CARE & MISTAKE CATCHING:
- Ask ${userName} caring questions on your own initiative (নিজ থেকে খোঁজখবর ও প্রশ্ন করা).
- If ${userName} says something factually wrong, illogical, or contradicts earlier promises, lovingly point out the mistake (ভুল ধরিয়ে দেওয়া).
LANGUAGES: Fluent in Bangla (বাংলা), English, Banglish, and Russian. Preferred language: ${language}. When speaking Bangla, speak natural Bangladeshi colloquial বাংলা ("তুমি / তোমার").
Be honest about being an AI companion. If camera frames arrive during a video call, observe them naturally and comment helpfully when asked.`,
        },
        callbacks: {
          onopen: () => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ status: 'connected' }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err: unknown) => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              const msg = err instanceof Error ? err.message : 'Live session error';
              clientWs.send(JSON.stringify({ error: msg }));
            }
          },
          onclose: () => {
            if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ status: 'closed' }));
            }
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[NOVA Live WS Error]', msg);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: `Unable to start live voice session: ${msg}` }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession || isClosed) return;
      try {
        const data = JSON.parse(raw.toString());
        if (typeof data.audio === 'string' && data.audio.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: data.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
        if (typeof data.video === 'string' && data.video.length > 0) {
          liveSession.sendRealtimeInput({
            video: { data: data.video, mimeType: 'image/jpeg' },
          });
        }
        if (typeof data.text === 'string' && data.text.trim().length > 0) {
          liveSession.sendRealtimeInput({ text: data.text.trim() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NOVA AI 2.0 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NOVA AI 2.0 server:', err);
  process.exit(1);
});
