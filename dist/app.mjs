import { createVisitorTimeFormatter, pourSchedule } from './clock.mjs';
import { createPour } from './pour.mjs';
import { createFlipClock } from './flip-clock.mjs';
import { setUpInstall } from './install.mjs';

const $ = (selector) => document.querySelector(selector);
const pour = createPour({ onSoundChange: showSoundState });
const dialog = $('#details');
const notice = $('#notice');
const audioUnavailable = 'Audio is unavailable in this browser. The animated pour is ready.';
const clock = $('.countdown');
const showCountdown = createFlipClock(clock);
const visitorTime = createVisitorTimeFormatter();
const stampIcons = ['globe', 'sun', 'compass'];
const upcoming = $('#upcoming');
const watch = $('#watch');
const watchKey = '5oclock.watch';
const installOptions = $('#install-options').content.firstElementChild.cloneNode(true);
setUpInstall(installOptions);
let watchOn = false;
try { watchOn = localStorage.getItem(watchKey) === 'on'; }
catch { /* The preference still works in this tab. */ }
watch.setAttribute('aria-pressed', String(watchOn));
let schedule;
let tickTimer;
let localDay;
let detailOpener;
let beachArtwork;

function warmBeachArtwork() {
  if (beachArtwork) return;
  beachArtwork = new Image();
  beachArtwork.src = new URL('./assets/coastal-bar.webp', import.meta.url);
}

function openDetails(title, children, event, opener) {
  $('#dialog-title').textContent = title;
  const country = $('#dialog-country');
  const arrival = $('#dialog-arrival');
  country.hidden = arrival.hidden = $('#dialog-pour-time').hidden = !event;
  if (event) {
    country.textContent = event.place.country;
    const time = arrival.querySelector('time');
    time.dateTime = new Date(event.at).toISOString();
    time.textContent = visitorTime(event.at).dateTime;
  }
  const content = $('#dialog-content');
  content.replaceChildren(...children);
  content.tabIndex = children.length ? 0 : -1;
  content.setAttribute('aria-label', event ? 'Places sharing this pour' : 'About the clock');
  if (!dialog.open) {
    detailOpener = opener;
    dialog.showModal();
  }
  content.scrollTop = 0;
}

function paragraph(copy) {
  const p = document.createElement('p');
  p.textContent = copy;
  return p;
}

function showPlaces(event, opener) {
  if (event.places.length === 1) {
    openDetails(event.place.city, [], event, opener);
    return;
  }
  const list = document.createElement('ul');
  list.className = 'places-list';
  for (const place of event.places) {
    const row = document.createElement('li');
    const country = document.createElement('span');
    country.textContent = place.country;
    row.append(place.city, country);
    list.append(row);
  }
  const heading = document.createElement('h3');
  heading.textContent = `Sharing this pour (${event.places.length})`;
  openDetails(event.place.city, [heading, list], event, opener);
}

function makeArrival(event) {
  const button = document.createElement('button');
  button.className = 'arrival';
  button.type = 'button';
  button.dataset.at = String(event.at);
  button.innerHTML = `<span class="stamp" aria-hidden="true"><span class="stamp-inner"><svg class="icon"><use/></svg></span></span>
    <span class="place-info"><span class="city"></span><span class="country"></span></span>
    <time class="your-time"><span></span><small></small></time>`;
  button.querySelector('.city').textContent = event.place.city;
  button.querySelector('.country').textContent = event.place.country;
  button.querySelector('time').dateTime = new Date(event.at).toISOString();
  button.addEventListener('click', () => showPlaces(event, button));
  return button;
}

function showFollowing() {
  const { following } = schedule;
  const labels = following.map(event => visitorTime(event.at));
  const zone = labels[0].zoneLabel;
  const sharedZone = labels.every(label => label.zoneLabel === zone);
  $('#local-note').textContent = sharedZone ? `Your local time (${zone})` : 'Your local time';

  const focused = document.activeElement;
  const restoreFocus = upcoming.contains(focused);
  const existing = new Map([...upcoming.children].map(button => [Number(button.dataset.at), button]));
  const rows = following.map((event, index) => {
    const button = existing.get(event.at) ?? makeArrival(event);
    existing.delete(event.at);
    const label = labels[index];
    const qualifiers = [];
    if (label.day > localDay) qualifiers.push('Tomorrow');
    if (!sharedZone) qualifiers.push(label.zoneLabel);
    button.querySelector('use').setAttribute('href', `#${stampIcons[index]}`);
    button.querySelector('time span').textContent = label.time;
    button.querySelector('time small').textContent = qualifiers.join(' · ');
    button.setAttribute('aria-label', `View pour in ${event.place.city}, ${event.place.country}, ${label.dateTime}`);
    return button;
  });
  for (const button of existing.values()) button.remove();
  rows.forEach((row, index) => {
    const next = upcoming.children[index];
    if (row !== next) upcoming.insertBefore(row, next ?? null);
  });
  if (restoreFocus && document.activeElement !== focused) {
    (focused.isConnected ? focused : $('#place')).focus();
  }
}

