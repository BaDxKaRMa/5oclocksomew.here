import { pourArt } from './pour-art.mjs';
import { createPourAudio } from './pour-audio.mjs';
import { createPostcardTravel, TRAVEL_MS } from './postcard-travel.mjs';

const POUR_MS = 5600;
const PREVIEW_HOLD_END = TRAVEL_MS + 8500;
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
          <button type="button" class="scene-sound" aria-label="Celebration sound" aria-pressed="false"><svg class="icon" aria-hidden="true"><use href="#sound-off"/></svg><span>Sound off</span></button>
          <button type="button" class="scene-close" aria-label="Back to the clock" title="Back to the clock"><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
        </div>
      </header>
      <div class="scene-copy">
        <div id="scene-mode" class="scene-mode"><i></i><span></span></div>
        <h2 id="scene-title" tabindex="-1" autofocus><span class="scene-intro">It’s five o’clock in</span><span class="scene-city"></span></h2>
        <p class="scene-place"><svg class="icon" aria-hidden="true"><use href="#pin"/></svg><span></span></p>
      </div>
      <div class="scene-artwork" aria-hidden="true">${pourArt}</div>
      <p class="scene-audio-notice" role="status" hidden>Audio is unavailable in this browser.</p>
    </div></div>`;
  scene.querySelector('#scene-mode span').textContent = preview ? 'Pour preview' : 'Live now';
  scene.querySelector('.scene-city').textContent = event.place.city;
  scene.querySelector('.scene-place span').textContent = event.place.country;
  return scene;
}

export function createPour({ onSoundChange } = {}) {
  const audio = createPourAudio();
  let current;
  let phaseTimer;
  let exitTimer;

  function syncSoundButton() {
    if (!current) return;
    const button = current.scene.querySelector('.scene-sound');
    button.setAttribute('aria-pressed', String(audio.enabled));
    button.querySelector('span').textContent = audio.enabled ? 'Sound on' : 'Sound off';
    button.querySelector('use').setAttribute('href', audio.enabled ? '#sound-on' : '#sound-off');
  }

  async function setSound(on) {
    const enabled = await audio.setEnabled(on);
    syncSoundButton();
    onSoundChange?.(enabled);
    if (current && !current.leaving && enabled && on) {
      const age = Date.now() - current.phaseStartedAt;
      if (current.scene.dataset.phase === 'pour') audio.playPour(age);
      if (current.scene.dataset.phase === 'drain') audio.playDrain(age);
    }
    return enabled;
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

  function beginPour(age) {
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
    audio.playPour(age);
    phaseTimer = setTimeout(() => { scene.dataset.phase = 'hold'; }, POUR_MS - age);
  }

  function show({ event, preview = false, elapsedMs = 0, onCovered }) {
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
      } else if (wasLeaving) {
        // Returning to the clock had stopped the pending phase timer and audio.
        if (phase === 'arrival') phaseTimer = setTimeout(() => beginPour(0), Math.max(0, TRAVEL_MS - age));
        else if (phase === 'pour') beginPour(Date.now() - current.phaseStartedAt);
      }
      return;
    }

    dismiss();
    const scene = createScene(event, preview);
    const travel = createPostcardTravel(scene);
    current = { scene, travel, event, preview, onCovered, covered:false, phaseStartedAt: Date.now() };
    scene.dataset.phase = 'arrival';
    scene.querySelector('.scene-close').addEventListener('click', returnToClock);
    scene.addEventListener('cancel', (e) => {
      e.preventDefault();
      returnToClock();
    });
    scene.querySelector('.scene-sound').addEventListener('click', async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      const requested = !audio.enabled;
      const enabled = await setSound(requested);
      button.disabled = false;
      scene.querySelector('.scene-audio-notice').hidden = !requested || enabled;
    });
    syncSoundButton();
    document.body.append(scene);
    document.documentElement.classList.add('pour-open');
    scene.showModal();
    audio.enterBeach(age);
    travel.enter(covered);

    // The can opens as the camera lands. Late arrivals join the actual round.
    const wait = TRAVEL_MS - age;
    if (wait > 0) phaseTimer = setTimeout(() => beginPour(0), wait);
    else beginPour(-wait);
    if (preview) exitTimer = setTimeout(() => finish(event.at), PREVIEW_HOLD_END);
  }

  return { show, finish, dismiss, setSound, get soundEnabled() { return audio.enabled; } };
}
