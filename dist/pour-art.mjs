// One print composed of fixed glass, clipped liquid, and a separately pivoted can.
// The scene controller selects the pour, hold, or drain animation via data-phase.
const glass = 'M196 153C196 178 192 205 196 224C198 237 205 242 207 259L229 504Q230 523 244 529C275 542 348 543 377 529Q389 524 391 506L414 259C416 243 423 236 425 223C429 202 425 177 426 153Z';
const insideGlass = 'M202 154Q203 178 201 202Q199 228 207 239Q215 251 215 266L237 499Q239 513 248 517C277 528 346 528 373 516Q382 512 384 500L406 264Q407 248 415 235Q422 224 420 200L420 153Z';
const canBody = 'M-43 0Q-46 10 -51 17Q-53 21 -53 29L-53 167Q-52 174 -46 179L-43 184Q0 196 43 184L46 179Q52 174 53 167V29Q53 21 51 17Q46 10 43 0Z';

const bubbles = Array.from({length: 62}, (_, index) => {
  const column = index % 8;
  const x = [235, 251, 268, 287, 309, 339, 365, 388][column] + Math.sin(index * 2.3) * 6;
  const y = 232 + ((index * 79) % 302);
  const radius = 1.1 + ((index * 13) % 19) / 9;
  const duration = 1.6 + (column % 5) * .31;
  return `<circle class="pa-bubble" cx="${x.toFixed(1)}" cy="${y}" r="${radius.toFixed(1)}" style="--rise:${duration}s;--start:-${((index * .37) % duration).toFixed(2)}s"/>`;
}).join('');

