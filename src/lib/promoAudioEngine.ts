import { LOFI_CHORD_PROGRESSION } from './promoVoiceover';
import type { ScheduledNarrationBeat, SynthesizedBeatClip } from './promoNarration';

/**
 * 100% client-side Web Audio API engine that mixes:
 * 1) Real neural AI voiceover clips (or custom uploaded audio file) through a broadcast vocal EQ/compressor
 * 2) Warm ambient lo-fi/tech chord progression (Am9-Fmaj9-Cmaj9-G6) + soft kick/hat groove
 * 3) Crisp filtered whoosh, sub-impact, and harmonized chime SFX on every scene cut
 * Routes everything cleanly into `ctx.createMediaStreamDestination()` so the exported .webm
 * ALWAYS contains crystal-clear voice + music + SFX baked right into the video file.
 */
export interface PromoAudioHandle {
  track: MediaStreamTrack | null;
  context: AudioContext | null;
  triggerSceneCue: (sceneIndex: number) => void;
  setDucked: (ducked: boolean) => void;
  scheduleVoiceClips: (
    clips: readonly SynthesizedBeatClip[],
    schedule: readonly ScheduledNarrationBeat[]
  ) => void;
  scheduleCustomAudioBuffer: (buffer: AudioBuffer, startDelaySec?: number) => void;
  stop: () => void;
}

function createNoiseBuffer(ctx: AudioContext, durationSec = 1.2): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createAudioBufferFromFloat32(
  ctx: AudioContext,
  samples: Float32Array,
  sampleRate: number
): AudioBuffer {
  const buf = ctx.createBuffer(1, samples.length, sampleRate);
  // Copy into a dedicated Float32Array so Web Audio accepts it cleanly across browsers
  buf.getChannelData(0).set(samples);
  return buf;
}

export async function decodeCustomVoiceFile(file: File): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }
  const tmpCtx = new AudioCtx();
  try {
    const ab = await file.arrayBuffer();
    return await tmpCtx.decodeAudioData(ab.slice(0));
  } finally {
    void tmpCtx.close().catch(() => undefined);
  }
}

