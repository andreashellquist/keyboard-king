/**
 * Keyboard King — app shell: screens, round state machine, event wiring.
 * No framework, no build step — plain DOM strings + delegated listeners.
 */

const PRAISE = ['Mål!', 'Snyggt spelat!', 'Vilken teknik!', 'Toppenpass!', 'Grymt!', 'Proffsigt!', 'Vad bra!'];

let PROFILE = kkLoadState();
let ROUND = null; // transient round state, see startRound()
let SCREEN = 'menu';
const STORAGE_OK = kkStorageWorks();
// Phones/tablets with no hardware keyboard can't send keydown events for
// typing practice — say so up front instead of a silently dead game.
const TOUCH_ONLY = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

const appEl = document.getElementById('app');

function saveProfile() { kkSaveState(PROFILE); }

function levelById(id) { return KK_LEVELS.find((l) => l.id === id); }
function levelIndex(id) { return KK_LEVELS.findIndex((l) => l.id === id); }

function masteryMapFor(level) { return PROFILE.mastery[level.masteryKey]; }

function avatarIcon() {
  const a = KK_AVATARS.find((x) => x.id === PROFILE.avatar) || KK_AVATARS[0];
  return a.icon;
}
function equippedFrameCss() {
  const c = KK_COSMETICS.find((x) => x.id === PROFILE.cosmetics.equipped);
  return c ? c.css : '';
}

function starsMarkup(n, max = 3) {
  let s = '';
  for (let i = 0; i < max; i++) s += i < n ? '⭐' : '☆';
  return s;
}

/* ───────────────────────── MENU ───────────────────────── */

function renderMenu() {
  SCREEN = 'menu';
  ROUND = null;

  // Highest speed crest across all levels — a single decorative chip, shown
  // once the child has one qualifying round anywhere (docs/PROGRESSION.md §3.6).
  const perLevel = KK_LEVELS.map((l) => PROFILE.stats.perLevel[l.id]);
  const anyBaseline = perLevel.some((st) => st.baselineCps > 0);
  const topSpeedTier = Math.max(-1, ...perLevel.map((st) => st.speedTier));
  const crest = anyBaseline ? KK_SPEED_TIERS[Math.max(0, topSpeedTier)] : null;

  appEl.innerHTML = `
    <h1 class="title">⌨️⚽ Tangentbordsligan</h1>
    <p class="subtitle">Träna på att skriva – bli proffs på tangentbordet!</p>
    ${STORAGE_OK ? '' : `
      <p class="save-warn" role="status">
        ⚠️ Det går inte att spara här. Öppna spelet från en webbadress
        (http/https), inte en fil, så att dina poäng sparas.
      </p>`}
    ${TOUCH_ONLY ? `
      <p class="save-warn" role="status">
        ⌨️ Tangentbordsligan spelas med ett riktigt tangentbord. Koppla in
        ett tangentbord, eller spela på en dator.
      </p>` : ''}

    <div class="avatar-row" role="group" aria-label="Välj din figur">
      ${KK_AVATARS.map((a) => `
        <button class="avatar-btn ${a.id === PROFILE.avatar ? 'selected ' + equippedFrameCss() : ''}" data-avatar="${a.id}" aria-pressed="${a.id === PROFILE.avatar}">
          <span aria-hidden="true">${a.icon}</span>
          <span class="avatar-label">${a.label}</span>
        </button>`).join('')}
    </div>

    <div class="stats-pill">
      <span>⚽ <b>${PROFILE.crowns}</b> poäng</span>
      ${crest ? `<span class="crest-chip">${crest.icon} ${crest.name}</span>` : ''}
    </div>

    <button class="btn btn-gold" id="btn-play">Spela</button>
    <div class="menu-links">
      <button class="link-btn" id="btn-fingers">✋ Fingerguide</button>
      <button class="link-btn" id="btn-map">⚽ Spelplanen</button>
      <button class="link-btn" id="btn-shop">🎽 Klubbshop</button>
      <button class="icon-btn" id="btn-mute" aria-pressed="${PROFILE.muted}" aria-label="${PROFILE.muted ? 'Sätt på ljud' : 'Stäng av ljud'}">${PROFILE.muted ? '🔇' : '🔊'}</button>
    </div>
    <button class="link-btn tiny" id="btn-reset">Nollställ framsteg</button>
  `;

  appEl.querySelectorAll('[data-avatar]').forEach((btn) => {
    btn.addEventListener('click', () => {
      PROFILE.avatar = btn.dataset.avatar;
      saveProfile();
      renderMenu();
    });
  });
  document.getElementById('btn-play').addEventListener('click', renderLevels);
  document.getElementById('btn-fingers').addEventListener('click', () => renderFingerGuide());
  document.getElementById('btn-map').addEventListener('click', renderMap);
  document.getElementById('btn-shop').addEventListener('click', renderShop);
  document.getElementById('btn-mute').addEventListener('click', () => {
    PROFILE.muted = !PROFILE.muted;
    KKSfx.setMuted(PROFILE.muted);
    saveProfile();
    renderMenu();
  });
  document.getElementById('btn-reset').addEventListener('click', () => {
    if (window.confirm('Nollställa alla framsteg? Det går inte att ångra.')) {
      PROFILE = kkDefaultState();
      saveProfile();
      renderMenu();
    }
  });
}

