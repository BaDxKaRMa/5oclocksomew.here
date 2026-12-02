import { pourArt } from './pour-art.mjs';
import { createPourAudio } from './pour-audio.mjs';
import { createPostcardTravel, TRAVEL_MS } from './postcard-travel.mjs';

const POUR_MS = 5600;
const PREVIEW_POUR_AND_HOLD_MS = 8500;
const PREVIEW_AUDIO_WAIT_MS = 2500;
const DRAIN_MS = 1900;

function createScene(event, preview) {
  const scene = document.createElement('dialog');
  scene.className = 'pour-scene';
  scene.setAttribute('aria-labelledby', 'scene-title');
  scene.setAttribute('aria-describedby', 'scene-mode');
  scene.innerHTML = `
    <div class="scene-window"><div class="scene-landscape" aria-hidden="true"></div><div class="scene-frame">
      <header class="scene-bar">
        <div class="scene-brand"><img src="./assets/cap.svg" width="39" height="39" alt=""><span>5oclocksomew<span class="domain-ending">.here</span></span></div>
        <div class="scene-controls">
          <button type="button" class="scene-sound" aria-label="Celebration sound" aria-pressed="true"><svg class="icon" aria-hidden="true"><use href="#sound-on"/></svg><span>Sound on</span></button>
          <button type="button" class="scene-close" aria-label="Back to the clock" title="Back to the clock"><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
        </div>
      </header>
      <div class="scene-copy">
        <div id="scene-mode" class="scene-mode"><i></i><span></span></div>
        <h2 id="scene-title" tabindex="-1" autofocus><span class="scene-intro">It’s five o’clock in</span><span class="scene-city"></span></h2>
        <p class="scene-place"><svg class="icon" aria-hidden="true"><use href="#pin"/></svg><span></span></p>
      </div>
      <div class="scene-artwork" aria-hidden="true">${pourArt}</div>
      <p class="scene-audio-notice" role="status" hidden></p>
    </div></div>`;
  scene.querySelector('#scene-mode span').textContent = preview ? 'Pour preview' : 'Live now';
  scene.querySelector('.scene-city').textContent = event.place.city;
  scene.querySelector('.scene-place span').textContent = event.place.country;
  return scene;
}

