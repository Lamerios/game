/// <reference types="node" />
/**
 * Generates voice-over mp3 via Yandex SpeechKit (SDD 6).
 *
 *   YANDEX_SPEECHKIT_API_KEY=… npm run tts            # generate new / changed clips
 *   npm run tts -- --dry-run                          # what would be generated, no key needed
 *   YANDEX_SPEECHKIT_API_KEY=… npm run tts -- --samples sofia,vera,denis,irina
 *                                                     # one sample per voice → audio-samples/
 *
 * Clips come from content/phrases.json (+ every note text and puzzle word). Each clip is
 * public/audio/<id>.mp3; public/audio/manifest.json keeps a hash of its text and
 * voice settings, so unchanged clips are never re-synthesised (and never re-billed).
 *
 * Story lines ("rumb.…", "blot.…") use their speaker's voice from content/phrases.json
 * "speakers"; everything else uses the default below.
 *
 * English words ("en.…", Snake game) are not SpeechKit: its only English voice
 * sounded wrong. They come from Kokoro, an open neural TTS (Apache-2.0), run by
 * tools/kokoro_tts.py (Python 3.10–3.12: `pip install kokoro soundfile`, plus
 * espeak-ng and ffmpeg). KOKORO_PYTHON picks the interpreter (default python3).
 * `--needs` prints how many clips each engine has to make, for the workflow.
 * LiveTTS profiles are fixed in content/phrases.json. TTS_MAX_UNITS caps API attempts.
 * The key is read from the environment only and never printed.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allClips, ENGLISH_VOICE, SPEAKERS, speakerOf } from '../src/core/phrases';
import { allNoteTexts } from '../src/games/note/generator';
import { allPuzzleTexts } from '../src/games/puzzle/generator';
import { SECRET_WORD } from '../src/story/script';
import { allWholeClips } from './whole_clips';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'audio');
const MANIFEST = join(OUT, 'manifest.json');
const ENDPOINT = 'https://tts.api.cloud.yandex.net/tts/v3/utteranceSynthesis';
const CONCURRENCY = 5;
const MAX_UNITS = Number(process.env.TTS_MAX_UNITS ?? '2000');
let spentUnits = 0;
const units = (text: string) => Math.max(1, Math.ceil(text.length / 250));

interface VoiceSettings {
  voice: string;
  emotion: string;
  speed: string;
  /** SpeechKit language; ru-RU when absent. */
  lang?: string;
  model?: 'livetts';
}