function showSchedule() {
  const { isFive, event } = schedule;
  const place = event.place;
  document.body.classList.toggle('is-five', isFive);
  $('#clock-label').textContent = isFive ? 'Five o’clock now' : 'Live world clock';
  $('#page-title').innerHTML = isFive ? 'It’s five o’clock<br>right now.' : 'It’s five o’clock<br>somewhere.';
  $('#place-lead').textContent = isFive ? 'Raise a glass to' : 'Next pour in';
  $('#preview-label').textContent = isFive ? 'Join the pour' : 'Preview the pour';
  clock.hidden = isFive;
  $('#now-time').hidden = !isFive;
  $('#place').textContent = `${place.city}, ${place.country}`;
  $('#place').disabled = false;
  showFollowing();
}

function tick(opener) {
  clearTimeout(tickTimer);
  if (document.hidden) return;
  const now = Date.now();
  const previous = schedule;
  schedule = pourSchedule(now);
  const day = visitorTime(now).day;
  const dayChanged = day !== localDay;
  localDay = day;
  const changed = !previous || previous.event.at !== schedule.event.at || previous.isFive !== schedule.isFive;
  const openLive = schedule.isFive && (opener || (changed && (watchOn || pour.isPreviewing(schedule.event.at))));
  const openingLiveRound = changed && previous && openLive;
  if (changed) {
    $('#live-announcement').textContent = schedule.isFive && !openLive
      ? `It’s five o’clock in ${schedule.event.place.city}. Join the pour.` : '';
  }
  if (changed && !openingLiveRound) showSchedule();
  else if (!changed && dayChanged) showFollowing();
  if (schedule.isFive) {
    if (openLive) {
      const source = opener ?? (dialog.open ? detailOpener : document.activeElement);
      if (dialog.open) dialog.close();
      pour.show({
        event: schedule.event, elapsedMs: now - schedule.event.at, opener: source,
        onCovered: openingLiveRound ? showSchedule : undefined,
      });
    }
  } else {
    if (previous?.isFive) {
      const sinceEnd = now - (previous.event.at + 60_000);
      if (sinceEnd >= 0 && sinceEnd < 2000) pour.finish(previous.event.at);
      else pour.dismiss();
    }
    if (watchOn && schedule.event.at - now <= 15_000) warmBeachArtwork();
    showCountdown(Math.ceil((schedule.event.at - now) / 1000), schedule.event.place.city);
  }
  tickTimer = setTimeout(tick, 1000 - Date.now() % 1000);
}

$('#how').addEventListener('click', ({ currentTarget }) => openDetails('How the clock works', [
  paragraph('Somewhere around the world, the workday is wrapping up. This clock counts down to the next time a place reaches exactly 5:00 PM.'),
  paragraph('Tap a destination to see which places share the moment. “Next on tap” shows the following three pours in your local time, including half-hour and quarter-hour time zones.'),
  paragraph('Choose “Join the pour” during the 5:00 minute or turn on Watch mode to open the beach automatically while this page is visible. Try “Preview the pour” any time between rounds.'),
  installOptions,
], undefined, currentTarget));
$('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if (!dialog.open && document.activeElement === document.body) {
    (detailOpener?.isConnected ? detailOpener : $('#place')).focus();
  }
});
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
$('#place').addEventListener('click', ({ currentTarget }) => showPlaces(schedule.event, currentTarget));
function openPour({ currentTarget }) {
  const now = Date.now();
  const { event, isFive } = pourSchedule(now);
  if (isFive) {
    // A gesture right on the boundary should use the newly live round.
    tick(currentTarget);
  } else {
    pour.show({ event, preview: true, opener: currentTarget });
  }
}
for (const button of [$('#preview'), $('#postcard-play')]) {
  button.addEventListener('click', openPour);
  button.addEventListener('pointerenter', warmBeachArtwork, { once: true });
  button.addEventListener('focus', warmBeachArtwork, { once: true });
}
watch.addEventListener('click', () => {
  watchOn = !watchOn;
  watch.setAttribute('aria-pressed', String(watchOn));
  try { localStorage.setItem(watchKey, watchOn ? 'on' : 'off'); }
  catch { /* Keep this visit’s preference in memory. */ }
  if (!watchOn) return;
  pour.activateSound();
  if (pourSchedule().isFive) tick(watch);
});

function showSoundState(enabled, unavailable) {
  $('#sound').setAttribute('aria-pressed', String(enabled));
  $('#sound-text').textContent = enabled ? 'Sound on' : 'Sound off';
  $('#volume-icon').setAttribute('href', enabled ? '#sound-on' : '#sound-off');
  if (unavailable) {
    notice.textContent = audioUnavailable;
    notice.hidden = false;
  } else if (notice.textContent === audioUnavailable) {
    notice.hidden = true;
  }
}

showSoundState(pour.soundEnabled);
$('#sound').addEventListener('click', () => pour.setSound(!pour.soundEnabled));
try {
  tick();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(tickTimer);
      pour.dismiss();
    } else {
      tick();
    }
  });
  window.addEventListener('pageshow', () => tick());
} catch (error) {
  notice.textContent = 'This browser could not load the world clock. Try a current browser to start the countdown.';
  notice.hidden = false;
  console.error(error);
}