/* ───────────────────────── LEVEL SELECT ───────────────────────── */

function renderLevels() {
  SCREEN = 'levels';
  const cards = KK_LEVELS.map((level, i) => {
    const unlocked = PROFILE.unlocked.includes(level.id);
    const stars = PROFILE.bestStars[level.id] || 0;
    const prevName = i > 0 ? KK_LEVELS[i - 1].name : '';
    return `
      <button class="level-card ${unlocked ? '' : 'locked'}" data-level="${level.id}" ${unlocked ? '' : 'disabled'}>
        <span class="level-icon" aria-hidden="true">${level.icon}</span>
        <span class="level-name">${level.name}</span>
        <span class="level-tagline">${level.tagline}</span>
        ${unlocked
          ? `<span class="level-stars">${stars ? starsMarkup(stars) : ' '}</span>`
          : `<span class="level-lock-msg">🔒 Klara ${prevName} först</span>`}
      </button>`;
  }).join('');

  appEl.innerHTML = `
    <h1 class="title">Välj ett träningspass</h1>
    <p class="subtitle">Välj var du vill träna idag</p>
    <div class="level-grid">${cards}</div>
    <button class="link-btn" id="btn-back">← Tillbaka</button>
  `;

  appEl.querySelectorAll('[data-level]:not(:disabled)').forEach((btn) => {
    btn.addEventListener('click', () => startRound(btn.dataset.level));
  });
  document.getElementById('btn-back').addEventListener('click', renderMenu);
}

/* ───────────────────────── FINGER GUIDE ───────────────────────── */

/**
 * How to place your hands before you type a single key. Reachable any time
 * from the menu, and shown once automatically before the first Home Row
 * round (`onContinue` is the "now start the round" callback in that case).
 */
function renderFingerGuide(onContinue) {
  SCREEN = 'fingerguide';
  ROUND = null;

  const shortFinger = { pinky: 'lill<wbr>finger', ring: 'ring<wbr>finger', middle: 'lång<wbr>finger', index: 'pek<wbr>finger' };
  const keyCells = KK_HOME_BASE.map((p, i) => `
    <div class="fg-key ${p.bump ? 'bump' : ''} ${i === 4 ? 'split' : ''}">
      <span class="fg-cap">${p.key === 'ö' ? 'Ö' : p.key.toUpperCase()}</span>
      <span class="fg-finger">${shortFinger[p.finger]}</span>
    </div>`).join('');

  appEl.innerHTML = `
    <h1 class="title">✋ Fingrarnas hemmaplan</h1>
    <p class="subtitle">Här bor dina fingrar. Kom alltid tillbaka hit.</p>

    <div class="fg-hands">
      <div class="fg-hand-labels">
        <span>Vänster hand</span>
        <span>Höger hand</span>
      </div>
      <div class="fg-row">${keyCells}</div>
    </div>
    <p class="fg-thumbs">Båda tummarna vilar på <b>mellanslag</b> 👍</p>

    <ul class="fg-tips">
      <li>Känn den lilla kanten på <b>F</b> och <b>J</b> – så hittar du hem utan att titta.</li>
      <li>Böj fingrarna mjukt, som när du håller en liten boll.</li>
      <li>Sträck dig efter en tangent långt bort, och låt fingret falla rakt tillbaka till sin hemtangent.</li>
      <li>Försök att inte kika på tangentbordet – låt fingrarna komma ihåg.</li>
    </ul>

    <button class="btn btn-gold" id="fg-go">${onContinue ? 'Börja skriva →' : 'Okej!'}</button>
  `;

  document.getElementById('fg-go').addEventListener('click', onContinue || renderMenu);
}