interface Manifest {
  voice: VoiceSettings;
  clips: Record<string, string>;
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const samplesArg = args.indexOf('--samples');
const needsOnly = args.includes('--needs');

const settings: VoiceSettings = {
  voice: 'irina',
  emotion: 'narrator',
  speed: '0.95',
  model: 'livetts',
};

// The language joins the hash only when it is not Russian, so existing clips keep their hashes.
const hashOf = (text: string, s: VoiceSettings) =>
  createHash('sha1')
    .update(JSON.stringify(s.model ? [text, s.model, s.voice, s.emotion, s.speed, 'mp3-lufs-v1'] : s.lang && s.lang !== 'ru-RU' ? [text, s.voice, s.emotion, s.speed, s.lang] : [text, s.voice, s.emotion, s.speed]))
    .digest('hex')
    .slice(0, 12);

function apiKey(): string {
  const key = process.env.YANDEX_SPEECHKIT_API_KEY;
  if (!key) {
    console.error('YANDEX_SPEECHKIT_API_KEY is not set.');
    process.exit(1);
  }
  return key;
}

async function synthesize(text: string, s: VoiceSettings, key: string): Promise<Buffer> {
  const body = JSON.stringify({ model: 'livetts', text,
    hints: [{ voice: s.voice }, { role: s.emotion }, { speed: Number(s.speed) }],
    loudnessNormalizationType: 'LUFS',
    outputAudioSpec: { containerAudio: { containerAudioType: 'WAV' } },
    unsafeMode: text.length > 250 });
  for (let attempt = 1; ; attempt++) {
    // Reserve every attempted request, including retries, before sending it.
    if (spentUnits + units(text) > MAX_UNITS) throw new Error('SpeechKit request budget exhausted');
    spentUnits += units(text);
    let res: Response;
    try {
      res = await fetch(ENDPOINT, { method: 'POST', headers: { Authorization: `Api-Key ${key}`, 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(90000) });
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    if (res.ok) {
      const chunks: Buffer[] = [];
      for (const line of (await res.text()).split(/\r?\n/)) {
        if (!line.trim()) continue;
        const item = JSON.parse(line);
        if (item.error) throw new Error('SpeechKit stream error');
        const data = item.result?.audioChunk?.data;
        if (typeof data === 'string' && data) chunks.push(Buffer.from(data, 'base64'));
      }
      const wav = Buffer.concat(chunks);
      if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error('No valid WAV returned');
      const converted = spawnSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-map_metadata', '-1', '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3', 'pipe:1'], { input: wav, maxBuffer: 8 * 1024 * 1024 });
      if (converted.status !== 0 || !converted.stdout.length) throw new Error('MP3 conversion failed');
      return converted.stdout;
    }
    const retry = res.status === 429 || res.status >= 500;
    if (!retry || attempt >= 3) throw new Error(`SpeechKit ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
}

async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  let failure: unknown;
  await Promise.all(Array.from({ length: n }, async () => {
    while (!failure && i < items.length) {
      try { await fn(items[i++]!); } catch (e) { failure = e; }
    }
  }));
  if (failure) throw failure;
}

async function samples(voices: string[]) {
  const key = apiKey();
  const dir = join(ROOT, 'audio-samples');
  mkdirSync(dir, { recursive: true });
  const text = 'Ах+ой, +юнга! Проч+итай зап+иску из бут+ылки. Загруз+и в трюм р+овно с+емь. Ты нашёл сп+особ!';
  for (const v of voices) {
    if (!['sofia','vera','denis','irina','vasily','sergey'].includes(v)) throw new Error('Unknown LiveTTS voice');
    const file = join(dir, `${v}.mp3`);
    writeFileSync(file, await synthesize(text, { ...settings, voice: v, emotion: ['sofia', 'vera', 'denis'].includes(v) ? 'casual' : v === 'irina' ? 'narrator' : 'support' }, key));
    console.log(`sample: ${file}`);
  }
}

async function main() {
  if (samplesArg >= 0) return samples((args[samplesArg + 1] ?? 'sofia,vera,denis,irina,vasily,sergey').split(','));

  const clips = allClips([...allNoteTexts(), ...allPuzzleTexts(), SECRET_WORD]);
  for (const [id, text] of allWholeClips()) clips.set(id, text);
  const old: Manifest = existsSync(MANIFEST)
    ? JSON.parse(readFileSync(MANIFEST, 'utf8'))
    : { voice: settings, clips: {} };
  const next: Record<string, string> = {};
  const todo: [string, string][] = [];
  const settingsFor = (id: string): VoiceSettings => {
    if (id.startsWith('en.')) return { ...ENGLISH_VOICE, voice: [ENGLISH_VOICE.engine, ENGLISH_VOICE.voice, ENGLISH_VOICE.take].filter(Boolean).join(':') };
    const sp = speakerOf(id);
    if (!sp) return settings;
    const { voice, emotion, speed } = SPEAKERS[sp]!;
    return { voice, emotion, speed, model: 'livetts' };
  };
  for (const [id, text] of clips) {
    const h = hashOf(text, settingsFor(id));
    next[id] = h;
    if (old.clips[id] !== h || !existsSync(join(OUT, `${id}.mp3`))) todo.push([id, text]);
  }
  const isEn = ([id]: [string, string]) => id.startsWith('en.');
  const enTodo = todo.filter(isEn);
  const skTodo = todo.filter((t) => !isEn(t));
  const plannedUnits = skTodo.reduce((s, [, text]) => s + units(text), 0);
  if (!Number.isSafeInteger(MAX_UNITS) || MAX_UNITS < 0 || plannedUnits > MAX_UNITS) throw new Error(`SpeechKit plan ${plannedUnits} exceeds limit ${MAX_UNITS}`);
  if (args.includes('--verify')) {
    if (todo.length) throw new Error(`Missing or stale voice clips: ${todo.length}`);
    console.log(`Verified ${clips.size} current audio clips`);
    return;
  }
  if (needsOnly) {
    console.log(`speechkit=${skTodo.length}\nkokoro=${enTodo.length}\nunits=${plannedUnits}`);
    return;
  }
  const chars = skTodo.reduce((s, [, t]) => s + t.length, 0);
  console.log(`${clips.size} clips, ${skTodo.length} for SpeechKit (${chars} chars, voice ${settings.voice}), ${enTodo.length} for Kokoro.`);
  if (dryRun) {
    todo.slice(0, 20).forEach(([id, t]) => console.log(`  ${id}: ${t}`));
    if (todo.length > 20) console.log(`  … and ${todo.length - 20} more`);
    return;
  }

  mkdirSync(OUT, { recursive: true });
  const key = skTodo.length ? apiKey() : '';
  // Keep the manifest in step with what is on disk, so an interrupted run resumes.
  const done: Record<string, string> = Object.fromEntries(
    Object.entries(old.clips).filter(([id]) => next[id] !== undefined && existsSync(join(OUT, `${id}.mp3`))),
  );
  const save = () => {
    const sorted = Object.fromEntries(Object.keys(done).sort().map((id) => [id, done[id]!]));
    writeFileSync(MANIFEST, `${JSON.stringify({ voice: settings, clips: sorted }, null, 1)}\n`);
  };
  let n = 0;
  if (enTodo.length) {
    const jobs = join(tmpdir(), `kokoro-${process.pid}.json`);
    const { voice, speed } = ENGLISH_VOICE;
    writeFileSync(jobs, JSON.stringify({ voice, speed: Number(speed), clips: enTodo.map(([id, text]) => ({ text, out: join(OUT, `${id}.mp3`) })) }));
    const py = process.env.KOKORO_PYTHON || 'python3';
    const r = spawnSync(py, [join(ROOT, 'tools', 'kokoro_tts.py'), jobs], { stdio: 'inherit' });
    unlinkSync(jobs);
    if (r.status !== 0) throw new Error(`Kokoro failed (${py} tools/kokoro_tts.py, exit ${r.status ?? r.error?.message}).`);
    for (const [id] of enTodo) done[id] = next[id]!;
    save();
  }
  try { await pool(skTodo, CONCURRENCY, async ([id, text]) => {
    writeFileSync(join(OUT, `${id}.mp3`), await synthesize(text, settingsFor(id), key));
    done[id] = next[id]!;
    if (++n % 25 === 0) {
      save();
      console.log(`  ${n}/${skTodo.length}`);
    }
  }); } finally { save(); console.log(`SpeechKit attempted billing units: ${spentUnits}`); }

  // Drop clips no phrase uses any more.
  for (const f of readdirSync(OUT)) {
    if (f.endsWith('.mp3') && next[f.slice(0, -4)] === undefined) {
      unlinkSync(join(OUT, f));
      console.log(`removed ${f}`);
    }
  }
  console.log('done.');
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
