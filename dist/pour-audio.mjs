const pourUrl = new URL('./assets/audio/pour.mp3', import.meta.url);
const pourLiteUrl = new URL('./assets/audio/pour-lite.mp3', import.meta.url);
const sipUrl = new URL('./assets/audio/sip.mp3', import.meta.url);
const beachUrl = new URL('./assets/audio/beach.mp3', import.meta.url);
const beachLiteUrl = new URL('./assets/audio/beach-lite.mp3', import.meta.url);
const MAX_POUR_DELAY_MS = 350;

export function createPourAudio(onStateChange) {
  let context;
  let enabled = false;
  let revision = 0;
  const recordings = new Map();

  let cue;
  let cueVoice;
  let stereoPour;
  let beachEnteredAt = null;
  let beachRequest;
  let beachVoice;
  let stereoBeachReady = false;
  const beachVoices = new Set();

  function recording(url) {
    if (!recordings.has(url)) {
      const request = fetch(url).then(async response => {
        if (!response.ok) throw new Error(`Couldn't load ${url.pathname}: ${response.status}`);
        return context.decodeAudioData(await response.arrayBuffer());
      }).catch(error => {
        recordings.delete(url);
        throw error;
      });
      recordings.set(url, request);
    }
    return recordings.get(url);
  }

  function startVoice(buffer, offset, loop, fade, onEnd) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    const now = context.currentTime;
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(1, now, fade);
    source.connect(gain).connect(context.destination);
    const voice = { source, gain };
    source.addEventListener('ended', () => {
      source.disconnect();
      gain.disconnect();
      onEnd(voice);
    }, { once: true });
    source.start(0, offset);
    return voice;
  }

  function fadeOut(voice, seconds) {
    const now = context.currentTime;
    if (context.state !== 'running' || !seconds) {
      voice.source.stop(now);
      return;
    }
    voice.gain.gain.setTargetAtTime(0, now, seconds / 5);
    voice.source.stop(now + seconds);
  }

  function stopBeach(immediate) {
    beachRequest = undefined;
    for (const voice of beachVoices) {
      if (immediate || voice === beachVoice) fadeOut(voice, immediate ? 0.025 : 0.85);
    }
    beachVoice = undefined;
  }

  async function startBeach() {
    if (!enabled || context.state !== 'running' || beachEnteredAt === null || beachRequest) return;
    const request = {};
    beachRequest = request;
    // The small rendition covers the same minute, including every gull call.
    // Start there on a cold visit, then crossfade to stereo at the same position.
    const renditions = stereoBeachReady ? [beachUrl] : [beachLiteUrl, beachUrl];
    for (const url of renditions) {
      try {
        const buffer = await recording(url);
        if (url === beachUrl) stereoBeachReady = true;
        if (beachRequest !== request || context.state !== 'running') return;
        const old = beachVoice;
        const age = (performance.now() - beachEnteredAt) / 1000;
        beachVoice = startVoice(buffer, age % buffer.duration, true, old ? 0.09 : 0.22,
          voice => beachVoices.delete(voice));
        beachVoices.add(beachVoice);
        if (old) {
          fadeOut(old, 0.45);
        } else {
          // Give both small first-use tracks a head start over the stereo masters.
          void recording(sipUrl).catch(() => {});
          void recording(pourUrl).then(buffer => { stereoPour = buffer; }, () => {});
        }
      } catch {
        // Either rendition can carry the shore on its own.
        if (beachRequest !== request) return;
      }
    }
  }

  function enterBeach(elapsedMs = 0) {
    beachEnteredAt ??= performance.now() - Math.max(0, elapsedMs);
    void startBeach();
  }

  function leaveBeach(immediate = false) {
    beachEnteredAt = null;
    stopBeach(immediate);
  }

  function stopCueVoice() {
    if (cueVoice) fadeOut(cueVoice, 0.025);
    cueVoice = undefined;
  }

  function stop() {
    cue = undefined;
    stopCueVoice();
  }

  function cueRecording(url) {
    if (url !== pourUrl) return recording(url);
    return stereoPour ?? recording(pourLiteUrl).catch(() => recording(pourUrl));
  }

  async function startCue() {
    if (!enabled || context.state !== 'running' || !cue || cueVoice) return;
    const requested = cue;
    try {
      const buffer = await cueRecording(requested.url);
      if (!enabled || cue !== requested || cueVoice || context.state !== 'running') return;
      const now = performance.now();
      if (requested.url === pourUrl && !requested.played && now - requested.requestedAt > MAX_POUR_DELAY_MS) return;
      const age = (now - requested.startedAt) / 1000;
      if (age >= buffer.duration) return;
      cueVoice = startVoice(buffer, age, false, 0.002, voice => {
        if (cueVoice === voice) cueVoice = undefined;
      });
      requested.played = true;
    } catch {
      // A missed cue leaves the other recordings and the animation available.
    }
  }

  function play(url, elapsedMs = 0) {
    stopCueVoice();
    const requestedAt = performance.now();
    cue = { url, requestedAt, startedAt: requestedAt - Math.max(0, elapsedMs), played: false };
    void startCue();
  }

  async function preparePour() {
    if (!context) return false;
    try {
      await cueRecording(pourUrl);
      return true;
    } catch {
      return false;
    }
  }

  function syncPlayback() {
    if (enabled && context.state === 'running') {
      void startBeach();
      void startCue();
    } else {
      // The audio clock stops during an interruption, but the scene clock keeps
      // moving. Recreate each voice at the scene's elapsed time when it resumes.
      stopBeach(true);
      stopCueVoice();
    }
    onStateChange?.();
  }

  async function setEnabled(on) {
    const request = ++revision;
    enabled = false;
    if (!on) {
      stopCueVoice();
      stopBeach(true);
      return false;
    }
    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      if (!context) {
        context = new Audio();
        context.addEventListener('statechange', syncPlayback);
      }
      // Resume within the gesture. Downloads never determine whether sound is on.
      const resume = context.state === 'running' ? Promise.resolve() : context.resume();
      if (!stereoPour) void recording(pourLiteUrl).catch(() => {});
      await resume;
      if (request === revision) {
        enabled = context.state === 'running';
        syncPlayback();
      }
    } catch {
      // A later user gesture can retry an interrupted audio session.
    }
    return enabled;
  }

  return {
    setEnabled,
    get enabled() { return enabled; },
    get waitingForGesture() { return context?.state === 'suspended'; },
    resumeOnGesture() {
      if (context && context.state !== 'running') void context.resume().catch(() => {});
    },
    enterBeach,
    leaveBeach,
    preparePour,
    playPour: elapsedMs => play(pourUrl, elapsedMs),
    playDrain: elapsedMs => play(sipUrl, elapsedMs),
    stop,
  };
}