/* ───────────────────────── GAME ROUND ───────────────────────── */

function startRound(levelId) {
  // First time into Home Row: teach the hand position before any typing.
  if (levelId === 'homerow' && !PROFILE.seenFingerGuide) {
    renderFingerGuide(() => {
      PROFILE.seenFingerGuide = true;
      saveProfile();
      beginRound(levelId);
    });
    return;
  }
  beginRound(levelId);
}

function beginRound(levelId) {
  const level = levelById(levelId);
  const masteryMap = masteryMapFor(level);
  const items = kkComposeRound(level.pool, masteryMap, KK_ROUND_SIZE);
  ROUND = {
    // Working copies, committed to PROFILE only in finishRound() — leaving
    // mid-round (← Meny) must not write any progress (docs/PROGRESSION.md).
    mastery: JSON.parse(JSON.stringify(masteryMap)),
    keyTimes: { ...PROFILE.stats.keyTimes },
    levelId,
    level,
    items,
    index: 0,
    typedIndex: 0,
    missCount: 0,
    dotStates: items.map(() => 'pending'),
    streak: 0,
    tally: { first: 0, retry: 0, struggle: 0 },
    touchedItems: [],
    feedback: null,
    hint: null,
    shakeToken: 0,
    shakeShown: 0,
    pendingAdvance: false,
    advanceTimer: null,
    // Progression instrumentation (silent — see docs/PROGRESSION.md Phase 1).
    msActive: 0,
    lastKeyAt: 0,
    correctChars: 0,
    itemStartAt: 0,
    itemTimes: [],
    bestStreakThisRound: 0,
    itemShownAt: 0, // when the current prompt was painted — for per-key reaction time (Phase 4)
  };
  KKSfx.unlock();
  SCREEN = 'game';
  renderGame();
  ROUND.itemShownAt = performance.now();
}

function currentItem() { return ROUND.items[ROUND.index]; }
function expectedChar() {
  const item = currentItem();
  return ROUND.level.kind === 'char' ? item : item[ROUND.typedIndex];
}

const KK_HAND_LABEL = { left: 'vänstra', right: 'högra', either: '' };

function buildHint(ch) {
  const info = KK_FINGER_MAP[ch];
  if (!info) return null;
  if (ch === ' ') return 'Tryck på mellanslag med tummen! 👍';
  const label = KK_FINGER_LABEL[info.finger];
  return `Prova med det ${KK_HAND_LABEL[info.hand]} ${label}! 👉`;
}

function handleKeydown(e) {
  if (SCREEN !== 'game' || !ROUND) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (ROUND.pendingAdvance) return; // ignore keystrokes while celebrating

  let key = null;
  if (e.key === ' ' || e.key === 'Spacebar') key = ' ';
  else if (e.key.length === 1) key = e.key.toLowerCase();
  else return;

  if (key === ' ') e.preventDefault();
  // A held-down key auto-repeats; only the first press counts, so a child
  // resting a finger never racks up a string of misses.
  if (e.repeat) return;

  // Silent timing capture (docs/PROGRESSION.md Phase 1): sum inter-key gaps,
  // dropping any pause longer than KK_IDLE_CAP_MS so a distracted child is
  // never effectively rushed. Nothing here renders.
  const now = performance.now();
  if (ROUND.lastKeyAt) {
    const gap = now - ROUND.lastKeyAt;
    if (gap <= KK_IDLE_CAP_MS) ROUND.msActive += gap;
  }
  ROUND.lastKeyAt = now;
  if (!ROUND.itemStartAt) ROUND.itemStartAt = now;

  const expected = expectedChar();
  if (key === expected) {
    if (ROUND.level.kind === 'char') {
      ROUND.correctChars++;
      completeItem();
    } else {
      ROUND.correctChars++;
      ROUND.typedIndex++;
      if (ROUND.typedIndex >= currentItem().length) {
        completeItem();
      } else {
        KKSfx.tick();
        ROUND.hint = null;
        renderGame();
      }
    }
  } else {
    ROUND.missCount++;
    ROUND.streak = 0;
    ROUND.shakeToken++;
    ROUND.hint = buildHint(expected);
    KKSfx.miss();
    renderGame();
  }
}

