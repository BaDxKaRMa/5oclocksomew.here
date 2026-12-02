// The print, its paper border and the live landscape share a single camera move.
// Keep the print at its original aspect ratio, even on a tall phone.
export const TRAVEL_MS = 1050;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const easing = 'cubic-bezier(.43,.05,.21,1)';

function artworkGeometry(scene, card) {
  const art = card.querySelector('.postcard-art');
  const frame = art.getBoundingClientRect();
  const width = scene.clientWidth;
  const height = scene.clientHeight;
  const visibleWidth = Math.max(0, Math.min(frame.right, width) - Math.max(frame.left, 0));
  const visibleHeight = Math.max(0, Math.min(frame.bottom, height) - Math.max(frame.top, 0));
  if (!art.naturalWidth || !frame.width || visibleWidth * visibleHeight < frame.width * frame.height * .18) return;
  const matrix = new DOMMatrixReadOnly(getComputedStyle(card).transform);
  return {
    art, width, height,
    x: frame.left + frame.width / 2, y: frame.top + frame.height / 2,
    w: art.offsetWidth, h: art.offsetHeight, angle: Math.atan2(matrix.b, matrix.a),
  };
}

function addPaperCopy(scene, card, g) {
  const sheet = document.createElement('div');
  sheet.className = 'travel-sheet';
  sheet.inert = true;
  sheet.setAttribute('aria-hidden', 'true');
  sheet.style.width = g.w + 'px';
  sheet.style.height = g.h + 'px';
  const copy = card.cloneNode(true);
  for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
  const mark = copy.querySelector('.postcard-play');
  if (mark) mark.tabIndex = -1;
  Object.assign(copy.style, {
    width: card.offsetWidth + 'px', maxWidth: 'none', margin: '0', transform: 'none',
    left: -(g.art.offsetLeft + card.clientLeft) + 'px',
    top: -(g.art.offsetTop + card.clientTop) + 'px',
  });
  sheet.append(copy);
  scene.prepend(sheet);
  return sheet;
}

function cameraFrames(g) {
  const printScale = Math.max(g.width / g.w, g.height / g.h) * 1.006;
  const sceneScale = Math.max(g.w / g.width, g.h / g.height);
  const paper = [], aperture = [], landscape = [];
  // Sample the rotated corners together so the matte follows the edges of the paper.
  for (let step = 0; step <= 12; step++) {
    const t = step / 12;
    const x = g.x + (g.width / 2 - g.x) * t;
    const y = g.y + (g.height / 2 - g.y) * t;
    const scale = 1 + (printScale - 1) * t;
    const angle = g.angle * (1 - t);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const points = [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v]) => {
      const dx = u * g.w * scale, dy = v * g.h * scale;
      return (x + dx*cos - dy*sin).toFixed(2) + 'px ' + (y + dx*sin + dy*cos).toFixed(2) + 'px';
    });
    aperture.push({ clipPath: 'polygon(' + points.join(',') + ')' });
    paper.push({ transform: `translate(${x}px,${y}px) rotate(${angle}rad) scale(${scale}) translate(-50%,-50%)` });
    landscape.push({ transform: `translate(${x - g.width/2}px,${y - g.height/2}px) rotate(${angle}rad) scale(${sceneScale + (1-sceneScale)*t})` });
  }
  return { paper, aperture, landscape };
}

export function createPostcardTravel(scene) {
  const windowLayer = scene.querySelector('.scene-window');
  const frame = scene.querySelector('.scene-frame');
  const card = document.querySelector('main .postcard');
  let pass;

  function clear() {
    if (!pass) return;
    const old = pass;
    pass = undefined;
    for (const animation of old.animations) animation.cancel();
    old.sheet?.remove();
    card?.classList.remove('postcard-away');
    window.removeEventListener('resize', old.onResize);
  }

  function play(entering, done, fraction) {
    // Escape during an entrance retraces only the distance already travelled.
    if (pass && pass.entering !== entering) {
      pass.entering = entering;
      pass.done = done;
      for (const animation of pass.animations) animation.reverse();
      return;
    }
    clear();
    const g = !reducedMotion.matches && card && artworkGeometry(scene, card);
    const animations = [];
    const duration = g ? TRAVEL_MS : 210;
    const options = { duration, easing, fill:'both', direction:entering ? 'normal' : 'reverse' };
    const animate = (target, frames) => animations.push(target.animate(frames, options));
    let sheet;
    if (g) {
      sheet = addPaperCopy(scene, card, g);
      card.classList.add('postcard-away');
      const keys = cameraFrames(g);
      animate(sheet, keys.paper);
      animate(windowLayer, keys.aperture);
      animate(frame, keys.landscape);
      animate(windowLayer.querySelector('.scene-landscape'), [
        {transform:'scale(1.055)'}, {transform:'scale(1)'},
      ]);
      animate(windowLayer, [
        {opacity:0}, {opacity:0,offset:.16}, {opacity:1,offset:.74}, {opacity:1},
      ]);
      // Let the pint on the paper dissolve into the coastline before the real glass arrives.
      animate(frame.querySelector('.scene-artwork'), [
        {opacity:0,transform:'translateY(12px)'}, {opacity:0,transform:'translateY(12px)',offset:.72},
        {opacity:1,transform:'translateY(0)'},
      ]);
      for (const element of frame.querySelectorAll('.scene-bar,.scene-copy')) {
        animate(element, [{opacity:0}, {opacity:0,offset:.68}, {opacity:1,offset:.98}, {opacity:1}]);
      }
      const mark = sheet.querySelector('.postcard-play-mark');
      if (mark) animate(mark, [{opacity:1},{opacity:0,offset:.19},{opacity:0}]);
    } else {
      animate(windowLayer, [{opacity:0},{opacity:1}]);
    }
    const journey = { entering, done, sheet, animations, onResize: () => {
      const { entering, done } = journey;
      const lead = animations[0];
      const position = Math.min(1, Math.max(0, lead.currentTime / duration));
      const fraction = lead.effect.getTiming().direction === 'reverse' ? 1 - position : position;
      clear();
      play(entering, done, fraction);
    }};
    if (fraction !== undefined) {
      for (const animation of animations) animation.currentTime = duration * (entering ? fraction : 1 - fraction);
    }
    pass = journey;
    window.addEventListener('resize', journey.onResize, {once:true});
    animations[0].onfinish = () => {
      if (pass !== journey) return;
      clear();
      journey.done?.();
    };
  }

  return {
    enter: done => play(true, done),
    leave: done => play(false, done),
    cancel: clear,
  };
}
