function turnTile(tile, previous, next, delay) {
  const pack = document.createElement('span');
  pack.className = 'flap-pack';
  pack.setAttribute('aria-hidden', 'true');
  pack.style.setProperty('--flap-delay', `${delay}ms`);

  // Below the hinge the old digit stays put until the new lower leaf lands.
  for (const [side, glyph] of [['back', previous], ['out', previous], ['in', next]]) {
    const leaf = document.createElement('span');
    leaf.className = `flap-leaf flap-${side}`;
    leaf.dataset.glyph = glyph;
    pack.append(leaf);
  }
  pack.addEventListener('animationend', (event) => {
    if (event.animationName === 'flap-land') pack.remove();
  });
  tile.append(pack);
}

export function createFlipClock(clock) {
  const tiles = [...clock.querySelectorAll('.tile')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let previousSeconds;

  document.addEventListener('visibilitychange', () => {
    previousSeconds = undefined;
    for (const pack of clock.querySelectorAll('.flap-pack')) pack.remove();
  });

  return function showTime(seconds, city) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    const digits = String(minutes).padStart(2, '0') + String(rest).padStart(2, '0');
    const animate = previousSeconds === seconds + 1 && !document.hidden &&
      !reducedMotion.matches && !document.querySelector('dialog[open]');
    previousSeconds = seconds;
    tiles.forEach((tile, i) => {
      const previous = tile.textContent;
      if (previous === digits[i]) return;
      tile.textContent = digits[i];
      if (animate) turnTile(tile, previous, digits[i], (tiles.length - i - 1) * 14);
    });
    const label = `${minutes} minutes, ${rest} seconds until 5 PM in ${city}`;
    if (clock.getAttribute('aria-label') !== label) clock.setAttribute('aria-label', label);
  };
}