function completeItem() {
  const item = currentItem();
  const outcome = ROUND.missCount === 0 ? 'first' : ROUND.missCount <= 2 ? 'retry' : 'struggle';
  const masteryMap = ROUND.mastery;
  kkUpdateMastery(masteryMap, item, outcome);
  ROUND.touchedItems.push({ item, box: masteryMap[item].box, outcome });
  ROUND.tally[outcome]++;
  ROUND.dotStates[ROUND.index] = outcome === 'first' ? 'first' : 'retry';

  if (ROUND.itemStartAt) ROUND.itemTimes.push(performance.now() - ROUND.itemStartAt);
  ROUND.itemStartAt = 0;

  // Per-key fastest clean reaction time, char levels only (Phase 4 →
  // Kingdom Map). Only a first-try single key counts; ignore implausible
  // spans (tab-away, a very early accidental press).
  if (ROUND.level.kind === 'char' && outcome === 'first' && ROUND.itemShownAt) {
    const react = performance.now() - ROUND.itemShownAt;
    if (react >= 60 && react <= 8000) {
      const prev = ROUND.keyTimes[item];
      if (!prev || react < prev) ROUND.keyTimes[item] = Math.round(react);
    }
  }

  if (outcome === 'first') {
    ROUND.streak++;
    if (ROUND.streak > ROUND.bestStreakThisRound) ROUND.bestStreakThisRound = ROUND.streak;
    KKSfx.correct();
    if (ROUND.streak === 3 || ROUND.streak === 5 || ROUND.streak >= 8) {
      KKSfx.streak();
      KKConfetti.burst(24);
    }
    ROUND.feedback = { text: PRAISE[Math.floor(Math.random() * PRAISE.length)], cls: 'first' };
  } else {
    ROUND.streak = 0;
    KKSfx.correctRetry();
    ROUND.feedback = { text: 'Bra räddning!', cls: 'retry' };
  }
  ROUND.hint = null;
  ROUND.pendingAdvance = true;
  renderGame();

  const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 350 : 650;
  ROUND.advanceTimer = setTimeout(advance, delay);
}

function advance() {
  clearTimeout(ROUND.advanceTimer);
  ROUND.advanceTimer = null;
  ROUND.pendingAdvance = false;
  ROUND.index++;
  ROUND.typedIndex = 0;
  ROUND.missCount = 0;
  ROUND.itemStartAt = 0; // think-time before the next item is not typing time
  ROUND.feedback = null;
  ROUND.hint = null;
  if (ROUND.index >= ROUND.items.length) { finishRound(); return; }
  renderGame();
  ROUND.itemShownAt = performance.now();
}

function skipAdvance() {
  if (ROUND && ROUND.pendingAdvance) advance();
}

