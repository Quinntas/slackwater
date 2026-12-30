// Draws the fight at 384x216. Everything lands on whole pixels.
(function () {
  const SW = window.SW, { VIEW_W, VIEW_H, FLOOR } = SW;
  const images = {}, white = {};
  const C = { ink0: "#0d0914", ink1: "#1a1322", ink2: "#2b2136", red: "#a81f22", hot: "#e2401f", orange: "#fb7d1e", gold: "#ffc13d", pale: "#fff3b0", teal: "#1c919a", sea: "#4ecbb8", mint: "#b4f5dc", deep: "#12607d", paper: "#fcf5e0", rule: "#66566f" };
  const STAGE_LAYERS = [["0-sky", 0.1], ["1-far", 0.3], ["2-middle", 0.65], ["3-near", 1]];

  function load() {
    const files = [...Object.values(SW.ASSETS.sheets), ...Object.values(SW.ASSETS.fonts)].map((s) => s.image);
    return Promise.all(files.map((src) => new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => { images[src] = im; ok(); };
      im.onerror = () => no(new Error("Missing picture: " + src));
      im.src = src;
    })));
  }

  function whiteOf(src) {
    if (white[src]) return white[src];
    const im = images[src], c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = im.width; c.height = im.height;
    x.drawImage(im, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
    return (white[src] = c);
  }

  // (x, y) is where the point (ax, ay) of the sprite's canvas comes to lie
  function sprite(ctx, name, frame, x, y, ax, ay, dir = 1, flash = false) {
    const s = SW.ASSETS.sheets[name];
    if (!s) return;
    const [fx, fy, w, h, ox, oy] = s.frames[Math.max(0, Math.min(s.frames.length - 1, frame))];
    x = Math.round(x); y = Math.round(y);
    ctx.save();
    ctx.translate(x, y);
    if (dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(flash ? whiteOf(s.image) : images[s.image], fx, fy, w, h, ox - ax, oy - ay, w, h);
    ctx.restore();
  }

  function textWidth(font, text) {
    const f = SW.ASSETS.fonts[font];
    return [...text].reduce((n, c) => n + (f.glyphs[c] || f.glyphs["?"])[6], 0);
  }
  function text(ctx, font, str, x, y, align = "left") {
    const f = SW.ASSETS.fonts[font];
    x = Math.round(align === "center" ? x - textWidth(font, str) / 2 : align === "right" ? x - textWidth(font, str) : x);
    for (const c of str) {
      const [gx, gy, w, h, ox, oy, adv] = f.glyphs[c] || f.glyphs["?"];
      if (w && h) ctx.drawImage(images[f.image], gx, gy, w, h, x + ox, Math.round(y) + oy, w, h);
      x += adv;
    }
  }

  function shadow(ctx, x, wide, lift) {
    const w = Math.max(10, Math.round(wide * (1 - Math.min(0.5, lift / 160))));
    ctx.fillStyle = C.ink1; ctx.globalAlpha = 0.45;
    for (const [dy, part] of [[-2, 0.72], [-1, 0.92], [0, 1], [1, 0.92], [2, 0.7]]) {
      const l = Math.round(w * part);
      ctx.fillRect(Math.round(x - l / 2), FLOOR + dy, l, 1);
    }
    ctx.globalAlpha = 1;
  }

  function fighter(ctx, f, cam) {
    const set = SW.ASSETS.fighters[f.id] || {}, clip = set[f.anim] || set.idle;
    if (!clip) return;
    const s = SW.ASSETS.sheets[clip.sheet], c = f.data.clips[f.anim];
    let n = f.animFrame;
    if (c && c.loop) { n %= clip.count; if (f.anim === "walk" && f.walkBack) n = clip.count - 1 - n; }
    n = Math.min(n, clip.count - 1);
    const shiver = f.state === "hurt" && f.t < 5 ? (f.t % 2 ? 1 : -1) : 0;
    sprite(ctx, clip.sheet, clip.from + n, f.x - cam + shiver, FLOOR + f.y, s.w / 2, s.h - 2, f.dir, f.flash > 2);
  }

  function shot(ctx, s, cam) {
    const a = SW.ASSETS.sheets[s.data.sheet];
    if (!a) return;
    const n = s.data.ticks ? s.frame : s.frame % a.frames.length;
    if (s.data.ground) sprite(ctx, s.data.sheet, n, s.x - cam, FLOOR + 1, a.w / 2, a.h, s.dir);
    else sprite(ctx, s.data.sheet, n, s.x - cam, FLOOR + s.y, a.w / 2, a.h / 2, s.dir);
  }

  function stage(ctx, cam) {
    for (const [layer, scroll] of STAGE_LAYERS) sprite(ctx, "breakers-beach." + layer, 0, -cam * scroll, 0, 0, 0);
  }

  // Sparks that fall from the two cutting torches on the wreck
  const TORCHES = [[470, 108], [466, 141]];
  function sparks(ctx, cam, tick) {
    TORCHES.forEach(([tx, ty], n) => {
      if ((tick + n * 90) % 260 > 170) return; // the welder takes a break
      const x0 = Math.round(tx - cam * 0.65);
      for (let i = 0; i < 9; i++) {
        const age = (tick * 0.5 + i * 7 + n * 13) % 60, born = Math.floor((tick * 0.5 + i * 7 + n * 13) / 60), way = ((born * 37 + i * 53) % 17) - 8;
        const y = ty + 0.014 * age * age + age * 0.15;
        if (y > 172) continue;
        ctx.fillStyle = age < 12 ? C.pale : age < 28 ? C.gold : age < 42 ? C.orange : C.red;
        ctx.fillRect(Math.round(x0 + way * age * 0.035), Math.round(y), 1, 1);
      }
      if (tick % 6 < 4) { ctx.fillStyle = "#ffffff"; ctx.fillRect(x0 - 1, ty, 3, 1); ctx.fillRect(x0, ty - 1, 1, 3); }
    });
  }

  // Bars grow towards the middle of the screen; `flip` is player 2
  function bar(ctx, x, y, w, h, part, tones, flip) {
    const n = Math.round(w * Math.max(0, Math.min(1, part)));
    if (!n) return;
    const l = flip ? x : x + w - n;
    ctx.fillStyle = tones[1]; ctx.fillRect(l, y, n, h);
    ctx.fillStyle = tones[2]; ctx.fillRect(l, y, n, Math.max(1, Math.floor(h / 4)));
    ctx.fillStyle = tones[0]; ctx.fillRect(l, y + h - Math.max(1, Math.floor(h / 4)), n, Math.max(1, Math.floor(h / 4)));
  }

  function hud(ctx, g) {
    g.fighters.forEach((f, i) => {
      const flip = i === 1, d = flip ? -1 : 1, at = (x) => (flip ? VIEW_W - x : x);
      sprite(ctx, "health-frame", 0, at(18), 4, 0, 0, d);
      const inner = (x, w) => (flip ? VIEW_W - x - w : x);
      const part = f.health / f.data.health, lag = f.lag / f.data.health;
      bar(ctx, inner(24, 143), 7, 143, 8, lag, [C.red, C.hot, C.orange], flip);
      const low = part < 0.25 && g.tick % 24 < 12;
      bar(ctx, inner(24, 143), 7, 143, 8, part, low ? [C.hot, C.orange, C.pale] : [C.orange, C.gold, C.pale], flip);
      sprite(ctx, "portrait-frame", 0, at(4), 18, 0, 0, d);
      sprite(ctx, f.id + "-portrait", 0, at(7), 21, 0, 0, d);
      text(ctx, "small-font", f.data.name, at(44), 18, flip ? "right" : "left");
      for (let w = 0; w < 2; w++) sprite(ctx, "round-lamp", f.wins > w ? 1 : 0, at(154 - w * 14), 20, 0, 0, d);
      sprite(ctx, "tide-meter-frame", 0, at(6), 201, 0, 0, d);
      const full = f.meter >= 100;
      // the meter fills from the outside in
      const n = f.meter / 100;
      ctx.save(); if (flip) { ctx.translate(VIEW_W, 0); ctx.scale(-1, 1); }
      bar(ctx, 14, 204, 97, 6, n, full && g.tick % 12 < 6 ? [C.sea, C.mint, C.paper] : [C.deep, C.teal, C.sea], true);
      ctx.restore();
      if (full) text(ctx, "small-font", "SUPER", at(118), 199, flip ? "right" : "left");
      if (f.comboShow > 0 && f.combo > 1) {
        text(ctx, "big-font", String(f.combo), at(12), 62, flip ? "right" : "left");
        text(ctx, "small-font", "HITS", at(14 + textWidth("big-font", String(f.combo))), 80, flip ? "right" : "left");
      }
    });
    sprite(ctx, "timer-plate", 0, 172, 2, 0, 0);
    text(ctx, "small-font", String(Math.max(0, Math.ceil(g.time / 60))).padStart(2, "0"), 192, 11, "center");
  }

  function banner(ctx, g) {
    const big = (s, y = 52) => text(ctx, "big-font", s, VIEW_W / 2, y, "center");
    if (g.phase === "intro") big(g.phaseT < 66 ? "ROUND " + g.round : "FIGHT!");
    else if (g.phase === "fight" && g.phaseT < 24) big("FIGHT!");
    else if (g.phase === "ko" && g.phaseT < 96) big(g.result);
    else if (g.phase === "win" || g.phase === "over") {
      big(g.winner ? g.winner.data.short + " WINS" : "DRAW");
      if (g.phase === "over" && g.tick % 60 < 42) text(ctx, "small-font", "ENTER: REMATCH", VIEW_W / 2, 88, "center");
    }
    if (g.dark > 0 && g.superTitle) text(ctx, "big-font", g.superTitle, VIEW_W / 2, 52, "center");
  }

  function boxes(ctx, g, cam) {
    const box = (b, color) => { if (b) { ctx.strokeStyle = color; ctx.strokeRect(Math.round(b.l - cam) + 0.5, Math.round(FLOOR + b.t) + 0.5, Math.round(b.r - b.l), Math.round(b.b - b.t)); } };
    g.fighters.forEach((f) => { box(SW.hurtBox(f), "#4ecbb8"); box(SW.strikeBox(f), "#ff0040"); });
    g.shots.forEach((s) => box(SW.shotBox(s), "#ff0040"));
  }

  const KEYS_SOLO = [["MOVE", "W A S D  OR  ARROWS"], ["LIGHT", "J  OR  F"], ["HEAVY", "K  OR  G"], ["KICK", "L  OR  H"], ["SPECIAL", "I  OR  SPACE"]];
  const KEYS_DUO = [["", "PLAYER 1", "PLAYER 2"], ["MOVE", "W A S D", "ARROWS"], ["LIGHT", "F", "J"], ["HEAVY", "G", "K"], ["KICK", "H", "L"], ["SPECIAL", "SPACE", "I"]];

  function panel(ctx, g, ui) {
    ctx.fillStyle = C.ink0; ctx.globalAlpha = 0.86; ctx.fillRect(34, 24, 316, 172); ctx.globalAlpha = 1;
    ctx.fillStyle = C.gold; ctx.fillRect(34, 24, 316, 1); ctx.fillRect(34, 195, 316, 1);
    const t = (s, x, y, a) => text(ctx, "small-font", s, x, y, a);
    const duo = ui.players === 2;
    (duo ? KEYS_DUO : KEYS_SOLO).forEach((row, i) => { const ry = 28 + i * 12; t(row[0], 46, ry); t(row[1], 100, ry); if (row[2]) t(row[2], 168, ry); });
    const y = 116, a = g.fighters[0].data.moves, b = g.fighters[1].data.moves;
    ctx.fillStyle = C.rule; ctx.fillRect(46, 113, 292, 1);
    t(g.fighters[0].data.name, 158, 100); t(g.fighters[1].data.name, 252, 100);
    [["SPECIAL", a.special1.title, b.special1.title], ["FORWARD + SPECIAL", a.special2.title, b.special2.title], ["HEAVY + SPECIAL", a.super.title, b.super.title], ["LIGHT + HEAVY", "THROW", "THROW"]]
      .forEach((r, i) => { t(r[0], 46, y + i * 12); t(r[1], 158, y + i * 12); t(r[2], 252, y + i * 12); });
    t(duo ? "" : "BLOCK: HOLD BACK", 238, 40); t(duo ? "" : "LOW: DOWN + KICK", 238, 52); t(duo ? "" : "SUPER: METER FULL", 238, 64);
    t("1 / 2: PLAYERS", 46, 167); t("TAB: SWAP FIGHTERS", 134, 167); t("M: SOUND", 256, 167);
    if (ui.tick % 60 < 44) t(ui.started ? "ENTER: BACK TO THE FIGHT" : "ENTER: FIGHT", VIEW_W / 2, 181, "center");
  }

  function draw(ctx, g, ui) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = C.ink0; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const strength = Math.ceil(g.shake / 4), jolt = g.shake > 0 && !ui.paused ? (g.tick % 4 < 2 ? strength : -strength) : 0;
    const cam = Math.round(g.cam);
    ctx.save(); ctx.translate(0, jolt);
    stage(ctx, cam);
    sparks(ctx, cam, ui.tick);
    if (g.dark > 0) { ctx.fillStyle = C.ink0; ctx.globalAlpha = 0.72; ctx.fillRect(0, -8, VIEW_W, VIEW_H + 16); ctx.globalAlpha = 1; }
    g.fighters.forEach((f) => shadow(ctx, f.x - cam, f.state === "lying" ? 76 : f.data.width * 1.7, -f.y));
    // whoever strikes is in front
    const order = g.fighters[1].state === "attack" ? [0, 1] : [1, 0];
    order.forEach((i) => fighter(ctx, g.fighters[i], cam));
    g.shots.forEach((s) => shot(ctx, s, cam));
    g.effects.forEach((e) => {
      const name = e.kind === "hit" ? "hit-spark" : "block-spark", s = SW.ASSETS.sheets[name], n = Math.floor(e.t / 3);
      if (s && n < s.frames.length) sprite(ctx, name, n, e.x - cam, FLOOR + e.y, s.w / 2, s.h / 2, e.dir);
    });
    if (ui.debug) boxes(ctx, g, cam);
    ctx.restore();
    if (ui.paused) return panel(ctx, g, ui);
    hud(ctx, g);
    banner(ctx, g);
  }

  Object.assign(SW, { load, draw });
})();
