// Shared 3D shelf: position, input, timeline, index and detail view. Each page supplies its own object.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const day = s => { const [y, m, d] = s.split('-'); return new Date(+y, m - 1, +d); };
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmt = (d, o) => d.toLocaleDateString('en-GB', o || { day: 'numeric', month: 'short', year: 'numeric' });
const range = w => { const a = day(w.w), b = add(a, 6); return fmt(a, a.getFullYear() === b.getFullYear() ? { day: 'numeric', month: 'short' } : undefined) + ' to ' + fmt(b); };
const num = n => n.toLocaleString('en-US');
// Parental check: repos with adult names stay hidden until someone confirms they are 18. Kept for this browser tab only.
// ponytail: a deterrent, not a lock. The names are still in data.js; leave them out there if they must never be sent.
const ADULT = /nude|nsfw|porn|hentai|onlyfans|erotic|fetish|\bxxx\b/i;
let grown = false; try { grown = sessionStorage.getItem('adult') === '1'; } catch {}
const veiled = s => !grown && ADULT.test(s), veil = w => veiled(w.n + ' ' + w.t);
const repo = w => veil(w) ? 'Explicit title' : w.n.split('/')[1], owner = w => veil(w) ? 'Hidden' : w.n.split('/')[0];
// Repos no longer on GitHub get a * and the reason GitHub gives, if any
const star = n => GONE[n] ? '*' : '';
const why = n => { const [r, d, u] = GONE[n]; return !r ? 'No longer on GitHub: deleted, moved or made private. No reason is given.' : 'Removed by GitHub' + (d ? ' on ' + fmt(day(d)) : '') + (r === 'tos' ? ' for breaking its terms of service.' : r === 'dmca' ? ' after a copyright (DMCA) complaint.' : `. Reason given: ${esc(r)}.`) + (r === 'dmca' && /^https:\/\/github\.com\//.test(u) ? ` <a href="${esc(u)}" target="_blank" rel="noopener">Read the notice</a>` : ''); };
const weekNo = s => { const d = add(day(s), 3), j = new Date(d.getFullYear(), 0, 1); return [d.getFullYear(), Math.floor(Math.round((d - j) / 864e5) / 7) + 1]; };

// One colour index per repo, never the same as the week before.
function tint(count) {
  const by = {}; let last = -1;
  return WEEKS.map(w => { let c = by[w.n]; if (c === undefined) { c = hash(w.n) % count; if (c === last) c = (c + 1) % count; by[w.n] = c; } return last = c; });
}
// Largest font size, as a fraction of `unit`, at which the lines fit the given box.
const pen = document.createElement('canvas').getContext('2d');
function fit(lines, font, w, h, lead, cap) {
  pen.font = font.replace('$', '100px');
  const wide = Math.max(...lines.map(l => pen.measureText(l).width)) / 100;
  return Math.min(w / wide, h / (lines.length * lead), cap);
}
function split(name, max) {
  const parts = name.replace(/([a-z0-9])([A-Z][a-z])/g, '$1 $2').split(/[-_. ]+/).filter(Boolean), out = [];
  for (const p of parts) { const l = out.length - 1; if (l >= 0 && (out[l] + ' ' + p).length <= max) out[l] += ' ' + p; else out.push(p); }
  return out;
}

function Shelf({ make, place, size, faces, reach = 12 }) {
  const N = WEEKS.length, still = document.documentElement.classList.contains('still');
  const stage = $('stage'), nodes = new Map(), chart = $('bars'), pencil = chart.getContext('2d'), ink = getComputedStyle(document.documentElement).getPropertyValue('--ink');
  let H = 300, vw = 1000, vh = 700, railW = 900, pos = N - 1, goal = N - 1, vel = 0, open = 0, openV = 0, openGoal = 0, shown = -1, running = false, last = 0, landed = -1;
  let sway = 0, swayV = 0, mark = N - 1;              // shelf rocking after a stop; the timeline marker, which glides through long jumps
  let mx = 0, my = 0, tx = 0, ty = 0, hover = -1, hint = false; // pointer tilt, the box under the pointer, "Open the box" hovered
  let px = 0, py = 0, cx = 0, cy = 0, drag = null;    // the pointer, and the ring that trails it
  let born = Infinity, thump = -1e9;                  // time the entrance starts; time the last box landed
  const clamp = i => Math.max(0, Math.min(N - 1, i)), mid = () => clamp(Math.round(pos));
  const near = (a, b, e) => Math.abs(a - b) < e;
  const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const play = (el, frames, o) => { if (!still && el) el.animate(frames, { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards', ...o }); };

  // Every box owns its lid, disk and shutter, so one can close while the next opens. Each part waits for the one before it, both ways.
  // In order: the seal peels, the lid lifts, the side flaps fold out, the disk rises, its shutter slides. Slow on purpose.
  const PARTS = { seal: [80, 16], lid: [40, 11.5], wing: [75, 14.5], pop: [32, 10.4], shut: [130, 21] }; // stiffness, damping
  function aims(n, i) {
    const on = openGoal && i === goal, set = on && open > .9 && near(goal, pos, .04);
    if (still) return Object.fromEntries(Object.keys(PARTS).map(k => [k, +!!on]));
    const peek = on || !openGoal && near(goal, pos, .1) && i === mid() && (hint || hover === i);
    const out = n.pop > .15, folded = out || n.wing > .1; // what still blocks the way on closing
    return { seal: set || folded || n.lid > .05 ? 1 : peek ? .45 : 0, lid: +(folded || set && n.seal > .85), wing: +(out || set && n.lid > .7), pop: +(set && n.wing > .7), shut: +(set && n.pop > .9) };
  }
  const lift = (n, i) => +(i === hover && i !== mid() && !openGoal);
  function part(n, i, h) {
    const aim = aims(n, i);
    for (const k in PARTS) { const [s, d] = PARTS[k], q = aim[k] < n[k] ? 1.7 : 1; n[k + 'V'] += ((aim[k] - n[k]) * s * q * q - n[k + 'V'] * d * q) * h; n[k] += n[k + 'V'] * h; if (n[k] < 0) n[k] = n[k + 'V'] = 0; } // closing is 1.7x quicker, and nothing passes shut
    n.lift += (lift(n, i) - n.lift) * Math.min(1, h * 11);
  }
  function quiet(n, i) {
    const aim = aims(n, i), up = lift(n, i);
    for (const k in PARTS) if (!near(n[k], aim[k], .002) || !near(n[k + 'V'], 0, .02)) return false;
    if (!near(n.lift, up, .01)) return false;
    for (const k in PARTS) { n[k] = aim[k]; n[k + 'V'] = 0; } n.lift = up; return true;
  }
  // The shelf stays in the detail view until the disk is back in its box
  const openAim = () => openGoal || (nodes.get(mid())?.pop > .35 ? 1 : 0);

  // Fixed 120 Hz steps, so springs feel the same on every display.
  function step(h) {
    const acc = (goal - pos) * 95 - vel * 15.5; vel += acc * h; pos += vel * h;
    openV += ((openAim() - open) * 130 - openV * 21) * h; open += openV * h;
    swayV += (Math.max(-160, Math.min(160, acc)) * 7 - sway * 190 - swayV * 11) * h; sway += swayV * h;
    mark += (pos - mark) * Math.min(1, h * 16);
    tx += (mx - tx) * Math.min(1, h * 9); ty += (my - ty) * Math.min(1, h * 9);
    cx += (px - cx) * Math.min(1, h * 20); cy += (py - cy) * Math.min(1, h * 20);
    for (const [i, n] of nodes) part(n, i, h);
  }
  function settle() {
    let ok = near(pos, goal, .0015) && near(vel, 0, .01) && near(open, openAim(), .002) && near(openV, 0, .02) && near(sway, 0, .02) && near(swayV, 0, .2) && near(mark, pos, .02) && near(tx, mx, .003) && near(ty, my, .003) && near(cx, px, .3) && near(cy, py, .3);
    for (const [i, n] of nodes) if (!quiet(n, i)) ok = false;
    if (!ok) return false;
    pos = mark = goal; vel = openV = sway = swayV = 0; open = openAim(); return true;
  }
  // Entrance: free fall, one small bounce, and the cardboard gives a little. Returns height (1 = off screen) and squash.
  const DROP = 400, REST = 520, PRINT = 440; // the cover starts printing while the box is still settling
  const blank = (t, i) => 1 - smooth((t - DROP - 240 - i * 7 % 5 * 45) / PRINT);
  function fall(t) {
    if (t < DROP) { const k = Math.max(0, t / DROP); return [1 - k * k, 0]; }
    const u = (t - DROP) / REST, b = u / .42;
    return u >= 1 ? [0, 0] : [b < 1 ? .05 * b * (1 - b) : 0, Math.exp(-u * 5.5) * Math.cos(u * 15) * .075];
  }
  function frame(now) {
    let dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (still) { pos = mark = goal; open = openGoal; for (const [i, n] of nodes) { Object.assign(n, aims(n, i)); n.lift = 0; } } else for (; dt > 0; dt -= 1 / 120) step(Math.min(dt, 1 / 120));
    const calm = still || settle();
    let busy = false;
    const lo = Math.max(0, Math.ceil(pos - reach)), hi = Math.min(N - 1, Math.floor(pos + reach)), wide = vw > 820, m = mid(), rush = Math.max(-1, Math.min(1, vel / 14));
    for (const [i, n] of nodes) if (i < lo || i > hi) { n.remove(); nodes.delete(i); }
    for (let i = lo; i <= hi; i++) {
      let n = nodes.get(i);
      if (!n) { n = document.createElement('div'); n.className = 'item'; n.dataset.i = i; n.innerHTML = '<div class="shade"></div>' + make(WEEKS[i], i); n.lift = 0; for (const k in PARTS) n[k] = n[k + 'V'] = 0; stage.append(n); nodes.set(i, n); if (still) busy = true; }
      const o = i - pos, a = Math.abs(o), side = Math.sign(o), t = Math.min(a, 1), e = t * t * (3 - 2 * t), w = 1 - e, main = i === m;
      const p = place({ side, t, e, far: Math.max(a - 1, 0), H, vw, vh });
      let up = 0, y = 0, rx = 0, rz = 0, s = 1, give = 0; // up = height off the shelf, as a fraction of H
      // Changing places: both boxes hop clear of the shelf and of each other
      const hop = Math.sin(Math.PI * t) * (1 - open); up += hop * .055; p.z += hop * H * .1; p.x += side * hop * H * .04;
      // Momentum: boxes rock on their base when the shelf starts and stops
      rz += sway * (1 - open * w); p.ry -= rush * 9 * w;
      // Pointer: the centre box turns to follow it, a hovered neighbour is pulled off the shelf
      p.ry += tx * 13 * w * (1 - open * .35); rx -= ty * 8 * w;
      up += n.lift * .07; p.z += n.lift * H * .16; p.x -= side * n.lift * H * .03; p.ry += side * n.lift * 13;
      // Detail view: the whole shelf slides over, neighbours part, the box tips forward and opens
      if (wide) { p.x += open * vw * .22; y += open * H * .37; s += open * w * .06; } else { y += open * (92 + H * .25 - centre()); s -= open * w * .5; }
      p.x += side * e * open * vw * .4; p.ry -= open * w * 20; rx -= open * w * 13 + n.lid * w * 5; rz += n.sealV * w * .22; // it leans in so you can see inside, and gives a little as the seal tears
      give += n.lidV * .0045 * w; y += n.popV * H * .006 * w; // the box recoils as the lid kicks and the disk leaves
      if (!still) {
        const time = now - born - a * 48;
        const raw = blank(time, i); n.classList.toggle('fresh', raw > 0); if (raw > 0) { busy = true; n.style.setProperty('--raw', raw.toFixed(3)); }
        if (time < DROP + REST) { busy = true; const [high, sq] = fall(time); up += high * vh * .95 / H; give += sq; rz += Math.min(1, high) * side * 12; if (main && time >= DROP && thump < born) thump = now; }
      }
      n.style.transform = `translate3d(${p.x}px,${y + H * (.5 - up)}px,${p.z}px) rotateZ(${rz}deg) rotateX(${rx}deg) rotateY(${p.ry}deg) scale3d(${s * (1 + give * .6)},${s * (1 - give)},${s}) translateY(${-H / 2}px)`;
      n.style.zIndex = 500 - Math.round(a * 20); // boxes do not share a 3D space, so nearer ones must be put on top
      n.style.setProperty('--fade', (Math.max(0, Math.min(1, reach - a)) * (1 - smooth(open * e * 1.7))).toFixed(3)); // fades each side, as fading the whole box would flatten it
      n.style.pointerEvents = !main && open > .3 ? 'none' : '';
      n.style.setProperty('--t', (e * (1 - n.lift * .8)).toFixed(3)); n.style.setProperty('--up', up.toFixed(3));
      n.classList.toggle('main', main); n.classList.toggle('unboxed', n.lid > .01);
      for (const k in PARTS) n.style.setProperty('--' + k, n[k].toFixed(3));
      if (main) n.style.setProperty('--gx', (50 + tx * 60 + p.ry).toFixed(1) + '%');
    }
    document.body.style.setProperty('--open', Math.max(0, open).toFixed(3));
    if (m !== shown) caption(m);
    if (landed !== m && now > born + DROP && near(pos, goal, .06) && near(vel, 0, 1.2)) {
      if (landed >= 0) thump = now; landed = m;
      play(nodes.get(m)?.querySelector('.burst'), [{ transform: 'rotate(-20deg) scale(1.7)', opacity: 0 }, { transform: 'rotate(16deg) scale(.92)', opacity: 1, offset: .45 }, { transform: 'rotate(12deg) scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3,0,.2,1)' });
    }
    if (timeline(now)) busy = true;
    cur.style.transform = `translate(${cx}px,${cy}px)`;
    if (!calm || busy || now < born) requestAnimationFrame(frame); else { running = false; if (document.documentElement.classList.contains('cur')) offer(document.elementFromPoint(px, py)); } // the box under a still pointer may have changed
  }
  // Custom cursor, for a mouse only. Fields and dialogs keep the normal one.
  const cur = $('cur');
  function offer(el) {
    const box = el?.closest?.('.item'), off = !el || !!el.closest('input,select,dialog'), main = !!box && +box.dataset.i === mid();
    const say = off || openGoal ? '' : drag?.moved > 6 ? 'Drag' : box ? (main ? 'Open' : 'Pick') : '';
    cur.classList.toggle('off', off); $('dot').classList.toggle('off', off || !!say); cur.classList.toggle('say', !!say); cur.classList.toggle('hot', say === 'Open'); cur.classList.toggle('press', !say && !!el?.closest?.('a,button'));
    if (say) cur.lastChild.textContent = say; // the old word stays while the sticker shrinks away
  }
  function follow(e) {
    const mouse = e.pointerType === 'mouse', first = !document.documentElement.classList.contains('cur'); document.documentElement.classList.toggle('cur', mouse); if (!mouse) return;
    px = e.clientX; py = e.clientY; if (first) { cx = px; cy = py; } $('dot').style.transform = `translate(${px}px,${py}px)`; offer(e.target);
  }
  const centre = () => vh * .39;
  const wake = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };

  // Timeline: one bar per week, height = the winner's points. Bars swell around the marker and ripple when a box lands.
  function timeline(now) {
    const r = devicePixelRatio || 1, h = chart.clientHeight, x0 = (mark + .5) / N * railW, age = (now - thump) / 1000, wave = !still && age < .7, grown = still ? 1e9 : now - born - 350;
    if (chart.width !== Math.round(railW * r) || chart.height !== Math.round(h * r)) { chart.width = Math.round(railW * r); chart.height = Math.round(h * r); }
    pencil.setTransform(r, 0, 0, r, 0, 0); pencil.clearRect(0, 0, railW, h); pencil.fillStyle = ink;
    const cols = Math.min(N, Math.floor(railW / 3)), cw = railW / cols; // narrow screens: several weeks share a bar, tallest wins
    for (let c = 0; c < cols; c++) {
      let top = 0; for (let j = Math.floor(c * N / cols); j < Math.max(Math.floor((c + 1) * N / cols), Math.floor(c * N / cols) + 1); j++) top = Math.max(top, WEEKS[j].p / 175);
      const d = (c + .5) * cw - x0, swell = Math.exp(-(d * d) / 700), ring = wave ? Math.exp(-((Math.abs(d) - age * 420) ** 2) / 500) * Math.exp(-age * 5) : 0, tall = Math.min(h, top * 34 * (1 + swell * 1.1 + ring * .8)) * smooth((grown - c / cols * 700) / 420);
      pencil.globalAlpha = .45 + .5 * Math.min(1, swell + ring); pencil.fillRect(c * cw, h - tall, Math.max(1, cw - 1), tall);
    }
    $('knob').style.transform = `translateX(${x0}px)`;
    return wave || grown < 1120;
  }
  function years() {
    const first = +WEEKS[0].w.slice(0, 4), count = +WEEKS[N - 1].w.slice(0, 4) - first + 1, skip = Math.ceil(46 / (railW / count));
    $('years').innerHTML = WEEKS.map((w, i) => { const y = +w.w.slice(0, 4); return (i ? y !== +WEEKS[i - 1].w.slice(0, 4) : N - i > 60 && WEEKS[0].w.slice(5) < '10') && (y - first) % skip === 0 ? `<span style="left:${i / N * 100}%">${y}</span>` : ''; }).join('');
  }
  // Title letters roll in from the side you are travelling from
  let spoke = 0;
  function letters(text, dir) {
    const h = $('name'), t = performance.now(), quick = t - spoke < 110; spoke = t;
    if (still || quick) { h.textContent = text; return; }
    let k = 0;
    h.innerHTML = `<span class="vh">${esc(text)}</span><span aria-hidden="true">${text.split(/(?<=[-_. ])/).map(p => `<span class="wd">${[...p].map(c => `<i style="--k:${k++}">${esc(c)}</i>`).join('')}</span>`).join('')}</span>`;
    h.style.setProperty('--dir', dir < 0 ? -1 : 1);
  }

  function caption(i) {
    shown = i; const w = WEEKS[i], [y, k] = weekNo(w.w);
    letters(repo(w) + star(w.n), vel); $('who').textContent = veil(w) ? 'Hidden by the parental check' : 'by ' + owner(w) + (w.l ? ', ' + w.l : '') + (GONE[w.n] ? ' (* no longer on GitHub)' : ''); $('when').textContent = range(w);
    for (const [id, v] of [['year', String(y)], ['week', 'W' + String(k).padStart(2, '0')]]) if ($(id).textContent !== v) { $(id).textContent = v; play($(id), [{ transform: `translateX(${vel < 0 ? -50 : 50}px) skewX(${vel < 0 ? 10 : -10}deg)` }, { transform: 'none' }], { duration: 500 }); }
    $('scrub').value = i; $('scrub').setAttribute('aria-valuetext', range(w) + ', ' + repo(w)); $('date').value = w.w;
    $('prev').disabled = i === 0; $('next').disabled = i === N - 1;
  }
  function go(i, mark = true) {
    i = clamp(i); const dir = Math.sign(i - pos); if (Math.abs(i - pos) > 24) { pos = i - dir * 7; vel = dir * 30; } // long jumps only show the last stretch, already at speed
    goal = i; wake(); if (openGoal) detail(i, dir);
    if (mark) try { history.replaceState(null, '', '#w-' + WEEKS[i].w); } catch {}
  }
  const link = n => veiled(n) ? `<b>Explicit title hidden${star(n)}</b>` : GONE[n] ? `<b>${esc(n)}*</b>` : `<a href="https://github.com/${esc(n)}" target="_blank" rel="noopener">${esc(n)}</a>`;
  let counting = 0;
  function detail(i, dir = -1) {
    const w = WEEKS[i], hid = veil(w), lost = w.r.map(r => r[0]).filter(n => GONE[n]), wins = WEEKS.map((x, j) => x.n === w.n ? j : -1).filter(j => j >= 0), max = w.p;
    const facts = [[w.d + ' of ' + (w.o || 7), 'days on the list'], ['#' + w.b, 'best daily rank']];
    if (w.h) facts.push([num(w.h), 'stars that week', w.h]);
    if (w.s) facts.push([num(w.s), 'stars today', w.s]);
    $('body').innerHTML = `<p class="wk">${esc(range(w))}</p><h2 tabindex="-1" id="dname">${esc(repo(w))}${star(w.n)}</h2>
      <p class="by">${hid ? 'Hidden by the parental check' : 'by ' + esc(owner(w))}${w.l ? ', written in ' + esc(w.l) : ''}${w.a ? ', now archived' : ''}</p>
      <p class="desc">${hid ? 'This repo has an adult name or description, so it is kept under wraps.' : esc(w.t || 'No description was recorded for this repo.')}</p>
      <dl>${facts.map(f => `<div><dt>${f[1]}</dt><dd${f[2] ? ` data-n="${f[2]}"` : ''}>${f[0]}</dd></div>`).join('')}</dl>
      ${GONE[w.n] ? `<p class="note">* ${why(w.n)} The name stays as a record of that week.</p>` : ''}${hid ? '<p class="acts"><button class="btn" data-gate>Show explicit titles</button></p>' : GONE[w.n] ? '' : `<p class="acts"><a class="btn" href="https://github.com/${esc(w.f || w.n)}" target="_blank" rel="noopener">Open on GitHub</a></p>`}
      ${w.f ? `<p class="note">Now lives at ${esc(w.f)}.</p>` : ''}${w.s || GONE[w.n] ? '' : '<p class="note">Its star count could not be traced. The repo may have been renamed, moved or deleted.</p>'}
      ${w.w < '2023-09-11' && w.t && !hid ? '<p class="note">The description is today\'s. The one from that week was not kept.</p>' : ''}
      ${wins.length > 1 ? `<p class="note">Topped ${wins.length} weeks: ${wins.map(j => j === i ? `<b>${fmt(day(WEEKS[j].w))}</b>` : `<button class="lnk" data-go="${j}">${fmt(day(WEEKS[j].w))}</button>`).join(', ')}</p>` : ''}
      <h3>The top eight that week</h3><ol>${[[w.n, w.p, w.d, w.b, w.l], ...w.r].map(r => `<li>${link(r[0])}<span>${r[1]} pts</span><i style="width:${r[1] / max * 100}%"></i></li>`).join('')}</ol>${lost.length ? `<h3>* No longer on GitHub</h3><ul>${lost.map(n => `<li><span><b>${veiled(n) ? 'Explicit title hidden' : esc(n)}</b><br>${why(n)}</span></li>`).join('')}</ul>` : ''}`;
    $('detail').scrollTop = 0; if (still) return;
    [...$('body').children].forEach((el, k) => play(el, [{ transform: `translateX(${dir * 32}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { delay: 40 + k * 35, duration: 440 }));
    $('body').querySelectorAll('li i').forEach((el, k) => play(el, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { delay: 320 + k * 40, duration: 600 }));
    const run = ++counting, t0 = performance.now(), nums = [...$('body').querySelectorAll('[data-n]')]; nums.forEach(d => d.style.minWidth = d.offsetWidth + 'px'); // so neighbours stay put while it counts
    (function tick(t) { if (run !== counting) return; const q = Math.min(1, Math.max(0, (t - t0 - 250) / 800)), v = 1 - (1 - q) ** 4; nums.forEach(d => d.textContent = num(Math.round(d.dataset.n * v))); if (q < 1) requestAnimationFrame(tick); })(t0);
  }
  function show(on) {
    if (on === !!openGoal) return;
    hint = false; if (on) { goal = clamp(Math.round(goal)); detail(goal); }
    if (on && !openGoal) { const w = WEEKS[Math.round(goal)]; if (!ADULT.test(w.n + ' ' + w.t)) stat('box opened', { week: w.w }); } // never explicit titles, even when shown
    openGoal = +on; document.body.classList.toggle('opened', on); $('detail').inert = !on; $('front').inert = on; wake();
    if (on) $('close').focus({ preventScroll: true }); else $('open').focus({ preventScroll: true });
  }

  $('scrub').max = N - 1; $('scrub').addEventListener('input', e => go(+e.target.value));
  $('date').min = WEEKS[0].w; $('date').max = WEEKS[N - 1].w;
  $('date').addEventListener('change', e => { if (!e.target.value) return; const v = e.target.value; let i = WEEKS.findIndex(w => w.w > v); go(i < 0 ? N - 1 : i - 1); });
  $('prev').onclick = $('dprev').onclick = () => go(Math.round(goal) - 1);
  $('next').onclick = $('dnext').onclick = () => go(Math.round(goal) + 1);
  $('open').onclick = () => show(true); $('open').onpointerenter = e => { if (e.pointerType === 'mouse') { hint = true; wake(); } }; $('open').onpointerleave = () => { hint = false; wake(); }; $('close').onclick = () => show(false);
  $('body').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go); });

  // Index
  const list = () => {
    const q = $('find').value.trim().toLowerCase(), l = $('lang').value;
    const hit = WEEKS.map((w, i) => [w, i]).filter(([w]) => (!l || w.l === l) && (!q || (veil(w) ? repo(w) : w.n + ' ' + w.t).toLowerCase().includes(q))).reverse();
    $('count').textContent = hit.length + (hit.length === 1 ? ' week' : ' weeks');
    $('rows').innerHTML = hit.map(([w, i]) => `<button data-go="${i}"><span>${fmt(day(w.w))}</span><b>${esc(repo(w))}${star(w.n)}</b><em>${esc(owner(w))}</em><span>${esc(w.l || '')}</span></button>`).join('') || '<p>No week matches. Try a shorter word or another language.</p>';
  };
  const cnt = {}; WEEKS.forEach(w => w.l && (cnt[w.l] = (cnt[w.l] || 0) + 1));
  $('lang').innerHTML = '<option value="">All languages</option>' + Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).map(l => `<option value="${esc(l)}">${esc(l)} (${cnt[l]})</option>`).join('');
  $('find').addEventListener('input', list); $('lang').addEventListener('change', list);
  // The device asks for less motion, but the visitor may choose otherwise. Reloading plays the opening.
  $('motion').textContent = still ? 'Animations are off. Turn on' : 'Animations are on. Turn off';
  $('motion').onclick = $('move').onclick = () => { try { still ? localStorage.setItem('motion', 'on') : localStorage.removeItem('motion'); } catch {} location.reload(); };
  $('info').onclick = () => {
    const wins = {}, langs = {}; for (const w of WEEKS) { wins[w.n] = (wins[w.n] || 0) + 1; if (w.l) langs[w.l] = (langs[w.l] || 0) + 1; }
    $('facts').innerHTML = [['weeks on the shelf', num(N)], ['different winners', num(Object.keys(wins).length)], ['most wins by one repo', Math.max(...Object.values(wins))], ['language that wins most', Object.keys(langs).sort((a, b) => langs[b] - langs[a])[0]]].map(([t, d]) => `<div><dt>${t}</dt><dd>${esc(d)}</dd></div>`).join('');
    $('about').showModal();
  }; $('done').onclick = () => $('about').close();
  $('all').onclick = () => { list(); $('index').showModal(); }; $('shut').onclick = () => $('index').close();
  $('rows').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { $('index').close(); go(+b.dataset.go); } });

  // Parental check
  const flag = () => { $('adult').textContent = grown ? 'Explicit titles are shown. Hide them' : 'Explicit titles are hidden. Change'; };
  function adult(on) {
    grown = on; try { on ? sessionStorage.setItem('adult', '1') : sessionStorage.removeItem('adult'); } catch {}
    flag(); nodes.forEach(n => n.remove()); nodes.clear(); shown = -1; if (openGoal) detail(goal); wake();
  }
  const ask = () => { $('born').value = ''; $('no').textContent = ''; $('born').max = new Date().toISOString().slice(0, 10); $('gate').showModal(); };
  flag(); $('adult').onclick = () => grown ? adult(false) : ask(); $('stay').onclick = () => $('gate').close();
  $('body').addEventListener('click', e => { if (e.target.closest('[data-gate]')) ask(); });
  $('gate').querySelector('form').addEventListener('submit', e => {
    e.preventDefault(); const b = day($('born').value), of = new Date(b.getFullYear() + 18, b.getMonth(), b.getDate());
    if (!(of <= new Date()) || b.getFullYear() < 1900) { $('no').textContent = 'You need to be 18 or over, so these titles stay hidden.'; return; }
    $('gate').close(); adult(true);
  });

  // Drag, wheel, keys
  let spin = 0;
  for (const t of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(t, () => cur.classList.toggle('down', t === 'pointerdown'));
  stage.addEventListener('pointerdown', e => { if (openGoal || e.button) return; drag = { x: e.clientX, from: goal, moved: 0, px: e.clientX, pt: e.timeStamp, v: 0 }; });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !still) { mx = e.clientX / vw * 2 - 1; my = e.clientY / vh * 2 - 1; hover = drag ? -1 : +(e.target.closest?.('.item')?.dataset.i ?? -1); wake(); }
    if (!still) follow(e);
    if (!drag) return; const gap = e.timeStamp - drag.pt; if (gap > 0) { drag.v = drag.v * .6 + (e.clientX - drag.px) / gap * .4; drag.px = e.clientX; drag.pt = e.timeStamp; }
    const dx = e.clientX - drag.x; drag.moved = Math.max(drag.moved, Math.abs(dx)); if (drag.moved > 6) { goal = clamp(drag.from - dx / (H * .3)); wake(); } });
  addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved > 6) { const fling = e.timeStamp - d.pt < 80 ? d.v * 190 / (H * .3) : 0; return go(Math.round(goal - fling)); } // a flick keeps rolling
    const it = e.target.closest?.('.item'); if (!it) return;
    +it.dataset.i === Math.round(pos) ? show(true) : go(+it.dataset.i);
  });
  document.documentElement.addEventListener('pointerleave', () => { mx = my = 0; hover = -1; document.documentElement.classList.remove('cur'); wake(); });
  addEventListener('pointercancel', () => { if (drag) { drag = null; go(Math.round(goal)); } });
  stage.addEventListener('wheel', e => { if (openGoal) return; e.preventDefault(); spin += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(spin) > 40) { go(Math.round(goal) + Math.sign(spin)); spin = 0; } }, { passive: false });
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return;
    const k = { ArrowLeft: -1, ArrowRight: 1, PageUp: -4, PageDown: 4 }[e.key];
    if (k) { e.preventDefault(); go(Math.round(goal) + k); } else if (e.key === 'Home') go(0); else if (e.key === 'End') go(N - 1);
    else if (e.key === 'Escape') show(false);
  });
  const fromHash = () => { const m = /^#w-(\d{4}-\d\d-\d\d)$/.exec(location.hash), i = m ? WEEKS.findIndex(w => w.w === m[1]) : -1; if (i >= 0) go(i, false); return i >= 0; };
  addEventListener('hashchange', fromHash);
  function resize() { vw = stage.clientWidth; vh = innerHeight; const fair = size(vw, vh); if (shown < 0) caption(mid()); H = Math.max(fair * .6, Math.min(fair, ($('name').closest('.cap').offsetTop - centre()) * 1.85)); railW = chart.clientWidth; years(); document.documentElement.style.setProperty('--H', H + 'px'); wake(); }
  addEventListener('resize', resize); $('detail').inert = true; if (fromHash()) pos = mark = goal; vel = 0; resize(); // the week first, so the title is written once
  // Lettering is sized by measuring it, so redraw once the real fonts are in
  Promise.race([Promise.allSettled(faces.map(f => document.fonts.load('40px ' + f))), new Promise(r => setTimeout(r, 2500))]).then(() => { nodes.forEach(n => n.remove()); nodes.clear(); born = performance.now() + 60; wake(); });
}