function finishRound() {
  const { tally, levelId } = ROUND;
  const total = ROUND.items.length;
  const ratio = tally.first / total;
  const stars = ratio >= 0.8 ? 3 : ratio >= 0.5 ? 2 : 1;
  const crownsEarned = tally.first * 2 + tally.retry * 1 + tally.struggle * 1;

  PROFILE.mastery[ROUND.level.masteryKey] = ROUND.mastery;
  PROFILE.stats.keyTimes = ROUND.keyTimes;
  PROFILE.bestStars[levelId] = Math.max(PROFILE.bestStars[levelId] || 0, stars);
  const idx = levelIndex(levelId);
  const next = KK_LEVELS[idx + 1];
  if (next && !PROFILE.unlocked.includes(next.id)) PROFILE.unlocked.push(next.id);

  // Progression recording (docs/PROGRESSION.md §1, §3): personal bests +
  // tiers are ratcheted into PROFILE.stats and any tier / personal-best
  // crown bonus is added on top of the per-round crowns.
  const secActive = Math.max(ROUND.msActive / 1000, 0.001);
  const cps = ROUND.correctChars / secActive;
  const delta = kkRecordRound(PROFILE, levelId, {
    cps,
    firstTryRatio: ratio,
    bestStreak: ROUND.bestStreakThisRound,
    itemCount: total,
  });
  const { steady } = kkRoundSmoothness(ROUND.itemTimes, ROUND.items.map((it) => it.length), ratio);
  const steadyBonus = steady ? 2 : 0;
  const crownsTotal = crownsEarned + delta.bonusCrowns + steadyBonus;
  PROFILE.crowns += crownsTotal;
  if (/[?&]debug\b/.test(location.search)) {
    console.log('[kk] round recorded', { cps: cps.toFixed(2), ratio: ratio.toFixed(2), steady, delta, stats: PROFILE.stats.perLevel[levelId] });
  }

  saveProfile();

  KKSfx.roundDone(stars - 1);
  KKConfetti.burst(stars >= 2 ? 90 : 50);
  const celebrate = delta.newBestCps || delta.newBestFirstTry || delta.newBestStreak
    || delta.speedRungReached >= 0 || delta.accRungReached >= 0;
  if (celebrate) setTimeout(() => KKSfx.personalBest(), 260);

  renderResult({
    stars,
    crownsEarned: crownsTotal,
    levelId,
    next: next && PROFILE.unlocked.includes(next.id) ? next : null,
    delta,
    steady,
    levelStat: PROFILE.stats.perLevel[levelId],
  });
}

function renderGame() {
  const level = ROUND.level;
  const item = currentItem();
  const expected = expectedChar();

  const dots = ROUND.dotStates.map((st, i) => {
    const cls = ['rdot', st !== 'pending' ? st : '', i === ROUND.index ? 'current' : ''].filter(Boolean).join(' ');
    return `<span class="${cls}"></span>`;
  }).join('');

  let promptInner;
  if (level.kind === 'char') {
    promptInner = `<div class="prompt-char">${item === ' ' ? '␣' : item}</div>`;
  } else {
    promptInner = `<div class="prompt-text">${item.split('').map((ch, i) => {
      const cls = i < ROUND.typedIndex ? 'done' : i === ROUND.typedIndex ? 'next' : '';
      const displayCh = ch === ' ' ? '&nbsp;' : ch;
      return `<span class="ch ${cls}${ch === ' ' ? ' sp' : ''}">${displayCh}</span>`;
    }).join('')}</div>`;
  }
  const promptHtml = `<div class="prompt-box">${promptInner}</div>`;

  const kbdRows = KK_KEYBOARD_ROWS.map((row) => `
    <div class="kbd-row">
      ${row.map((k) => `<span class="kbd-key ${KK_HOMEROW.includes(k) ? 'home' : ''} ${k === expected ? 'next' : ''}">${k}</span>`).join('')}
    </div>`).join('');
  const spaceRow = level.kind === 'text'
    ? `<div class="kbd-row"><span class="kbd-key ${expected === ' ' ? 'next' : ''}" style="width:min(50vw,240px)">mellanslag</span></div>`
    : '';

  appEl.innerHTML = `
    <div class="top-row">
      <button class="link-btn tiny" id="btn-exit">← Meny</button>
      <span class="streak-chip">🔥 ${ROUND.streak} i rad</span>
    </div>
    <div class="round-bar">
      <span>${level.icon} ${level.name}</span>
      <div class="round-dots" aria-hidden="true">${dots}</div>
    </div>

    <div class="stage" id="stage">
      ${promptHtml}
      ${ROUND.pendingAdvance ? '<p class="skip-hint">tryck för att fortsätta</p>' : ''}
    </div>

    <div class="hint-slot">
      ${ROUND.hint ? `<div class="hint-card">${ROUND.hint}</div>` : ''}
    </div>

    <p class="feedback ${ROUND.feedback ? ROUND.feedback.cls : ''}" aria-live="polite">${ROUND.feedback ? ROUND.feedback.text : ' '}</p>

    <div class="kbd" aria-hidden="true">
      ${kbdRows}
      ${spaceRow}
    </div>
  `;

  const stageEl = document.getElementById('stage');
  if (ROUND.shakeToken !== ROUND.shakeShown) {
    ROUND.shakeShown = ROUND.shakeToken;
    stageEl.classList.add('shake');
    setTimeout(() => stageEl.classList.remove('shake'), 300);
  }
  stageEl.addEventListener('click', skipAdvance);

  document.getElementById('btn-exit').addEventListener('click', () => {
    if (ROUND && ROUND.advanceTimer) clearTimeout(ROUND.advanceTimer);
    renderLevels();
  });
}

