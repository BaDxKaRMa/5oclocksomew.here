const pourUrl = new URL('./assets/audio/pour.mp3', import.meta.url);
const sipUrl = new URL('./assets/audio/sip.mp3', import.meta.url);
const beachUrl = new URL('./assets/audio/beach.mp3', import.meta.url);

async function loadRecording(context, url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url.pathname}: ${response.status}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

export function createPourAudio(onStateChange) {
  let context;
  let recordings;
  let enabled = false;
  let revision = 0;
  let playback = 0;
  let voice;
  let beachRecording;
  let beachEnteredAt = null;
  let beachRevision = 0;
  let beachVoice;
  const beachVoices = new Set();

  function stopBeach(immediate) {
    beachRevision++;
    const now = context?.currentTime ?? 0;
    // A mute also silences the tail of a beach we have just stepped away from.
    for (const active of beachVoices) {
      if (!immediate && active !== beachVoice) continue;
      active.gain.gain.setTargetAtTime(0, now, immediate ? 0.004 : 0.19);
      active.source.stop(now + (immediate ? 0.025 : 0.85));
    }
    beachVoice = undefined;
  }

  async function startBeach() {
    if (!enabled || beachEnteredAt === null || beachVoice) return;
    const request = ++beachRevision;
    try {
      beachRecording ??= loadRecording(context, beachUrl).catch(error => {
        beachRecording = undefined;
        throw error;
      });
      const [buffer] = await Promise.all([
        beachRecording,
        context.state === 'running' ? undefined : context.resume(),
      ]);
      if (request !== beachRevision || context.state !== 'running') return;
      const now = context.currentTime;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.setValueAtTime(0, now);
      gain.gain.setTargetAtTime(1, now, 0.4);
      source.connect(gain).connect(context.destination);
      const active = { source, gain };
      beachVoice = active;
      beachVoices.add(active);
      source.addEventListener('ended', () => {
        beachVoices.delete(active);
        if (beachVoice === active) beachVoice = undefined;
        source.disconnect();
        gain.disconnect();
      }, { once: true });
      source.start(0, ((performance.now() - beachEnteredAt) / 1000) % buffer.duration);
    } catch {
      // A failed ambience download still leaves the foreground cues available.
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

  function stop() {
    playback++;
    if (!voice) return;
    const { source, gain } = voice;
    voice = null;
    const now = context.currentTime;
    // A short fade keeps a dismissal or a mute halfway through a gulp click-free.
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.004);
    source.stop(now + 0.025);
  }

  async function setEnabled(on) {
    const request = ++revision;
    enabled = false;
    if (!on) {
      stop();
      stopBeach(true);
      return false;
    }

    try {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      if (!context) {
        context = new Audio();
        if (onStateChange) context.addEventListener('statechange', onStateChange);
      }
      // Invoke resume directly in the button gesture, before awaiting asset I/O.
      const resume = context.state === 'running' ? Promise.resolve() : context.resume();
      recordings ??= Promise.all([loadRecording(context, pourUrl), loadRecording(context, sipUrl)]);
      await Promise.all([resume, recordings]);
      if (request === revision) {
        enabled = context.state === 'running';
        void startBeach();
      }
    } catch {
      if (request === revision) recordings = undefined;
    }
    return enabled;
  }

  async function play(recordingIndex, elapsedMs = 0) {
    stop();
    if (!enabled) return;
    const request = playback;
    const requestedAt = performance.now();
    try {
      if (context.state !== 'running') await context.resume();
      const buffers = await recordings;
      if (!enabled || request !== playback || context.state !== 'running') return;
      const buffer = buffers[recordingIndex];
      const offset = (Math.max(0, elapsedMs) + performance.now() - requestedAt) / 1000;
      if (offset >= buffer.duration) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(1, context.currentTime + 0.008);
      source.connect(gain).connect(context.destination);
      voice = { source, gain };
      source.addEventListener('ended', () => {
        source.disconnect();
        gain.disconnect();
        if (voice?.source === source) voice = null;
      }, { once: true });
      source.start(0, offset);
    } catch {
      // The host can interrupt an audio session when the page goes to sleep.
    }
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
    playPour: elapsedMs => play(0, elapsedMs),
    playDrain: elapsedMs => play(1, elapsedMs),
    stop,
  };
}