export function createPour({ onSoundChange } = {}) {
  const audio = createPourAudio(syncSoundButton);
  const preferenceKey = '5oclock.sound';
  let soundOn = true;
  try { soundOn = localStorage.getItem(preferenceKey) !== 'off'; }
  catch { /* The toggle still works when browser storage is unavailable. */ }
  let activation;
  let audioFailed = false;
  let current;
  let phaseTimer;
  let exitTimer;

  function syncSoundButton() {
    if (!current) return;
    const button = current.scene.querySelector('.scene-sound');
    button.setAttribute('aria-pressed', String(soundOn));
    button.querySelector('span').textContent = soundOn ? 'Sound on' : 'Sound off';
    button.querySelector('use').setAttribute('href', soundOn ? '#sound-on' : '#sound-off');
    const notice = current.scene.querySelector('.scene-audio-notice');
    notice.hidden = !soundOn || (!audioFailed && !audio.waitingForGesture);
    notice.textContent = audioFailed ? 'Audio is unavailable in this browser.' : 'Tap the beach or press a key for sound.';
  }

  function activateSound() {
    if (!soundOn) return;
    if (activation || audio.enabled) {
      audio.resumeOnGesture();
      return;
    }
    // A first visit can leave resume() pending until the visitor interacts.
    // Keep the toggle responsive while the browser grants playback.
    const attempt = audio.setEnabled(true);
    activation = attempt;
    syncSoundButton();
    attempt.then(enabled => {
      if (activation !== attempt) return;
      activation = undefined;
      audioFailed = !enabled;
      syncSoundButton();
      onSoundChange?.(soundOn, audioFailed);
    });
  }

  function setSound(on) {
    soundOn = on;
    audioFailed = false;
    try { localStorage.setItem(preferenceKey, on ? 'on' : 'off'); }
    catch { /* Keep this visit's preference in memory. */ }
    if (on) activateSound();
    else {
      activation = undefined;
      void audio.setEnabled(false);
    }
    syncSoundButton();
    onSoundChange?.(soundOn, audioFailed);
  }

  function stopTimers() {
    clearTimeout(phaseTimer);
    clearTimeout(exitTimer);
  }

  function covered() {
    if (!current) return;
    current.covered = true;
    const callback = current.onCovered;
    current.onCovered = undefined;
    callback?.();
  }

  function dismiss() {
    stopTimers();
    if (!current) return;
    audio.leaveBeach(true);
    audio.stop();
    current.travel.cancel();
    covered();
    current.scene.close();
    current.scene.remove();
    document.documentElement.classList.remove('pour-open');
    if (current.opener && document.activeElement === document.body) {
      const opener = current.opener.isConnected ? current.opener : document.getElementById('place');
      opener?.focus();
    }
    current = undefined;
  }

  function returnToClock() {
    if (!current || current.leaving) return;
    current.leaving = true;
    stopTimers();
    audio.leaveBeach();
    audio.stop();
    current.travel.leave(dismiss);
  }

  function finish(at) {
    if (!current || current.leaving || current.event.at !== at || current.scene.dataset.phase === 'drain') return;
    stopTimers();
    const { scene, preview } = current;
    current.phaseStartedAt = Date.now();
    scene.dataset.phase = 'drain';
    scene.querySelector('.scene-mode span').textContent = preview ? 'Preview · 5:01 PM' : '5:01 PM local time';
    scene.querySelector('.scene-intro').textContent = 'Last sip in';
    audio.playDrain();
    exitTimer = setTimeout(returnToClock, DRAIN_MS);
  }

  function beginPour(age, playCue = true) {
    const { scene } = current;
    current.phaseStartedAt = Date.now() - age;
    if (age >= POUR_MS) {
      scene.dataset.phase = 'hold';
      return;
    }
    scene.dataset.phase = 'pour';
    if (age > 0) {
      // Seek the liquid and can to local time; the camera starts when the visitor arrives.
      scene.querySelector('.scene-artwork').getAnimations({ subtree: true })
        .filter((animation) => 'animationName' in animation)
        .forEach((animation) => { animation.currentTime = age; });
    }
    if (playCue) audio.playPour(age);
    phaseTimer = setTimeout(() => { scene.dataset.phase = 'hold'; }, POUR_MS - age);
  }

  function startPreview() {
    const preview = current;
    const arrival = performance.now() + TRAVEL_MS;
    const canStart = () => current === preview && preview.preview && !preview.leaving;
    function start(ready) {
      if (!canStart()) return;
      beginPour(0, ready);
      exitTimer = setTimeout(() => finish(preview.event.at), PREVIEW_POUR_AND_HOLD_MS);
    }
    if (!soundOn) {
      phaseTimer = setTimeout(() => start(true), TRAVEL_MS);
      return;
    }
    phaseTimer = setTimeout(() => start(false), TRAVEL_MS + PREVIEW_AUDIO_WAIT_MS);
    audio.preparePour().then(ready => {
      if (!canStart() || preview.scene.dataset.phase !== 'arrival') return;
      clearTimeout(phaseTimer);
      phaseTimer = setTimeout(() => start(ready), Math.max(0, arrival - performance.now()));
    });
  }

  function startLive(age) {
    const wait = TRAVEL_MS - age;
    if (wait > 0) phaseTimer = setTimeout(() => beginPour(0), wait);
    else beginPour(-wait);
  }

  function unlockOnInteraction(event) {
    if (!event.isTrusted || event.key === 'Escape' || event.target.closest('.scene-sound, .scene-close')) return;
    activateSound();
  }

  function show({ event, preview = false, elapsedMs = 0, onCovered, opener = document.activeElement }) {
    const age = preview ? 0 : Math.max(0, elapsedMs);
    if (!preview && age >= 60000) return;

    // A preview that runs into the real round is already inside the same postcard.
    // Let the current pour land, keep the glass full, and use the real 5:01 exit.
    if (!preview && current?.preview && current.event.at === event.at) {
      clearTimeout(exitTimer);
      const wasLeaving = current.leaving;
      current.preview = false;
      current.leaving = false;
      current.onCovered = onCovered;
      current.scene.querySelector('.scene-mode span').textContent = 'Live now';
      if (wasLeaving) {
        current.covered = false;
        audio.enterBeach(age);
        current.travel.enter(covered);
      } else if (current.covered) {
        covered();
      }

      const phase = current.scene.dataset.phase;
      if (phase === 'drain') {
        // Finish the sip already on screen before filling a fresh glass.
        const remaining = DRAIN_MS - (Date.now() - current.phaseStartedAt);
        phaseTimer = setTimeout(() => {
          current.scene.querySelector('.scene-intro').textContent = 'It’s five o’clock in';
          beginPour(0);
        }, Math.max(remaining, wasLeaving ? TRAVEL_MS : 0));
      } else if (wasLeaving && phase === 'pour') {
        // Returning to the clock had stopped the pending phase timer and audio.
        beginPour(Date.now() - current.phaseStartedAt);
      }
      if (phase === 'arrival') {
        clearTimeout(phaseTimer);
        startLive(age);
      }
      return;
    }

    dismiss();
    const scene = createScene(event, preview);
    const travel = createPostcardTravel(scene);
    current = { scene, travel, event, preview, onCovered, covered: false, phaseStartedAt: Date.now(), opener };
    scene.dataset.phase = 'arrival';
    scene.querySelector('.scene-close').addEventListener('click', returnToClock);
    scene.addEventListener('cancel', (e) => {
      e.preventDefault();
      returnToClock();
    });
    scene.querySelector('.scene-sound').addEventListener('click', () => setSound(!soundOn));
    scene.addEventListener('click', unlockOnInteraction, true);
    scene.addEventListener('keydown', unlockOnInteraction, true);
    syncSoundButton();
    document.body.append(scene);
    document.documentElement.classList.add('pour-open');
    scene.showModal();
    audio.enterBeach(age);
    activateSound();
    travel.enter(covered);

    if (preview) startPreview();
    else startLive(age);
  }

  function isPreviewing(at) {
    return current?.preview && !current.leaving && current.event.at === at;
  }

  return { show, finish, dismiss, setSound, activateSound, isPreviewing, get soundEnabled() { return soundOn; } };
}