/* ───────────────────────── RESULT ───────────────────────── */

/**
 * "Dina framsteg" block for the result screen (docs/PROGRESSION.md §3.3):
 * up to two priority banners — personal best, then tier-up, then
 * faster-than-last — over a speed pace-ribbon that only ever fills. When
 * nothing was beaten, just a calm status line + the ribbon. Never a
 * slower-than-last line, never red.
 */
function kkProgressBlockHtml(delta, st, level, steady) {
  if (!delta || !st) return '';
  const banners = [];

  for (const m of delta.milestonesHit || []) {
    banners.push({ cls: 'milestone', text: `Milstolpe! ${m.label} 🏅`, crowns: m.crowns });
  }

  if (delta.newBestFirstTry) {
    banners.push({ cls: 'pb', text: `Nytt rekord! Ditt renaste pass på ${level.name} hittills 💎` });
  } else if (delta.newBestCps) {
    banners.push({ cls: 'pb', text: `Nytt rekord! Snabbare än någonsin på ${level.name} ⚡` });
  }
  if (delta.newBestStreak) {
    banners.push({ cls: 'pb', text: `Nytt rekord: ${st.bestStreak} i rad utan miss 🔥` });
  }
  if (delta.accRungReached >= 0) {
    const t = KK_ACC_TIERS[delta.accRungReached];
    banners.push({ cls: 'tier', text: `Du nådde ${t.name} ${t.icon} på ${level.name}!`, crowns: delta.accBonus });
  }
  if (delta.speedRungReached >= 0) {
    const t = KK_SPEED_TIERS[delta.speedRungReached];
    banners.push({ cls: 'tier', text: `Du nådde ${t.name} ${t.icon} på ${level.name}!`, crowns: delta.speedBonus });
  }
  if (delta.faster && !delta.newBestCps) {
    banners.push({ cls: 'faster', text: 'Lite snabbare än förra gången ⚡' });
  }
  if (steady) {
    banners.push({ cls: 'faster', text: 'Jämna händer! Fin rytm 🎵', crowns: 2 });
  }

  const shown = banners.slice(0, 2);
  const pace = kkSpeedPace(st);

  let paceLabel;
  if (pace.atTop) paceLabel = 'Världsstjärna ⭐ — du flyger!';
  else paceLabel = `På väg mot ${pace.next.name} ${pace.next.icon}`;

  const calm = shown.length === 0
    ? `<p class="pb-banner calm">${level.name}-fart: ${pace.cur ? pace.cur.name + ' ' + pace.cur.icon : 'Nykomling 🐣'} — fortsätt så!</p>`
    : '';

  return `
    <div class="progress-block">
      ${shown.map((b) => `<p class="pb-banner ${b.cls}">${b.text}${b.crowns ? ` <span class="pb-crowns">+${b.crowns} ⚽</span>` : ''}</p>`).join('')}
      ${calm}
      <div class="pace">
        <p class="pace-label">${paceLabel}</p>
        <div class="pace-track"><div class="pace-fill" style="width:${Math.round(pace.fill * 100)}%"></div></div>
      </div>
    </div>`;
}

