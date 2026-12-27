// Visitor counts, through PostHog's EU cloud. Nothing is stored or sent until the visitor presses Accept.
// Sent as plain requests, so no outside script ever runs here. Keep privacy.html in step with what this sends.
const PH = 'phc_yq6tEiBkr33a6CJYhWxm3bDZEXi8xNiVHtCaVjukBr7B'; // the public project key (phc_...), never a personal one (phx_...)
const stat = (() => {
  if (!PH.startsWith('phc_')) return () => {};
  const read = (s, k) => { try { return window[s].getItem(k); } catch {} }, write = (s, k, v) => { try { v ? window[s].setItem(k, v) : window[s].removeItem(k); } catch {} };
  let choice = read('localStorage', 'stats'), id = read('sessionStorage', 'visit');
  // PostHog needs a time-ordered id (UUID version 7) to group one visit. It is random and lasts as long as the tab.
  const uuid = () => { const b = crypto.getRandomValues(new Uint8Array(10)); b[0] = b[0] & 15 | 112; b[2] = b[2] & 63 | 128;
    return (Date.now().toString(16).padStart(12, '0') + [...b].map(x => x.toString(16).padStart(2, '0')).join('')).replace(/(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); };
  // The address goes without its #week part, because that could point at a hidden title
  const send = (event, more) => {
    if (choice !== 'yes') return;
    if (!id) write('sessionStorage', 'visit', id = uuid());
    fetch('https://eu.i.posthog.com/i/v0/e/', { method: 'POST', keepalive: true, credentials: 'omit', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ api_key: PH, event, distinct_id: id, properties: { $session_id: id, $process_person_profile: false, $current_url: location.origin + location.pathname, $host: location.host, $pathname: location.pathname, ...more } }) }).catch(() => {});
  };
  const set = v => { write('localStorage', 'stats', choice = v); if (v === 'no') write('sessionStorage', 'visit', id = null); else send('$pageview'); draw(); };
  const buttons = '<p><button data-stats="yes">Accept</button><button data-stats="no">Decline</button></p>';
  const page = document.getElementById('choice'), box = page || document.createElement('section');
  function draw() {
    if (page) page.innerHTML = `<p><b>${choice === 'yes' ? 'You accepted. Your visits are counted.' : choice === 'no' ? 'You declined. Your visits are not counted.' : 'You have not chosen, so your visits are not counted.'}</b></p>${buttons}`;
    else if (choice) box.remove();
  }
  document.head.insertAdjacentHTML('beforeend', `<style>#ask{position:fixed;right:16px;bottom:16px;z-index:9;width:min(400px,100% - 32px);padding:14px 16px;background:var(--paper);border:2px solid var(--ink);border-radius:var(--r);font-size:15px;line-height:1.4}#ask p{margin:0 0 10px}#ask p:last-child{margin:0}#ask a{color:inherit}@media(max-width:700px){#ask{right:8px;bottom:8px;width:calc(100% - 16px);padding:10px 12px;font-size:14px}}
[data-stats]{font:inherit;font-weight:700;min-height:44px;padding:0 20px;margin-right:8px;background:var(--ink);color:var(--bg);border:2px solid var(--ink);border-radius:var(--r);cursor:pointer}[data-stats]:hover{background:var(--bg);color:var(--ink)}</style>`);
  box.addEventListener('click', e => { const b = e.target.closest('[data-stats]'); if (b) set(b.dataset.stats); });
  if (!page && !choice) {
    box.id = 'ask'; box.setAttribute('aria-label', 'Visitor counts');
    box.innerHTML = `<p>May I count your visit? PostHog would store the pages and boxes you open, your IP address and rough location. Under 16? Please decline. <a href="privacy.html">Privacy</a></p>${buttons}`;
    document.body.prepend(box);
  }
  draw(); send('$pageview');
  return send;
})();