export const pourArt = `
<svg class="pour-art" viewBox="0 0 520 570" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="pa-empty" x2="1" y2=".15" gradientUnits="objectBoundingBox">
      <stop stop-color="#9ac6b4" stop-opacity=".78"/><stop offset=".13" stop-color="#e3ead3" stop-opacity=".66"/>
      <stop offset=".43" stop-color="#fff3c7" stop-opacity=".34"/><stop offset=".76" stop-color="#d3d7a5" stop-opacity=".46"/>
      <stop offset="1" stop-color="#76a58d" stop-opacity=".81"/>
    </linearGradient>
    <linearGradient id="pa-amber">
      <stop stop-color="#aa471d"/><stop offset=".08" stop-color="#d1731b"/><stop offset=".25" stop-color="#ef9d21"/>
      <stop offset=".41" stop-color="#ffc247"/><stop offset=".62" stop-color="#efab26"/><stop offset=".84" stop-color="#d68119"/><stop offset="1" stop-color="#af4e16"/>
    </linearGradient>
    <linearGradient id="pa-depth" x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop stop-color="#ffb640" stop-opacity="0"/><stop offset=".45" stop-color="#e67c14" stop-opacity=".09"/>
      <stop offset="1" stop-color="#a74616" stop-opacity=".45"/>
    </linearGradient>
    <linearGradient id="pa-metal">
      <stop stop-color="#506c60"/><stop offset=".12" stop-color="#d4d2b0"/><stop offset=".28" stop-color="#ffefc1"/>
      <stop offset=".57" stop-color="#d9dcbd"/><stop offset=".8" stop-color="#97a38c"/><stop offset="1" stop-color="#5c7164"/>
    </linearGradient>
    <linearGradient id="pa-can-ink">
      <stop stop-color="#193f36"/><stop offset=".27" stop-color="#3b6951"/><stop offset=".5" stop-color="#27513f"/><stop offset="1" stop-color="#17382e"/>
    </linearGradient>
    <linearGradient id="pa-can-gold">
      <stop stop-color="#cc8f36"/><stop offset=".28" stop-color="#ffe5a1"/><stop offset=".58" stop-color="#f1c572"/><stop offset="1" stop-color="#bc8131"/>
    </linearGradient>
    <pattern id="pa-dots" width="6" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)">
      <circle cx="1" cy="1" r=".8" fill="#794615"/><circle cx="4" cy="3.5" r=".55" fill="#794615"/>
    </pattern>
    <pattern id="pa-froth" width="22" height="15" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="7" r="1.4" fill="#bf9c50"/><circle cx="17" cy="4" r=".8" fill="#d8ba79"/>
      <path d="M8 12q1.8 2.5 3.7-.2" fill="none" stroke="#c7a65e" stroke-width="1"/>
    </pattern>
    <clipPath id="pa-interior"><path d="${insideGlass}"/></clipPath>
    <clipPath id="pa-label"><path d="${canBody}"/></clipPath>
    <clipPath id="pa-stream-reveal"><rect class="pa-jet-mask" x="253" y="124" width="72" height="405"/></clipPath>
  </defs>

  <g class="pa-shadows" fill="#183929">
    <ellipse class="pa-glass-shadow" cx="314" cy="535" rx="113" ry="13" opacity=".2"/>
    <ellipse class="pa-can-shadow" cx="137" cy="541" rx="65" ry="8" opacity=".18"/>
  </g>

  <!-- Glass foot and open back rim stay visible through the beer. -->
  <g class="pa-vessel">
    <path d="${glass}" fill="url(#pa-empty)" stroke="#254838" stroke-width="4.8" stroke-linejoin="round"/>
    <ellipse cx="311" cy="153" rx="114" ry="14.5" fill="#d5dfc2" stroke="#264a39" stroke-width="4.1"/>
    <ellipse cx="311" cy="153.7" rx="107.5" ry="10" fill="#729883"/>
    <path d="M211 151.2c39-9.3 132-11.5 183-4.5" fill="none" stroke="#fff5cb" stroke-linecap="round" stroke-width="2.4"/>
    <path d="M224 157q75 10.8 166 .2" fill="none" stroke="#c7ceac" stroke-width="2.2"/>
  </g>

  <!-- The stream sits behind the rising surface, so its exposed length tracks the fill. -->
  <g class="pa-jet" clip-path="url(#pa-stream-reveal)">
    <path d="M266 126Q267 143 277 157C289 174 290 208 289 252L283 519Q290 528 300 519L296 251C296 198 295 174 283 154Q275 143 272 126Z" fill="#f7b536" stroke="#b87127" stroke-width="1.5"/>
    <path d="M269 131Q271 144 279 156C292 176 292 203 292 252L289 519" fill="none" stroke="#ffe49c" stroke-width="3"/>
    <path class="pa-stream-glints" d="M271 133Q273 149 282 160C294 182 293 220 293 255L291 516" fill="none" stroke="#fff0b3" stroke-width="2.3" stroke-dasharray="5 12 17 33" stroke-linecap="round"/>
  </g>
  <g class="pa-afterdrop" fill="#f4b648" stroke="#b87523" stroke-width="1.2">
    <path d="M274 132q-5 8-3 11q5 5 7-1q.4-3-4-10Z"/>
  </g>

  <g class="pa-vessel">
    <g clip-path="url(#pa-interior)">
      <g class="pa-level">
        <g class="pa-rock">
          <path d="M119 172Q190 164 260 174T396 173T510 174V823H119Z" fill="url(#pa-amber)"/>
          <path d="M117 181H511V538H117Z" fill="url(#pa-depth)"/>
          <path d="M202 186l39 327 12 9-19-337Z" fill="#ffd867" opacity=".55"/>
          <path d="M377 187l-25 341 19-7 35-336Z" fill="#a75716" opacity=".21"/>
          <path d="M399 183l-20 327 16-5 33-322Z" fill="url(#pa-dots)" opacity=".55"/>
          <g fill="#ffe49a" stroke="#fff0b3" stroke-width=".35">${bubbles}</g>
          <g class="pa-head">
            <path d="M117 157q32-7 65 0t70-2 71 1 72-1 74 2l46 2v43q-31 10-54 0c-11 0-16 8-23 9q-10 1-13-6c-7-7-13 3-19 6q-8 5-14-1c-6-9-13 1-23-1-6-2-8-6-15-4-7 2-7 12-14 13-7 1-6-9-10-10-6-1-12 8-21 7-10-1-12-9-18-9-8 0-10 5-20 3q-9-3-13-3c-9 0-10 12-16 11-6-.6-5-9-9-9-10-1-12 3-24 2l-64 2Z" fill="#bc7f29" opacity=".72"/>
            <path d="M117 153q34-8 65 0t70 0 71 1 72-2 74 1l46 2v40q-31 10-54 0c-11 0-16 8-23 9q-10 1-13-6c-7-7-13 3-19 6q-8 5-14-1c-6-9-13 1-23-1-6-2-8-6-15-4-7 2-7 12-14 13-7 1-6-9-10-10-6-1-12 8-21 7-10-1-12-9-18-9-8 0-10 5-20 3q-9-3-13-3c-9 0-10 12-16 11-6-.6-5-9-9-9-10-1-12 3-24 2l-64 2Z" fill="#f8e8bc"/>
            <path d="M119 154q62-8 135 0t140-1 117 0v29q-82 10-132 0t-115 2-145-4Z" fill="#fff5d7"/>
            <path d="M129 185q62 10 118 2t123 2 133-1" stroke="url(#pa-froth)" stroke-width="18" fill="none"/>
          </g>
        </g>
      </g>
      <g class="pa-lacing" fill="none" stroke="#fff4d1" stroke-linecap="round">
        <path d="M204 220q7 5 18 4m8 3 6-1m148 2q12 0 21-3M213 291q10 5 19 3m126 2 7-1m5 0q13-1 26-5M225 365q5 3 11 3m115 2q21 0 34-5" stroke-width="2.2" stroke-dasharray="4 3 7 1 2 4"/>
        <path d="M213 225v7m180 63v4m-18 74v3" stroke-width="2.1"/>
      </g>
    </g>

    <!-- Foam bulges above the rim only as the glass gets full. -->
    <g class="pa-crown">
      <path d="M201 151c-1-8 11-16 21-13 5-10 17-13 29-10 7-11 24-10 34-6 12-10 29-11 41-4 15-7 32-4 39 6 13-3 24 1 31 8 15-1 24 8 24 18-6 11-51 16-109 16-59 0-96-4-110-15Z" fill="#f5dfab" stroke="#34513e" stroke-width="3"/>
      <path d="M204 149c3-8 11-12 19-9q10-17 28-10c8-11 22-11 33-5 13-12 31-10 42-4 16-6 30-4 39 7 14-2 23 2 30 10q14-2 21 10c-24 6-41 1-61 4q-31 6-55 1c-23-7-40 0-54-1q-19-3-42-3Z" fill="#fff6d9"/>
      <path d="M226 138q10-7 18-2m22-7q7-3 14 0m18-3q9-4 17 0m34 1q8 1 12 7m25 9q10-4 17 3" fill="none" stroke="#d7bd80" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M210 146q50 14 102 7t99-6q-8 13-103 14t-98-15Z" fill="url(#pa-froth)" opacity=".72"/>
    </g>

    <path d="M198 155q8 11 91 14m20 1q76 1 105-10" fill="none" stroke="#fff4ce" stroke-width="3" stroke-linecap="round" opacity=".95"/>
    <path d="M199 157q9 11 90 13m32 .5q67-.7 96-10" fill="none" stroke="#49644a" stroke-width="1.25" stroke-linecap="round" opacity=".86"/>
    <!-- Edges, rolled lip, highlights and refractions are printed over the fill. -->
    <path d="M202 170c3 27-4 44 4 63 7 14 9 21 10 36l20 215" fill="none" stroke="#f9efca" stroke-width="5" stroke-linecap="round" opacity=".82"/>
    <path d="M215 176q0 29 1 44m15 55 14 146" fill="none" stroke="#fff9dc" stroke-width="6.5" stroke-linecap="round" opacity=".79"/>
    <path d="M228 291l10 103m10 76 3 25m157-315q4 28-3 48" fill="none" stroke="#fff4c7" stroke-width="2.1" stroke-linecap="round" opacity=".85"/>
    <path d="M419 172q5 43-4 62-7 13-8 24l-23 244" fill="none" stroke="#506448" stroke-width="3.5" stroke-linecap="round" opacity=".76"/>
    <path d="M387 493l19-200" fill="none" stroke="#fff2c2" stroke-width="3.4" stroke-linecap="round" opacity=".82"/>
    <path d="M231 501q2 20 15 23c29 11 97 12 131-2q10-4 12-15l-1 8q-3 11-13 14c-32 12-102 12-130 0q-12-3-14-17Z" fill="#527666" opacity=".88"/>
    <path d="M244 518q62 20 130-.5m-119 11q41 9 80 5" fill="none" stroke="#fff3d2" stroke-width="2.8" stroke-linecap="round"/>
    <!-- Small etched brewery mark on the glass. -->
    <g transform="translate(312 344)" fill="none" stroke="#fff6ce" opacity=".74">
      <circle r="29" stroke-width="1.6"/><circle r="25.8" stroke-width=".7"/>
      <path d="M-14 1a14 14 0 0 1 28 0Z" fill="#fff6ce" stroke="none"/>
      <path d="M0-20v3m-11-1 2 3m-10 3 3 2m27-8-2 3m9 4-3 2M-18 5q9-3 18 0t18 0m-33 5q8-3 15 0t14 0m-23 5q6-2 11 0t6 0" stroke-width="1.9" stroke-linecap="round"/>
    </g>
  </g>

  <g class="pa-can">
    <path d="${canBody}" fill="url(#pa-metal)" stroke="#294334" stroke-width="3.7"/>
    <g clip-path="url(#pa-label)">
      <path d="M-55 20q54 12 110 0v148q-47 12-110 0Z" fill="url(#pa-can-gold)"/>
      <path d="M-55 39q51 12 110 .5v104q-45 15-110 0Z" fill="url(#pa-can-ink)"/>
      <path d="M-55 30q54 12 110 0m-110 122q60 12 110-.5M-55 35q54 12 110 0" fill="none" stroke="#a05c22" stroke-width="1.6"/>
      <path d="M-50 46l6 1v94l-6-1Z" fill="#79a07b" opacity=".5"/>
      <path d="M30 29l25-5v144l-25 6Z" fill="url(#pa-dots)" opacity=".57"/>
      <g fill="#ffdf92" text-anchor="middle" font-family="'Barlow Condensed',Impact,sans-serif" font-weight="700">
        <path d="M-16 64q15-14 32 0" fill="none" stroke="#edbd64" stroke-width="1.7"/>
        <text x="0" y="113" font-size="60" font-style="italic">5</text>
        <text x="0" y="128" font-size="14" letter-spacing="1.2">O’CLOCK</text>
      </g>
      <path d="M-26 134q28 6 52 0" fill="none" stroke="#edbd64" stroke-width="1.5"/>
      <text x="0" y="166" text-anchor="middle" fill="#354631" font-family="'Barlow Condensed',Impact,sans-serif" font-weight="700" font-size="11" letter-spacing="2.8">LAGER</text>
      <path d="M-48 22v142m93-140v139" stroke="#f9e4ad" stroke-width="1.6" opacity=".6"/>
    </g>
    <path d="M-44 179q37 10 88 0m-83 5q35 8 77 0M-47 12q42 12 94 0" fill="none" stroke="#6e8270" stroke-width="1.9" stroke-linecap="round"/>
    <ellipse cy="-.7" rx="44" ry="9.7" fill="url(#pa-metal)" stroke="#284938" stroke-width="3"/>
    <ellipse cy="-1.2" rx="37" ry="6.5" fill="none" stroke="#6f8170" stroke-width="1.25"/>
    <ellipse class="pa-mouth" cx="21" cy="-1" rx="10.3" ry="4" fill="#304b3d"/>
    <g class="pa-tab">
      <path d="M-13-4q-7 1-7 4 1 5 13 5l16-2q7-1 7-4-1-4-12-5Z" fill="#dfe2c7" stroke="#586b59" stroke-width="1.6"/>
      <ellipse cx="-7" cy="-.6" rx="6" ry="2.3" fill="#788675"/><circle cx="6" cy="-1" r="1.5" fill="#85967f"/>
    </g>
    <g class="pa-crack" fill="none" stroke="#fff3b2" stroke-linecap="round" stroke-width="2.5">
      <path d="M6-17 3-28m14 10 3-17m7 19 9-12"/>
    </g>
  </g>
</svg>`;