function renderResult({ stars, crownsEarned, levelId, next, delta, steady, levelStat }) {
  SCREEN = 'result';
  const level = levelById(levelId);
  const flawless = ROUND.tally.first === ROUND.items.length;
  const msg = stars === 3
    ? (flawless ? 'Felfritt! Du spelar i proffsligan.' : 'Toppenpass! Du spelar i proffsligan.')
    : stars === 2
      ? 'Bra pass – lite mer träning så sitter allt.'
      : 'Bra kämpat! Varje pass gör dig bättre.';

  // Only items that actually needed a retry this round — a flawless round
  // shouldn't come with a "but here's what's still wrong" list.
  const troubleByItem = new Map();
  for (const t of ROUND.touchedItems) {
    if (t.outcome === 'first') continue;
    const existing = troubleByItem.get(t.item);
    if (!existing || t.box < existing.box) troubleByItem.set(t.item, t);
  }
  const practice = [...troubleByItem.values()]
    .sort((a, b) => a.box - b.box)
    .slice(0, 3)
    .map((t) => t.item);

  appEl.innerHTML = `
    <div class="result-card">
      <p class="result-title">${level.icon} ${level.name} klar!</p>
      <p class="result-stars">${starsMarkup(stars)}</p>
      <p class="result-crowns">+${crownsEarned} ⚽</p>
      <p class="result-msg">${msg}</p>
      ${kkProgressBlockHtml(delta, levelStat, level, steady)}
      ${practice.length ? `
        <div class="practice-block">
          <p class="practice-label">Fortsätt träna på:</p>
          <ul class="practice-list">${practice.map((p) => `<li>${p}</li>`).join('')}</ul>
        </div>` : ''}
      <div class="result-btns">
        <button class="btn btn-gold" id="btn-again">Spela igen</button>
        ${next ? `<button class="btn btn-white" id="btn-next">${next.icon} ${next.name}</button>` : ''}
      </div>
      <button class="link-btn tiny" id="btn-menu" style="margin-top:12px">Till menyn</button>
    </div>
  `;

  document.getElementById('btn-again').addEventListener('click', () => startRound(levelId));
  if (next) document.getElementById('btn-next').addEventListener('click', () => startRound(next.id));
  document.getElementById('btn-menu').addEventListener('click', renderMenu);
}

/* ───────────────────────── SHOP (crown sink) ───────────────────────── */

/**
 * Decorative avatar frames bought with crowns (docs/PROGRESSION.md §3.8).
 * Hard rule: never show a wall of prices a child can't reach — only what
 * they can afford now, plus exactly one next-goal item with a fill-only
 * bar. Frames never gate anything; equipping is free; buying can't take
 * crowns below zero.
 */
