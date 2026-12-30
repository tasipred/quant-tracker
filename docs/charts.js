/* Quant Command Center — dependency-free SVG charts */
(function () {
  "use strict";
  const C = {
    green: "#34d399", red: "#fb7185", cyan: "#22d3ee", violet: "#8b5cf6", amber: "#fbbf24",
    blue: "#60a5fa", muted: "#8b9bb4", grid: "rgba(148,163,184,.14)", text: "#cbd5e1"
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function nf(v, d = 0) {
    if (v == null || !isFinite(v)) return "—";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function sparkline(values, opts) {
    opts = opts || {};
    const w = opts.w || 120, h = opts.h || 36, pad = 3;
    const vals = (values || []).filter(v => v != null && isFinite(v));
    if (vals.length < 2) return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"></svg>`;
    const min = Math.min(...vals), max = Math.max(...vals), span = (max - min) || 1;
    const pts = vals.map((v, i) => {
      const x = pad + (i / (vals.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return [x, y];
    });
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    const color = opts.color || C.cyan;
    const area = d + ` L${pts[pts.length - 1][0].toFixed(1)},${h - pad} L${pts[0][0].toFixed(1)},${h - pad} Z`;
    const gid = "sg" + Math.random().toString(36).slice(2, 8);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity=".35"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </linearGradient></defs>
      <path d="${area}" fill="url(#${gid})"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${pts[pts.length - 1][0].toFixed(1)}" cy="${pts[pts.length - 1][1].toFixed(1)}" r="2.4" fill="${color}"/>
    </svg>`;
  }

  function equity(points, opts) {
    opts = opts || {};
    const w = opts.w || 720, h = opts.h || 260;
    const padL = 52, padR = 14, padT = 16, padB = 26;
    if (!points || points.length < 2) return `<div class="chart-empty">—</div>`;
    const vals = points.map(p => +p.equity);
    const min = Math.min(...vals, 10000), max = Math.max(...vals);
    const span = (max - min) || 1;
    const lo = min - span * 0.08, hi = max + span * 0.08;
    const iw = w - padL - padR, ih = h - padT - padB;
    const X = i => padL + (i / (points.length - 1)) * iw;
    const Y = v => padT + ih - ((v - lo) / (hi - lo)) * ih;
    const pts = points.map((p, i) => [X(i), Y(+p.equity)]);
    const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    const area = line + ` L${pts[pts.length - 1][0].toFixed(1)},${padT + ih} L${pts[0][0].toFixed(1)},${padT + ih} Z`;
    const gid = "eq" + Math.random().toString(36).slice(2, 8);
    let grid = "";
    for (let k = 0; k <= 4; k++) {
      const v = lo + ((hi - lo) * k) / 4, y = Y(v);
      grid += `<line x1="${padL}" x2="${w - padR}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${C.grid}" stroke-dasharray="3 4"/>
        <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${C.muted}" font-size="10">${nf(v, 0)}</text>`;
    }
    const y10 = Y(10000);
    const first = points[0], last = points[points.length - 1];
    const dots = points.map((p, i) => `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="2.6" fill="${p.pnl_net >= 0 ? C.green : C.red}" stroke="#0b1220" stroke-width="1">
      <title>${esc(p.label)} · ${esc(p.sym || "")} · ${p.pnl_net >= 0 ? "+" : ""}${nf(p.pnl_net, 2)} SAR · equity ${nf(p.equity, 2)}</title></circle>`).join("");
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Equity curve">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${C.cyan}" stop-opacity=".28"/><stop offset="100%" stop-color="${C.cyan}" stop-opacity="0"/>
      </linearGradient></defs>
      ${grid}
      <line x1="${padL}" x2="${w - padR}" y1="${y10.toFixed(1)}" y2="${y10.toFixed(1)}" stroke="rgba(148,163,184,.35)" stroke-dasharray="5 4"/>
      <text x="${w - padR}" y="${(y10 - 5).toFixed(1)}" text-anchor="end" fill="${C.muted}" font-size="9.5">10,000 start</text>
      <path d="${area}" fill="url(#${gid})"/>
      <path d="${line}" fill="none" stroke="${C.cyan}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
      <text x="${padL}" y="${h - 6}" fill="${C.muted}" font-size="10">${esc(first.entry_date || first.label || "")}</text>
      <text x="${w - padR}" y="${h - 6}" text-anchor="end" fill="${C.muted}" font-size="10">${esc(last.label || "")}</text>
    </svg>`;
  }

  function bars(daily, opts) {
    opts = opts || {};
    const w = opts.w || 720, h = opts.h || 190;
    const padL = 14, padR = 14, padT = 18, padB = 34;
    if (!daily || !daily.length) return `<div class="chart-empty">—</div>`;
    const vals = daily.map(d => +(d.pnl_net || 0));
    const maxAbs = Math.max(1, ...vals.map(Math.abs));
    const iw = w - padL - padR, ih = h - padT - padB;
    const bw = Math.min(46, iw / daily.length * 0.62);
    const Y = v => padT + ih / 2 - (v / maxAbs) * (ih / 2 - 4);
    const zero = Y(0);
    let barsSvg = "", labels = "";
    daily.forEach((d, i) => {
      const x = padL + (i + 0.5) * (iw / daily.length) - bw / 2;
      const v = +d.pnl_net || 0;
      const y = Math.min(Y(v), zero), hh = Math.max(1.5, Math.abs(Y(v) - zero));
      const col = v >= 0 ? C.green : C.red;
      barsSvg += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="3" fill="${col}" opacity=".88">
        <title>${esc(d.date)} · ${d.trades} trades · ${v >= 0 ? "+" : ""}${nf(v, 2)} SAR</title></rect>`;
      const label = String(d.date || "").slice(5);
      if (daily.length <= 16 || i % 2 === 0) {
        labels += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 12}" text-anchor="middle" fill="${C.muted}" font-size="9.5">${esc(label)}</text>`;
      }
    });
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Daily PnL">
      <line x1="${padL}" x2="${w - padR}" y1="${zero.toFixed(1)}" y2="${zero.toFixed(1)}" stroke="rgba(148,163,184,.35)"/>
      ${barsSvg}${labels}
      <text x="${padL}" y="11" fill="${C.muted}" font-size="9.5">max ${nf(maxAbs, 0)} SAR</text>
    </svg>`;
  }

  function scatter(points, opts) {
    opts = opts || {};
    const w = opts.w || 520, h = opts.h || 320;
    const padL = 48, padR = 18, padT = 16, padB = 36;
    if (!points || !points.length) return `<div class="chart-empty">—</div>`;
    const xs = points.map(p => +p.x), ys = points.map(p => +p.y);
    const lo = Math.min(0, ...xs, ...ys), hi = Math.max(...xs, ...ys) * 1.08;
    const iw = w - padL - padR, ih = h - padT - padB;
    const X = v => padL + ((v - lo) / (hi - lo)) * iw;
    const Y = v => padT + ih - ((v - lo) / (hi - lo)) * ih;
    let grid = "";
    for (let k = 0; k <= 4; k++) {
      const v = lo + ((hi - lo) * k) / 4;
      grid += `<line x1="${padL}" x2="${w - padR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${C.grid}" stroke-dasharray="3 4"/>
        <text x="${padL - 7}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" fill="${C.muted}" font-size="10">${nf(v, 0)}</text>
        <text x="${X(v).toFixed(1)}" y="${h - 14}" text-anchor="middle" fill="${C.muted}" font-size="10">${nf(v, 0)}</text>`;
    }
    const p0 = [X(lo), Y(lo)], p1 = [X(hi), Y(hi)];
    let dots = "";
    points.forEach(p => {
      const cx = X(+p.x), cy = Y(+p.y);
      dots += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${p.r || 5}" fill="${p.color || C.cyan}" opacity=".9" stroke="#08101c" stroke-width="1.4">
        <title>${esc(p.label)} — train ${nf(p.x, 2)} SAR · OOS test ${nf(p.y, 2)} SAR</title></circle>`;
      if (p.showLabel) {
        dots += `<text x="${(cx + 8).toFixed(1)}" y="${(cy - 7).toFixed(1)}" fill="${p.color || C.text}" font-size="10" font-weight="600">${esc(p.short || p.label)}</text>`;
      }
    });
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Train vs OOS scatter">
      ${grid}
      <line x1="${p0[0].toFixed(1)}" y1="${p0[1].toFixed(1)}" x2="${p1[0].toFixed(1)}" y2="${p1[1].toFixed(1)}" stroke="rgba(148,163,184,.4)" stroke-dasharray="5 4"/>
      <text x="${padL + 6}" y="${padT + 12}" fill="${C.muted}" font-size="9.5">↗ train = OOS (y = x)</text>
      ${dots}
      <text x="${(padL + iw / 2).toFixed(1)}" y="${h - 2}" text-anchor="middle" fill="${C.muted}" font-size="10">train-half net (SAR)</text>
      <text x="11" y="${(padT + ih / 2).toFixed(1)}" text-anchor="middle" fill="${C.muted}" font-size="10" transform="rotate(-90 11 ${(padT + ih / 2).toFixed(1)})">OOS test net (SAR)</text>
    </svg>`;
  }

  function icBars(rows, opts) {
    opts = opts || {};
    const w = opts.w || 640, h = opts.h || 330;
    const list = (rows || []).slice(0, 12);
    if (!list.length) return `<div class="chart-empty">—</div>`;
    const padL = 104, padR = 46, padT = 8, padB = 22;
    const iw = w - padL - padR, ih = h - padT - padB;
    const maxAbs = Math.max(0.01, ...list.map(x => Math.abs(x.rank_ic)));
    const zeroX = padL + iw / 2;
    const rowH = ih / list.length;
    let out = "";
    list.forEach((x, i) => {
      const y = padT + i * rowH + rowH * 0.22;
      const bh = rowH * 0.56;
      const len = (Math.abs(x.rank_ic) / maxAbs) * (iw / 2 - 8);
      const pos = x.rank_ic >= 0;
      const bx = pos ? zeroX : zeroX - len;
      const col = pos ? C.green : C.red;
      out += `<text x="${padL - 8}" y="${(y + bh * 0.72).toFixed(1)}" text-anchor="end" fill="${C.text}" font-size="11" font-family="ui-monospace,Consolas,monospace">${esc(x.feature)}</text>
        <rect x="${bx.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1.5, len).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${col}" opacity=".86">
          <title>${esc(x.feature)} · rank IC ${x.rank_ic >= 0 ? "+" : ""}${x.rank_ic.toFixed(3)} · t ${x.t} · +days ${x.pos_days} · top decile ${x.top_decile_net}% / bottom ${x.bottom_decile_net}%</title>
        </rect>
        <text x="${pos ? (bx + len + 6) : (bx - 6)}" y="${(y + bh * 0.72).toFixed(1)}" text-anchor="${pos ? "start" : "end"}" fill="${col}" font-size="10.5" font-weight="600">${x.rank_ic >= 0 ? "+" : ""}${x.rank_ic.toFixed(3)}</text>`;
    });
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Feature rank IC">
      <line x1="${zeroX.toFixed(1)}" x2="${zeroX.toFixed(1)}" y1="${padT}" y2="${(padT + ih).toFixed(1)}" stroke="rgba(148,163,184,.45)"/>
      ${out}
      <text x="${padL}" y="${h - 5}" fill="${C.muted}" font-size="9.5">← negative IC</text>
      <text x="${w - padR}" y="${h - 5}" text-anchor="end" fill="${C.muted}" font-size="9.5">positive IC →</text>
    </svg>`;
  }

  function donut(parts, opts) {
    opts = opts || {};
    const size = opts.size || 150, r = 52, cx = size / 2, cy = size / 2, circ = 2 * Math.PI * r;
    const total = parts.reduce((a, b) => a + (+b.value || 0), 0) || 1;
    let off = 0, segs = "";
    parts.forEach(p => {
      const frac = (+p.value || 0) / total;
      const len = frac * circ;
      segs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.color}" stroke-width="15"
        stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"><title>${esc(p.label)}: ${p.value} (${(frac * 100).toFixed(1)}%)</title></circle>`;
      off += len;
    });
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Distribution">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,.12)" stroke-width="15"/>
      ${segs}
      <text x="${cx}" y="${cy + 2}" text-anchor="middle" fill="#e6edf7" font-size="20" font-weight="700">${nf(total, 0)}</text>
      <text x="${cx}" y="${cy + 17}" text-anchor="middle" fill="${C.muted}" font-size="9.5">${esc(opts.centerLabel || "total")}</text>
    </svg>`;
  }

  function sessionActivity(sessions, opts) {
    opts = opts || {};
    const w = opts.w || 900, h = opts.h || 150;
    const padL = 8, padR = 8, padT = 14, padB = 28;
    if (!sessions || !sessions.length) return `<div class="chart-empty">—</div>`;
    const max = Math.max(1, ...sessions.map(s => +(s.quotes_rows || 0)));
    const iw = w - padL - padR, ih = h - padT - padB;
    const bw = Math.min(30, (iw / sessions.length) * 0.62);
    const colors = { train: C.violet, purge: C.amber, test: C.cyan, "pre-split": C.muted, legacy: "rgba(148,163,184,.4)" };
    let out = "";
    sessions.forEach((s, i) => {
      const x = padL + (i + 0.5) * (iw / sessions.length) - bw / 2;
      const rows = +(s.quotes_rows || 0);
      const hh = s.core_complete ? Math.max(3, (rows / max) * ih) : 4;
      const y = padT + ih - hh;
      const col = colors[s.segment] || C.muted;
      out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="3" fill="${col}" opacity="${s.core_complete ? 0.88 : 0.35}">
        <title>${esc(s.date)} (${esc(s.weekday || "")}) · ${nf(rows, 0)} ticks · ${s.symbols || 0} symbols · ${s.size_mb || 0} MB · segment ${esc(s.segment || "")}</title></rect>`;
      if (sessions.length <= 24 || i % 2 === 0) {
        out += `<text x="${(x + bw / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="${C.muted}" font-size="8.6">${esc(String(s.date).slice(5))}</text>`;
      }
    });
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Session activity">
      <line x1="${padL}" x2="${w - padR}" y1="${(padT + ih).toFixed(1)}" y2="${(padT + ih).toFixed(1)}" stroke="rgba(148,163,184,.25)"/>
      ${out}</svg>`;
  }

  function pnlCurve(points, opts) {
    opts = opts || {};
    const w = opts.w || 720, h = opts.h || 230;
    const padL = 56, padR = 16, padT = 16, padB = 26;
    if (!points || !points.length) return `<div class="chart-empty">—</div>`;
    const vals = points.map(p => +(p.total_pnl || 0));
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    const span = (hi - lo) || 1;
    const y0 = lo - span * 0.10, y1 = hi + span * 0.10;
    const iw = w - padL - padR, ih = h - padT - padB;
    const n = points.length;
    const X = i => padL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const Y = v => padT + ih - ((v - y0) / (y1 - y0)) * ih;
    const pts = points.map((p, i) => [X(i), Y(+(p.total_pnl || 0))]);
    let grid = "";
    for (let k = 0; k <= 4; k++) {
      const v = y0 + ((y1 - y0) * k) / 4, yy = Y(v);
      grid += `<line x1="${padL}" x2="${w - padR}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="${C.grid}" stroke-dasharray="3 4"/>
        <text x="${padL - 8}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" fill="${C.muted}" font-size="10">${nf(v, 0)}</text>`;
    }
    const yz = Y(0);
    const col = vals[vals.length - 1] >= 0 ? C.green : C.red;
    let body = "";
    if (n >= 2) {
      const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
      const area = line + ` L${pts[n - 1][0].toFixed(1)},${yz.toFixed(1)} L${pts[0][0].toFixed(1)},${yz.toFixed(1)} Z`;
      const gid = "pc" + Math.random().toString(36).slice(2, 8);
      body += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${col}" stop-opacity=".26"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
        <path d="${area}" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    const dots = points.map((p, i) => `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" r="${n > 30 ? 2.2 : 3}" fill="${(p.total_pnl || 0) >= 0 ? C.green : C.red}" stroke="#08101c" stroke-width="1">
      <title>${esc(p.date)} · equity ${nf(p.equity, 2)} SAR · total P&L ${p.total_pnl >= 0 ? "+" : ""}${nf(p.total_pnl, 2)} SAR · realized ${nf(p.realized_cum, 2)} · unrealized ${nf(p.unrealized, 2)}</title></circle>`).join("");
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" width="100%" height="auto" role="img" aria-label="Cumulative net P&L">
      ${grid}
      <line x1="${padL}" x2="${w - padR}" y1="${yz.toFixed(1)}" y2="${yz.toFixed(1)}" stroke="rgba(148,163,184,.45)" stroke-dasharray="5 4"/>
      <text x="${w - padR}" y="${(yz - 5).toFixed(1)}" text-anchor="end" fill="${C.muted}" font-size="9.5">0 SAR</text>
      ${body}${dots}
      <text x="${padL}" y="${h - 6}" fill="${C.muted}" font-size="10">${esc(String(points[0].date || ""))}</text>
      <text x="${w - padR}" y="${h - 6}" text-anchor="end" fill="${C.muted}" font-size="10">${esc(String(points[n - 1].date || ""))}</text>
    </svg>`;
  }

  window.QCCharts = { sparkline, equity, bars, scatter, icBars, donut, sessionActivity, pnlCurve, C };
})();