export function startPromoAudioScore(monitorSpeakers = true): PromoAudioHandle {
  const noop: PromoAudioHandle = {
    track: null,
    context: null,
    triggerSceneCue: () => undefined,
    setDucked: () => undefined,
    scheduleVoiceClips: () => undefined,
    scheduleCustomAudioBuffer: () => undefined,
    stop: () => undefined,
  };

  if (typeof window === 'undefined') return noop;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return noop;

  let ctx: AudioContext | null = null;
  let chordIntervalId: number | null = null;
  const activeVoiceSources: AudioBufferSourceNode[] = [];

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const audioCtx = ctx;
    const dest = audioCtx.createMediaStreamDestination();
    const noiseBuffer = createNoiseBuffer(audioCtx, 1.5);

    // Master limiter/gain -> MediaRecorder destination (+ live speakers)
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(0.001, audioCtx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.88, audioCtx.currentTime + 0.35);

    const masterLimiter = audioCtx.createDynamicsCompressor();
    masterLimiter.threshold.setValueAtTime(-3, audioCtx.currentTime);
    masterLimiter.knee.setValueAtTime(8, audioCtx.currentTime);
    masterLimiter.ratio.setValueAtTime(10, audioCtx.currentTime);
    masterLimiter.attack.setValueAtTime(0.005, audioCtx.currentTime);
    masterLimiter.release.setValueAtTime(0.14, audioCtx.currentTime);
    master.connect(masterLimiter);
    masterLimiter.connect(dest);
    if (monitorSpeakers) {
      masterLimiter.connect(audioCtx.destination);
    }

    // Broadcast vocal chain for crisp, warm, natural-sounding voiceover
    const vocalBus = audioCtx.createGain();
    vocalBus.gain.setValueAtTime(1.18, audioCtx.currentTime);

    const vocalHp = audioCtx.createBiquadFilter();
    vocalHp.type = 'highpass';
    vocalHp.frequency.setValueAtTime(85, audioCtx.currentTime);

    const vocalWarmth = audioCtx.createBiquadFilter();
    vocalWarmth.type = 'peaking';
    vocalWarmth.frequency.setValueAtTime(220, audioCtx.currentTime);
    vocalWarmth.Q.setValueAtTime(0.9, audioCtx.currentTime);
    vocalWarmth.gain.setValueAtTime(2.2, audioCtx.currentTime);

    const vocalPresence = audioCtx.createBiquadFilter();
    vocalPresence.type = 'peaking';
    vocalPresence.frequency.setValueAtTime(3200, audioCtx.currentTime);
    vocalPresence.Q.setValueAtTime(1.2, audioCtx.currentTime);
    vocalPresence.gain.setValueAtTime(3.2, audioCtx.currentTime);

    const vocalAir = audioCtx.createBiquadFilter();
    vocalAir.type = 'highshelf';
    vocalAir.frequency.setValueAtTime(7200, audioCtx.currentTime);
    vocalAir.gain.setValueAtTime(1.8, audioCtx.currentTime);

    const vocalComp = audioCtx.createDynamicsCompressor();
    vocalComp.threshold.setValueAtTime(-18, audioCtx.currentTime);
    vocalComp.knee.setValueAtTime(14, audioCtx.currentTime);
    vocalComp.ratio.setValueAtTime(4.0, audioCtx.currentTime);
    vocalComp.attack.setValueAtTime(0.008, audioCtx.currentTime);
    vocalComp.release.setValueAtTime(0.18, audioCtx.currentTime);

    vocalBus.connect(vocalHp);
    vocalHp.connect(vocalWarmth);
    vocalWarmth.connect(vocalPresence);
    vocalPresence.connect(vocalAir);
    vocalAir.connect(vocalComp);
    vocalComp.connect(master);

    // Separate music bed bus so it ducks smoothly under real spoken words
    const musicBus = audioCtx.createGain();
    musicBus.gain.setValueAtTime(0.32, audioCtx.currentTime);
    musicBus.connect(master);

    const musicFilter = audioCtx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.setValueAtTime(980, audioCtx.currentTime);
    musicFilter.Q.setValueAtTime(0.85, audioCtx.currentTime);
    musicFilter.connect(musicBus);

    // SFX bus stays crisp over the music bed
    const sfxBus = audioCtx.createGain();
    sfxBus.gain.setValueAtTime(0.38, audioCtx.currentTime);
    sfxBus.connect(master);

    let chordIndex = 0;
    const scheduleChordStep = () => {
      if (!ctx || ctx.state === 'closed') return;
      const chord = LOFI_CHORD_PROGRESSION[chordIndex % LOFI_CHORD_PROGRESSION.length];
      chordIndex += 1;
      const now = ctx.currentTime;
      const barDur = 3.6;

      // Warm sub-bass note
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(chord.bassHz, now);
      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.exponentialRampToValueAtTime(0.32, now + 0.08);
      bassGain.gain.exponentialRampToValueAtTime(0.16, now + barDur * 0.6);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + barDur);
      bass.connect(bassGain);
      bassGain.connect(musicBus);
      bass.start(now);
      bass.stop(now + barDur + 0.05);

      // Electric-piano / lo-fi tech pad chord
      chord.notesHz.forEach((freq, idx) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((idx - 2) * 3.5, now);
        const startOffset = idx * 0.032;
        g.gain.setValueAtTime(0.001, now + startOffset);
        g.gain.exponentialRampToValueAtTime(0.082, now + startOffset + 0.14);
        g.gain.exponentialRampToValueAtTime(0.036, now + barDur * 0.58);
        g.gain.exponentialRampToValueAtTime(0.001, now + barDur);
        osc.connect(g);
        g.connect(musicFilter);
        osc.start(now + startOffset);
        osc.stop(now + barDur + 0.06);
      });

      // Soft lo-fi kick groove
      [0, 1.8].forEach((offset) => {
        if (!ctx) return;
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(118, now + offset);
        kick.frequency.exponentialRampToValueAtTime(42, now + offset + 0.16);
        kg.gain.setValueAtTime(0.22, now + offset);
        kg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
        kick.connect(kg);
        kg.connect(musicBus);
        kick.start(now + offset);
        kick.stop(now + offset + 0.22);
      });

      // Gentle brushed hats
      [0.45, 0.9, 1.35, 2.25, 2.7, 3.15].forEach((offset, idx) => {
        if (!ctx) return;
        const hat = ctx.createBufferSource();
        hat.buffer = noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(idx % 2 === 0 ? 6400 : 8400, now + offset);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(idx % 2 === 0 ? 0.028 : 0.016, now + offset);
        hg.gain.exponentialRampToValueAtTime(0.0008, now + offset + 0.055);
        hat.connect(hp);
        hp.connect(hg);
        hg.connect(musicBus);
        hat.start(now + offset);
        hat.stop(now + offset + 0.065);
      });
    };

    scheduleChordStep();
    chordIntervalId = window.setInterval(scheduleChordStep, 3600);

    const setDucked = (ducked: boolean) => {
      if (!ctx || ctx.state === 'closed') return;
      const target = ducked ? 0.16 : 0.36;
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(target, ctx.currentTime, 0.14);
    };

    const scheduleVoiceClips = (
      clips: readonly SynthesizedBeatClip[],
      schedule: readonly ScheduledNarrationBeat[]
    ) => {
      if (!ctx || ctx.state === 'closed') return;
      const byId = new Map<string, SynthesizedBeatClip>();
      clips.forEach((c) => byId.set(c.beatId, c));
      const baseTime = ctx.currentTime + 0.06;

      for (const item of schedule) {
        const clip = byId.get(item.beat.id);
        if (!clip || clip.samples.length === 0) continue;
        const buf = createAudioBufferFromFloat32(ctx, clip.samples, clip.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(vocalBus);
        src.start(baseTime + item.startSec);
        activeVoiceSources.push(src);

        // Automated sidechain ducking tightly wrapping each spoken beat
        const duckStart = baseTime + Math.max(0, item.startSec - 0.14);
        const duckEnd = baseTime + item.endSec + 0.18;
        musicBus.gain.setTargetAtTime(0.14, duckStart, 0.08);
        musicBus.gain.setTargetAtTime(0.36, duckEnd, 0.22);
      }
    };

    const scheduleCustomAudioBuffer = (buffer: AudioBuffer, startDelaySec = 0.08) => {
      if (!ctx || ctx.state === 'closed') return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(vocalBus);
      const t0 = ctx.currentTime + startDelaySec;
      src.start(t0);
      activeVoiceSources.push(src);
      musicBus.gain.setTargetAtTime(0.14, t0, 0.08);
      musicBus.gain.setTargetAtTime(0.36, t0 + buffer.duration + 0.2, 0.25);
    };

    const triggerSceneCue = (sceneIndex: number) => {
      if (!ctx || ctx.state === 'closed') return;
      const now = ctx.currentTime;

      // Crisp bandpass whoosh
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(1.8, now);
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(2800, now + 0.2);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.48);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.001, now);
      wg.gain.exponentialRampToValueAtTime(0.24, now + 0.1);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      whoosh.connect(bp);
      bp.connect(wg);
      wg.connect(sfxBus);
      whoosh.start(now);
      whoosh.stop(now + 0.55);

      // Punchy sub hit
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(sceneIndex === 1 ? 158 : 120, now);
      boom.frequency.exponentialRampToValueAtTime(34, now + 0.42);
      boomGain.gain.setValueAtTime(sceneIndex === 1 ? 0.44 : 0.26, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      boom.connect(boomGain);
      boomGain.connect(sfxBus);
      boom.start(now);
      boom.stop(now + 0.52);

      // Soft harmonized chime
      const chord = LOFI_CHORD_PROGRESSION[sceneIndex % LOFI_CHORD_PROGRESSION.length];
      chord.notesHz.slice(1, 3).forEach((freq, i) => {
        if (!ctx) return;
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(freq * 2, now + 0.03 + i * 0.055);
        cg.gain.setValueAtTime(0.001, now + 0.03 + i * 0.055);
        cg.gain.exponentialRampToValueAtTime(0.075, now + 0.07 + i * 0.055);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.7 + i * 0.055);
        chime.connect(cg);
        cg.connect(sfxBus);
        chime.start(now + 0.03 + i * 0.055);
        chime.stop(now + 0.76 + i * 0.055);
      });
    };

    const stop = () => {
      if (chordIntervalId !== null) {
        window.clearInterval(chordIntervalId);
        chordIntervalId = null;
      }
      activeVoiceSources.forEach((src) => {
        try {
          src.stop();
        } catch {
          // Ignore already stopped sources.
        }
      });
      activeVoiceSources.length = 0;

      if (ctx && ctx.state !== 'closed') {
        try {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        } catch {
          // Ignore teardown automation error.
        }
        const closing = ctx;
        window.setTimeout(() => {
          if (closing.state !== 'closed') {
            void closing.close().catch(() => undefined);
          }
        }, 120);
      }
      ctx = null;
    };

    const track = dest.stream.getAudioTracks()[0] ?? null;
    return {
      track,
      context: ctx,
      triggerSceneCue,
      setDucked,
      scheduleVoiceClips,
      scheduleCustomAudioBuffer,
      stop,
    };
  } catch {
    if (chordIntervalId !== null) window.clearInterval(chordIntervalId);
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
    return noop;
  }
}