function renderShop() {
  SCREEN = 'shop';
  ROUND = null;

  const { owned, equipped } = PROFILE.cosmetics;
  const icon = avatarIcon();
  const unowned = KK_COSMETICS.filter((c) => !owned.includes(c.id));
  const affordable = unowned.filter((c) => PROFILE.crowns >= c.price);
  const nextGoal = unowned.find((c) => PROFILE.crowns < c.price); // list is price-sorted

  const frameCard = (cls, name, tag, attr) =>
    `<button class="shop-card" ${attr}>
      <span class="shop-frame ${cls}"><span aria-hidden="true">${icon}</span></span>
      <span class="shop-name">${name}</span>
      <span class="shop-tag">${tag}</span>
    </button>`;

  const equipRow = owned.length ? `
    <div class="shop-grid">
      ${frameCard('', 'Ingen ram', equipped ? 'Sätt på' : '✓ På', `data-equip=""${equipped ? '' : ' data-on'}`)}
      ${KK_COSMETICS.filter((c) => owned.includes(c.id)).map((c) =>
        frameCard(c.css, c.label, equipped === c.id ? '✓ På' : 'Sätt på', `data-equip="${c.id}"${equipped === c.id ? ' data-on' : ''}`)
      ).join('')}
    </div>` : '';

  const buyRow = affordable.length ? `
    <h2 class="shop-h">Att köpa nu</h2>
    <div class="shop-grid">
      ${affordable.map((c) => frameCard(c.css, c.label, `${c.price} ⚽`, `data-buy="${c.id}"`)).join('')}
    </div>` : '';

  const goalRow = nextGoal ? `
    <h2 class="shop-h">Nästa mål</h2>
    <div class="shop-goal">
      <span class="shop-frame ${nextGoal.css}"><span aria-hidden="true">${icon}</span></span>
      <p class="shop-name">${nextGoal.label}</p>
      <div class="pace-track"><div class="pace-fill" style="width:${Math.round(Math.min(1, PROFILE.crowns / nextGoal.price) * 100)}%"></div></div>
      <p class="shop-goal-msg">${nextGoal.price - PROFILE.crowns} poäng kvar</p>
    </div>` : '';

  appEl.innerHTML = `
    <h1 class="title">🎽 Klubbshop</h1>
    <p class="subtitle">Du har <b>${PROFILE.crowns}</b> ⚽ — ramar till din spelare, aldrig något du måste ha.</p>
    ${equipRow}
    ${buyRow}
    ${goalRow}
    ${unowned.length === 0 ? '<p class="shop-done">Du har alla ramar! 🌟</p>' : ''}
    <button class="link-btn" id="btn-back">← Tillbaka</button>
  `;

  appEl.querySelectorAll('[data-equip]').forEach((b) => {
    b.classList.toggle('equipped', b.hasAttribute('data-on'));
    b.addEventListener('click', () => {
      PROFILE.cosmetics.equipped = b.dataset.equip || null;
      saveProfile();
      renderShop();
    });
  });
  appEl.querySelectorAll('[data-buy]').forEach((b) => {
    b.addEventListener('click', () => {
      const c = KK_COSMETICS.find((x) => x.id === b.dataset.buy);
      if (!c || PROFILE.crowns < c.price || PROFILE.cosmetics.owned.includes(c.id)) return;
      PROFILE.crowns -= c.price;
      PROFILE.cosmetics.owned.push(c.id);
      PROFILE.cosmetics.equipped = c.id;
      KKSfx.personalBest();
      KKConfetti.burst(30);
      saveProfile();
      renderShop();
    });
  });
  document.getElementById('btn-back').addEventListener('click', renderMenu);
}

/* ───────────────────────── KINGDOM MAP ───────────────────────── */

function renderMap() {
  SCREEN = 'map';
  const keys = PROFILE.mastery.keys;

  const rows = KK_KEYBOARD_ROWS.map((row) => `
    <div class="map-key-row">
      ${row.map((k) => {
        const box = (keys[k] && keys[k].box) || 0;
        return `<button class="map-cell" data-key="${k}" data-box="${box}">${k}</button>`;
      }).join('')}
    </div>`).join('');

  appEl.innerHTML = `
    <h1 class="title">⚽ Spelplanen</h1>
    <p class="subtitle">Alla tangenter du tränat på – starkare i laget ju mer du kan.</p>
    <div id="map-info-slot"></div>
    ${rows}
    <div class="map-legend">
      <span><i style="background:rgba(255,255,255,.12)"></i>Oövad</span>
      <span><i style="background:#3f9058"></i>På gång</span>
      <span><i style="background:#a9dcb8"></i>Stabil</span>
      <span><i style="background:#ffe234"></i>Bemästrad</span>
    </div>
    <button class="link-btn" id="btn-back">← Tillbaka</button>
  `;

  const infoSlot = document.getElementById('map-info-slot');
  const keyTimes = PROFILE.stats.keyTimes || {};
  appEl.querySelectorAll('.map-cell').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.key;
      const entry = keys[k] || { box: 0, seen: 0 };
      const best = keyTimes[k];
      infoSlot.innerHTML = `
        <div class="map-info">
          Tangent "${k === ' ' ? 'mellanslag' : k.toUpperCase()}" – tränad ${entry.seen} gång${entry.seen === 1 ? '' : 'er'}, nivå ${entry.box}/5${best ? `<br><span class="map-best">⚡ snabbast: ${best} ms</span>` : ''}
        </div>`;
    });
  });
  document.getElementById('btn-back').addEventListener('click', renderMenu);
}

/* ───────────────────────── INIT ───────────────────────── */

KKSfx.setMuted(PROFILE.muted);
window.addEventListener('keydown', handleKeydown);
renderMenu();
