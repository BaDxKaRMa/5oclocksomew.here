import { pourSchedule } from './clock.mjs';
import { createPour } from './pour.mjs';
import { createFlipClock } from './flip-clock.mjs';

const $ = (selector) => document.querySelector(selector);
const pour = createPour({ onSoundChange: showSoundState });
const dialog = $('#details');
const notice = $('#notice');
const audioUnavailable = 'Audio is unavailable in this browser. The animated pour is ready.';
const clock = $('.countdown');
const showCountdown = createFlipClock(clock);
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const dateTimeFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const zoneFormat = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' });
const stampIcons = ['globe', 'sun', 'compass'];
let schedule;
let tickTimer;
let lastSeen;

function openDetails(title, children, event) {
  $('#dialog-title').textContent = title;
  const country = $('#dialog-country');
  const arrival = $('#dialog-arrival');
  country.hidden = arrival.hidden = $('#dialog-pour-time').hidden = !event;
  if (event) {
    country.textContent = event.place.country;
    const time = arrival.querySelector('time');
    time.dateTime = new Date(event.at).toISOString();
    time.textContent = dateTimeFormat.format(event.at);
  }
  const content = $('#dialog-content');
  content.replaceChildren(...children);
  content.tabIndex = children.length ? 0 : -1;
  content.setAttribute('aria-label', event ? 'Places sharing this pour' : 'About the clock');
  if (!dialog.open) dialog.showModal();
  content.scrollTop = 0;
}

function paragraph(copy) {
  const p = document.createElement('p');
  p.textContent = copy;
  return p;
}

function showPlaces(event) {
  if (event.places.length === 1) {
    openDetails(event.place.city, [], event);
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
  openDetails(event.place.city, [heading, list], event);
}

function makeArrival(event, index) {
  const button = document.createElement('button');
  button.className = 'arrival';
  button.type = 'button';
  button.innerHTML = `<span class="stamp" aria-hidden="true"><span class="stamp-inner"><svg class="icon"><use href="#${stampIcons[index]}"/></svg></span></span>
    <span class="place-info"><span class="city"></span><span class="country"></span></span><time class="your-time"></time>`;
  button.querySelector('.city').textContent = event.place.city;
  button.querySelector('.country').textContent = event.place.country;
  const time = button.querySelector('time');
  time.dateTime = new Date(event.at).toISOString();
  time.textContent = timeFormat.format(event.at);
  button.setAttribute('aria-label', `View the ${time.textContent} pour in ${event.place.city}, ${event.place.country}`);
  button.addEventListener('click', () => showPlaces(event));
  return button;
}

function showSchedule(now) {
  const { isFive, event, following } = schedule;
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
  $('#upcoming').replaceChildren(...following.map(makeArrival));
  const zone = zoneFormat.formatToParts(now).find((part) => part.type === 'timeZoneName')?.value;
  $('#local-note').textContent = zone ? `Your local time (${zone})` : 'Your local time';
}

function tick(rejoin = false) {
  clearTimeout(tickTimer);
  if (document.hidden) return;
  const now = Date.now();
  const previous = schedule;
  schedule = pourSchedule(now);
  const changed = !previous || previous.event.at !== schedule.event.at || previous.isFive !== schedule.isFive;
  const openingLiveRound = changed && previous && schedule.isFive;
  if (changed && !openingLiveRound) showSchedule(now);
  if (schedule.isFive) {
    if (changed || rejoin || now < lastSeen) {
      if (dialog.open) dialog.close();
      pour.show({
        event: schedule.event, elapsedMs: now - schedule.event.at,
        onCovered: openingLiveRound ? () => showSchedule(Date.now()) : undefined,
      });
    }
  } else {
    if (previous?.isFive) {
      const sinceEnd = now - (previous.event.at + 60_000);
      if (sinceEnd >= 0 && sinceEnd < 2000) pour.finish(previous.event.at);
      else pour.dismiss();
    }
    showCountdown(Math.ceil((schedule.event.at - now) / 1000), schedule.event.place.city);
  }
  lastSeen = now;
  tickTimer = setTimeout(tick, 1000 - Date.now() % 1000);
}

$('#how').addEventListener('click', () => openDetails('How the clock works', [
  paragraph('Somewhere around the world, the workday is wrapping up. This clock counts down to the next time a place reaches exactly 5:00 PM.'),
  paragraph('Tap a destination to see which places share the moment. “Next on tap” shows the following three pours in your local time, including half-hour and quarter-hour time zones.'),
  paragraph('At five, the postcard opens onto the beach. Waves and gulls accompany the pour, and the glass stays full until the last sip at 5:01. Try “Preview the pour” to hear it now.')
]));
$('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
$('#place').addEventListener('click', () => showPlaces(schedule.event));
function openPour() {
  const now = Date.now();
  const { event, isFive } = pourSchedule(now);
  if (isFive) {
    // A gesture right on the boundary should use the newly live round.
    tick(true);
  } else {
    pour.show({ event, preview: true });
  }
}
$('#preview').addEventListener('click', openPour);
$('#postcard-play').addEventListener('click', openPour);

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
function unlockOnInteraction(event) {
  if (!event.isTrusted || event.target.closest?.('#sound, .scene-sound')) return;
  pour.activateSound();
}
document.addEventListener('click', unlockOnInteraction, true);
document.addEventListener('keydown', unlockOnInteraction, true);

try {
  tick();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(tickTimer);
      pour.dismiss();
    } else {
      tick(true);
    }
  });
  window.addEventListener('pageshow', (event) => tick(event.persisted));
} catch (error) {
  notice.textContent = 'This browser could not load the world clock. Try a current browser to start the countdown.';
  notice.hidden = false;
  console.error(error);
}
