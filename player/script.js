// VECTOR Podcasts · Podcast player — zero dependencies.
// The markup in index.html is Mina Park's evening with Street Level · Before the City Wakes (28:40), paused at 03:06;
// window.PC_DATA holds the episode length, chapter starts and the queue durations (written by the same build as the markup).
// Player: tap a transcript line — the playhead travels to that moment, the line, chapter and every time label follow it.
// Library: Show episodes opens a show's episodes right under its cover; the shows below slide down.
// Queue: drag a row by its handle — the rows it passes move aside, it lands in the open place.
// Player in the sidebar starts over: 03:06, the list closed, the queue in its first order.
;(() => {
  'use strict';

  const mount = (root) => {
    const D = window.PC_DATA;
    const q = (s, el = root) => el.querySelector(s), qa = (s, el = root) => [...el.querySelectorAll(s)];
    const view = v => q(`.pc-view[data-v="${v}"]`);
    const list = q('[data-queue]');
    const ORDER0 = [...list.children].map(r => r.dataset.q);
    const PITCH = 76;   // row 68 px + gap 8 px
    let land = null;   // the landing timer of a dropped row
    const st = { view: null, pos: null, open: false, drag: null };
    let timers = [];
    const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
    const run = (el, cls = 'is-swap') => { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };
    const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const hm = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h ? `${h} h ${String(m % 60).padStart(2, '0')} m` : `${m} min`; };
    const text = (sel, s) => qa(sel).forEach(el => { el.textContent = s; });

    // ——— Player: one position for the playhead, the transcript, the chapters and the other screens ———
    const seek = (s, animate = true) => {
      if (s === st.pos && animate) return;
      st.pos = s;
      const f = s / D.len, t = clock(s);
      const wave = q('[data-wave]');
      if (!animate) { wave.style.transition = 'none'; wave.style.setProperty('--f', f); void wave.offsetWidth; wave.style.transition = ''; }
      else wave.style.setProperty('--f', f);
      const ch = D.chapters.reduce((a, c, i) => (c <= s ? i : a), 0);
      qa('[data-chap]').forEach(e => e.classList.toggle('is-on', +e.dataset.chap === ch));
      qa('[data-chap-row]').forEach(e => e.classList.toggle('is-on', +e.dataset.chapRow === ch));
      qa('.pc-tl').forEach(b => { const on = +b.dataset.at === s; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      text('[data-head-t]', t); text('[data-pos-t]', t); text('[data-share-t]', t); text('[data-nav-pos]', t);
      text('[data-lib-t]', t); text('[data-np-t]', t);
      text('[data-left]', `${clock(D.len - s)} left`);
      qa('[data-lib-bar], [data-np-bar]').forEach(b => { b.style.width = `${(f * 100).toFixed(1)}%`; });
      // queue time follows the position: what is left of this episode plus the episodes up next, at 1.2×
      const total = D.len - s + Object.values(D.queue).reduce((a, b) => a + b, 0);
      const end = (D.now + Math.round(total / 60 / D.speed)) % 1440;
      const qv = view('queue');
      q('.pc-vh p', qv).textContent = `3 up next · ${hm(total)} left in queue`;
      const kv = qa('.pc-qsum .pc-kv b', qv);
      kv[0].textContent = hm(total).replace(' m', 'm').replace(' h ', 'h ');
      kv[1].textContent = `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
      if (animate) { run(q('[data-pos-t]')); run(q('[data-head-t]')); }
    };

    // ——— Library: a show's episodes open under its cover ———
    qa('[data-eps] .pc-ep').forEach((e, i) => e.style.setProperty('--ed', `${60 + i * 50}ms`));
    const episodes = (open) => {
      st.open = open;
      const btn = q('[data-show-eps]');
      btn.classList.toggle('is-on', open); btn.setAttribute('aria-expanded', String(open));
      q('span', btn).textContent = open ? 'Hide episodes' : 'Show episodes';
      q('[data-eps-w]').classList.toggle('is-open', open);
      q('[data-sub="field"]').classList.toggle('is-open', open);
    };

    // ——— Queue: drag a row by its handle ———
    const rows = () => [...list.children];
    const number = () => rows().forEach((r, i) => { q('.pc-q-n', r).textContent = i + 1; });
    const place = (from, to) => {   // rows between the old and the new place move one pitch aside
      rows().forEach((r, i) => {
        if (i === from) return;
        const dy = from < to ? (i > from && i <= to ? -PITCH : 0) : (i >= to && i < from ? PITCH : 0);
        r.style.transform = dy ? `translateY(${dy}px)` : '';
      });
      list.style.setProperty('--slot', `${to * PITCH}px`);
    };
    const settle = () => { rows().forEach(r => { r.classList.add('is-still'); r.classList.remove('is-drag', 'is-drop'); r.style.transform = ''; r.style.removeProperty('--dy'); }); void list.offsetWidth; rows().forEach(r => r.classList.remove('is-still')); };
    const drop = () => {
      const d = st.drag; if (!d) return;
      st.drag = null;
      list.classList.remove('is-dragging');
      d.row.classList.remove('is-drag'); d.row.classList.add('is-drop');
      d.row.style.setProperty('--dy', `${(d.to - d.from) * PITCH}px`);   // lands in the open place, then the list takes its new order
      land = setTimeout(() => finishDrop(d.row), 230);
    };
    list.addEventListener('pointerdown', e => {
      const grip = e.target.closest('[data-grip]');
      if (!grip || st.drag) return;
      e.preventDefault();
      if (land) { clearTimeout(land); finishDrop(q('.pc-q.is-drop', list)); }   // a new drag during the landing: the landing row takes its place at once
      const row = grip.closest('.pc-q'), from = rows().indexOf(row);
      st.drag = { row, from, to: from, y0: e.clientY, k: root.getBoundingClientRect().width / root.offsetWidth };
      if (e.isTrusted && grip.setPointerCapture) grip.setPointerCapture(e.pointerId);   // only a real pointer is captured: the demo hand sends its moves to the row itself
      row.classList.add('is-drag');
      list.classList.add('is-dragging');
      place(from, from);
    });
    root.addEventListener('pointermove', e => {
      const d = st.drag; if (!d) return;
      const n = rows().length;
      const dy = Math.max(-d.from * PITCH - 10, Math.min((n - 1 - d.from) * PITCH + 10, (e.clientY - d.y0) / d.k));
      d.row.style.setProperty('--dy', `${dy}px`);
      const to = Math.max(0, Math.min(n - 1, d.from + Math.round(dy / PITCH)));
      if (to !== d.to) { d.to = to; place(d.from, to); }
    });
    root.addEventListener('pointerup', drop);
    root.addEventListener('pointercancel', drop);
    const finishDrop = (row) => {
      land = null;
      const to = Math.round(parseFloat(row.style.getPropertyValue('--dy')) / PITCH) + rows().indexOf(row);
      const r = rows().filter(x => x !== row); r.splice(to, 0, row);
      settle(); r.forEach(x => list.appendChild(x)); number();
    };
    const order = (keys) => { settle(); keys.forEach(k => list.appendChild(q(`[data-q="${k}"]`, list))); number(); list.classList.remove('is-dragging'); st.drag = null; };

    // a new section: the old one fades in 0.2 s, the new one's blocks rise with shrinking gaps
    const go = (v, enter = true) => {
      if (v === st.view && enter) return;
      const prev = st.view && view(st.view), next = view(v);
      st.view = v;
      qa('.pc-view').forEach(e => e.classList.toggle('is-on', e === next));
      qa('[data-nav]').forEach(b => b.setAttribute('aria-current', b.dataset.nav === v ? 'page' : 'false'));
      if (enter && prev && prev !== next) {
        prev.classList.add('is-out');
        later(() => prev.classList.remove('is-out'), 220);
        run(next, 'is-enter');
        later(() => next.classList.remove('is-enter'), 900);
      }
    };

    const reset = () => {
      timers.forEach(clearTimeout); timers = []; clearTimeout(land); land = null;
      qa('.is-out, .is-enter, .is-swap').forEach(e => { e.classList.remove('is-out', 'is-enter', 'is-swap'); if (!e.classList.length) e.removeAttribute('class'); });
      const w = q('[data-eps-w]'); w.style.transition = 'none'; episodes(false); void w.offsetWidth; w.style.transition = '';
      order(ORDER0);
      st.pos = null; seek(D.start, false);
      st.view = null; go('player', false);
    };

    root.addEventListener('click', e => {
      const t = e.target;
      const nav = t.closest('[data-nav]');
      if (nav) {
        e.preventDefault();
        if (nav.dataset.nav === 'player') {   // Player starts over: 03:06, the show list closed, the first queue order
          const was = st.view;
          reset();
          if (was && was !== 'player') { const p = view(was); p.classList.add('is-on', 'is-out'); later(() => p.classList.remove('is-on', 'is-out'), 220); }
          const v = view('player'); run(v, 'is-enter'); later(() => v.classList.remove('is-enter'), 760);   // the rise ends by 0.55 s: drop its layer so the screen settles to the very first frame
          return;
        }
        return go(nav.dataset.nav);
      }
      const line = t.closest('.pc-tl'); if (line) return seek(+line.dataset.at);
      if (t.closest('[data-show-eps]')) return episodes(!st.open);
    });

    const gaps = k => Math.round(120 * (1 - Math.pow(.62, k))) + 'ms';
    qa('.pc-view').forEach(v => [...v.children].forEach((c, k) => c.style.setProperty('--rd', gaps(k))));
    reset();
    root.pc = { go, seek, episodes, order, reset, state: st };
  };

  document.querySelectorAll('.pc[data-live]').forEach(mount);
})();
