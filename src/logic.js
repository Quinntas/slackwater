// The rules of the fight. Knows nothing of drawing, sound or keys, so that it also runs in Node for tests.
(function (root) {
  const SW = (root.SW = root.SW || {});
  const VIEW_W = 384, VIEW_H = 216, STAGE_W = 576, FLOOR = 198, EDGE = 22;
  const GRAVITY = 0.42, BUFFER = 7, ROUND_SECONDS = 60, WINS = 2;
  const KEYS = ["left", "right", "up", "down", "light", "heavy", "kick", "special"];
  const BUTTONS = ["up", "light", "heavy", "kick", "special"];

  const noInput = () => Object.fromEntries(KEYS.map((k) => [k, false]));

  function makeFighter(id, side) {
    return {
      id, side, data: SW.FIGHTERS[id], x: 0, y: 0, vx: 0, vy: 0, dir: side === 0 ? 1 : -1,
      health: 0, lag: 0, meter: 0, wins: 0, state: "idle", t: 0, move: null, moveName: "", frame: 0, frameT: 0,
      stun: 0, landed: false, spawned: false, airMoved: false, invuln: 0, flash: 0, combo: 0, comboDamage: 0, comboShow: 0,
      guardLow: false, held: noInput(), since: Object.fromEntries(BUTTONS.map((b) => [b, 99])), motion: [], anim: "idle", animFrame: 0, animT: 0,
    };
  }

  function create(ids = ["bruna", "teo"]) {
    const g = {
      fighters: [makeFighter(ids[0], 0), makeFighter(ids[1], 1)], shots: [], effects: [], events: [],
      round: 0, phase: "intro", phaseT: 0, time: 0, tick: 0, freeze: 0, dark: 0, shake: 0, cam: (STAGE_W - VIEW_W) / 2, winner: null, result: "",
    };
    startRound(g);
    return g;
  }

  function startRound(g) {
    g.round += 1; g.phase = "intro"; g.phaseT = 0; g.time = ROUND_SECONDS * 60;
    g.shots = []; g.effects = []; g.freeze = 0; g.dark = 0; g.shake = 0; g.winner = null; g.result = "";
    g.cam = (STAGE_W - VIEW_W) / 2;
    g.fighters.forEach((f, i) => {
      const keep = { wins: f.wins, meter: f.meter };
      Object.assign(f, makeFighter(f.id, i), keep);
      f.health = f.lag = f.data.health;
      f.x = STAGE_W / 2 + (i === 0 ? -70 : 70);
    });
    emit(g, "round", { round: g.round });
  }

  function rematch(g) {
    g.fighters.forEach((f) => { f.wins = 0; f.meter = 0; });
    g.round = 0;
    startRound(g);
  }

  const emit = (g, type, more) => g.events.push(Object.assign({ type }, more));
  const airborne = (f) => f.y < 0 || f.vy < 0;
  const free = (f) => f.state === "idle" || f.state === "walk" || f.state === "crouch";
  const down = (f) => f.state === "knockdown" || f.state === "lying" || f.state === "getup";

  function setState(f, state) {
    if (f.state !== state) { f.state = state; f.t = 0; }
    if (state !== "attack") { f.move = null; f.moveName = ""; }
  }

  function play(f, anim, restart) {
    if (f.anim !== anim || restart) { f.anim = anim; f.animFrame = 0; f.animT = 0; }
  }

  // ---- input -------------------------------------------------------------

  // While a hit freezes the picture (`frozen`) presses are taken but do not grow old
  function readInput(f, input, frozen) {
    for (const b of BUTTONS) f.since[b] = input[b] && !f.held[b] ? 0 : f.since[b] + (frozen && f.since[b] <= BUFFER ? 0 : 1);
    f.held = Object.assign({}, input);
    // quarter circle forward: down, then forward within a few ticks
    const forward = f.dir > 0 ? input.right : input.left;
    // a direction let go together with the button still counts for the special
    if (f.since.special === 0) f.aimed = false;
    if (f.since.special <= 2 && (forward || input.down)) f.aimed = true;
    const sign = input.down && forward ? "df" : input.down ? "d" : forward ? "f" : "n";
    const last = f.motion[f.motion.length - 1];
    if (!last || last.sign !== sign) f.motion.push({ sign, age: 0 });
    f.motion.forEach((m) => { m.age += 1; });
    while (f.motion.length > 8 || (f.motion[0] && f.motion[0].age > 26)) {
      if (f.motion.length <= 1) break;
      f.motion.shift();
    }
  }

  const tapped = (f, b) => f.since[b] <= BUFFER;
  const consume = (f, ...bs) => bs.forEach((b) => { f.since[b] = 99; });
  function quarterCircle(f) {
    const s = f.motion.map((m) => m.sign);
    const i = s.lastIndexOf("df");
    return i > 0 && s[i - 1] === "d" && s[i + 1] === "f" && f.motion[f.motion.length - 1].age < 12;
  }

  // Which special the player asks for now, if any
  function wantedSpecial(f) {
    const back = f.dir > 0 ? f.held.left : f.held.right, fwd = f.dir > 0 ? f.held.right : f.held.left;
    if (f.meter >= 100 && tapped(f, "special") && tapped(f, "heavy")) return "super";
    if (quarterCircle(f)) {
      if (tapped(f, "kick")) return "special2";
      if (tapped(f, "light") || tapped(f, "heavy")) return "special1";
    }
    if (tapped(f, "special") && f.since.special >= 2) return (fwd || f.held.down || f.aimed) && !back ? "special2" : "special1";
    return null;
  }

  function startMove(g, f, name) {
    const m = f.data.moves[name];
    if (m.cost) {
      f.meter -= m.cost; g.dark = 46; g.freeze = 34; f.flash = 6;
      emit(g, "super", { side: f.side, title: m.title });
    }
    f.state = "attack"; f.t = 0; f.move = m; f.moveName = name; f.frame = 0; f.frameT = 0;
    f.landed = false; f.spawned = false; f.held.up = false;
    if (!m.air) f.vx = 0;
    f.invuln = 0;
    consume(f, "light", "heavy", "kick", "special");
    f.motion = [];
    play(f, m.clip, true);
    emit(g, "swing", { side: f.side, sound: m.sound, x: f.x });
  }

  function mayShoot(g, f, name) {
    const s = f.data.moves[name].spawn;
    return !s || !g.shots.some((o) => o.owner === f.side && o.kind === s.kind);
  }

  function groundActions(g, f, foe) {
    const special = wantedSpecial(f);
    if (special && mayShoot(g, f, special)) return startMove(g, f, special), true;
    if (tapped(f, "light") && tapped(f, "heavy") || (tapped(f, "light") && tapped(f, "kick"))) return startMove(g, f, "throw"), true;
    // a short wait, so that two buttons at once are not taken for one
    const ready = (b) => tapped(f, b) && f.since[b] >= 2;
    if (ready("kick")) return startMove(g, f, f.held.down ? "sweep" : "kick"), true;
    if (ready("heavy")) return startMove(g, f, "heavy"), true;
    if (ready("light")) return startMove(g, f, "jab"), true;
    if (tapped(f, "up") || f.held.up) {
      consume(f, "up");
      const way = (f.held.right ? 1 : 0) - (f.held.left ? 1 : 0);
      setState(f, "jump"); f.vy = -f.data.jumpV; f.vx = way * f.data.jumpX; f.airMoved = false;
      play(f, "jump", true);
      emit(g, "jump", { x: f.x });
      return true;
    }
    return false;
  }

  // ---- one fighter, one tick ---------------------------------------------

  function updateFighter(g, f, foe) {
    f.t += 1;
    if (f.flash > 0) f.flash -= 1;
    if (f.invuln > 0) f.invuln -= 1;
    if (f.comboShow > 0) f.comboShow -= 1;
    if (f.lag > f.health && !(f.state === "hurt" || down(f))) f.lag = Math.max(f.health, f.lag - 9);

    if (free(f)) {
      f.dir = foe.x >= f.x ? 1 : -1;
      if (g.phase === "fight" && groundActions(g, f, foe)) { /* started something */ }
      else if (f.held.down) { setState(f, "crouch"); f.vx = 0; play(f, "crouch"); }
      else {
        const way = (f.held.right ? 1 : 0) - (f.held.left ? 1 : 0);
        if (way && g.phase === "fight") {
          const fwd = way === f.dir;
          setState(f, "walk"); f.vx = way * (fwd ? f.data.walk : f.data.back);
          play(f, "walk"); f.walkBack = !fwd;
        } else { setState(f, "idle"); f.vx = 0; play(f, "idle"); }
      }
    } else if (f.state === "attack") updateMove(g, f, foe);
    else if (f.state === "jump") {
      if (!f.airMoved && g.phase === "fight" && f.t > 3 && ["light", "heavy", "kick"].some((b) => tapped(f, b))) {
        f.airMoved = true;
        startMove(g, f, "airkick");
      }
    } else if (f.state === "hurt" || f.state === "guard") {
      f.vx *= 0.86;
      if (f.state === "guard") play(f, f.guardLow ? "crouch_guard" : "guard");
      if (--f.stun <= 0) { setState(f, "idle"); f.vx = 0; play(f, "idle"); }
    } else if (f.state === "lying") {
      f.vx *= 0.8;
      if (f.t > 26 && f.health > 0) { setState(f, "getup"); play(f, "getup", true); }
    } else if (f.state === "getup") {
      f.vx = 0; f.invuln = 6;
      if (f.t >= 18) { setState(f, "idle"); f.invuln = 8; play(f, "idle"); }
    } else if (f.state === "thrown") {
      f.vx = 0;
      // whoever held them was hit and let go
      if (!(foe.state === "attack" && foe.move.grab !== undefined && foe.landed)) { setState(f, "idle"); play(f, "idle"); }
    }

    // move
    f.x += f.vx;
    if (airborne(f) || f.y < 0) {
      f.y += f.vy; f.vy += GRAVITY;
      if (f.y >= 0 && f.vy > 0) land(g, f);
    }
    f.x = Math.max(EDGE, Math.min(STAGE_W - EDGE, f.x));
  }

  function land(g, f) {
    f.y = 0; f.vy = 0;
    emit(g, "land", { x: f.x, hard: f.state === "knockdown" });
    if (f.state === "knockdown") { setState(f, "lying"); f.vx *= 0.5; g.shake = Math.max(g.shake, 5); return; }
    if (f.state === "attack" && !f.move.air) { f.vx = 0; return; }
    setState(f, "idle"); f.vx = 0; play(f, "idle");
  }

  function updateMove(g, f, foe) {
    const m = f.move, step = m.step && m.step[f.frame];
    if (!m.air) f.vx = step ? step * f.dir : airborne(f) ? f.vx : 0;
    if (m.invuln && m.invuln.includes(f.frame)) f.invuln = 2;

    if (m.grab !== undefined) {
      if (f.frame === m.grab && f.frameT === 0) {
        const near = Math.abs(foe.x - f.x) <= m.range && !airborne(foe) && !down(foe) && foe.state !== "thrown" && foe.state !== "hurt" && foe.state !== "guard" && foe.invuln <= 0;
        if (near) { f.landed = true; setState(foe, "thrown"); foe.dir = -f.dir; play(foe, "hurt", true); emit(g, "grab", { x: foe.x }); }
      }
      if (f.landed && f.frame === m.grab && foe.state === "thrown") foe.x += (f.x + f.dir * 30 - foe.x) * 0.5;
      if (f.landed && f.frame === m.release && f.frameT === 0 && foe.state === "thrown") {
        damage(g, f, foe, m.dmg);
        knock(foe, f.dir * 4.2, 5.4);
        g.freeze = 6; g.shake = 8;
        spark(g, foe.x, -50, f.dir, "hit"); emit(g, "hit", { sound: "heavy", x: foe.x });
      }
    }
    if (m.rise && f.frame === m.rise.frame && f.frameT === 0) f.vy = -m.rise.v;
    if (m.spawn && !f.spawned && f.frame >= m.spawn.frame) {
      f.spawned = true;
      const s = SW.SHOTS[m.spawn.kind];
      g.shots.push({ kind: m.spawn.kind, data: s, owner: f.side, dir: f.dir, x: f.x + f.dir * m.spawn.x, y: -m.spawn.y, t: 0, hits: s.hits, wait: 0, frame: 0, frameT: 0 });
      if (s.ground) g.shake = 14;
      emit(g, "shot", { kind: m.spawn.kind, x: f.x });
    }
    // a normal that connected may run into a special
    if (m.cancel && f.landed && g.phase === "fight") {
      const special = wantedSpecial(f);
      if (special && mayShoot(g, f, special)) return startMove(g, f, special);
    }

    f.frameT += 1;
    if (f.frameT >= m.ticks[f.frame]) {
      f.frameT = 0;
      if (f.frame < m.ticks.length - 1) f.frame += 1;
      else if (m.air || airborne(f)) f.frameT = m.ticks[f.frame] - 1; // holds until the ground
      else { setState(f, f.held.down ? "crouch" : "idle"); f.vx = 0; play(f, f.state); if (f.state === "crouch") f.animFrame = 1; }
    }
  }

  // ---- hits ---------------------------------------------------------------

  const worldBox = (x, y, dir, b) => ({ l: dir > 0 ? x + b[0] : x - b[0] - b[2], r: dir > 0 ? x + b[0] + b[2] : x - b[0], t: y - b[1] - b[3], b: y - b[1] });
  const touch = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

  function hurtBox(f) {
    if (f.invuln > 0 || down(f) || f.state === "thrown") return null;
    const low = f.state === "crouch" || (f.state === "guard" && f.guardLow) || (f.move && f.move.crouch);
    const h = low ? f.data.crouchHeight : airborne(f) ? f.data.height - 24 : f.data.height;
    const lift = airborne(f) ? 16 : 0;
    return { l: f.x - f.data.width / 2, r: f.x + f.data.width / 2, t: f.y - lift - h, b: f.y - lift };
  }

  function strikeBox(f) {
    const m = f.move;
    if (f.state !== "attack" || !m.active || f.landed || !m.active.includes(f.frame)) return null;
    return worldBox(f.x, f.y, f.dir, m.box);
  }

  function shotBox(s) {
    const d = s.data;
    if (d.active && !d.active.includes(s.frame)) return null;
    if (s.hits <= 0 || s.wait > 0) return null;
    const b = d.box;
    return d.ground ? worldBox(s.x, 0, s.dir, b) : { l: s.dir > 0 ? s.x + b[0] : s.x - b[0] - b[2], r: s.dir > 0 ? s.x + b[0] + b[2] : s.x - b[0], t: s.y + b[1], b: s.y + b[1] + b[3] };
  }

  function guards(f, hit, fromX) {
    if (airborne(f) || !(free(f) || f.state === "guard")) return false;
    const away = fromX > f.x ? f.held.left : f.held.right;
    if (!away) return false;
    if (hit.low && !f.held.down) return false;
    if (hit.overhead && f.held.down) return false;
    return true;
  }

  function damage(g, by, f, amount) {
    by.combo += 1; by.comboDamage += amount;
    if (by.combo > 1) by.comboShow = 70;
    f.health = Math.max(0, f.health - amount);
    f.flash = 5;
    by.meter = Math.min(100, by.meter + amount / 11);
    f.meter = Math.min(100, f.meter + amount / 20);
  }

  function knock(f, vx, vy) {
    setState(f, "knockdown"); f.t = 0;
    f.vx = vx; f.vy = -vy; f.y = Math.min(f.y, -1);
    play(f, "knockdown", true);
  }

  function spark(g, x, y, dir, kind) { g.effects.push({ kind, x, y, dir, t: 0 }); }

  function connect(g, by, foe, hit, at, dir, chip) {
    const fromX = dir > 0 ? foe.x - 1 : foe.x + 1;
    const heavy = hit.dmg >= 75;
    if (guards(foe, hit, fromX)) {
      foe.guardLow = foe.held.down;
      setState(foe, "guard"); foe.t = 0; foe.stun = hit.guardStun; foe.vx = dir * hit.push;
      play(foe, foe.guardLow ? "crouch_guard" : "guard", true);
      if (chip) foe.health = Math.max(1, foe.health - Math.round(hit.dmg * 0.15));
      by.meter = Math.min(100, by.meter + 2); foe.meter = Math.min(100, foe.meter + 2);
      spark(g, at.x, at.y, dir, "block"); g.freeze = Math.max(g.freeze, 5);
      emit(g, "block", { x: at.x });
      recoil(by, foe, dir, hit);
      return;
    }
    if (foe.state !== "hurt" && foe.state !== "knockdown") { by.combo = 0; by.comboDamage = 0; }
    const scale = Math.max(0.35, 1 - by.combo * 0.12);
    damage(g, by, foe, Math.max(1, Math.round(hit.dmg * scale)));
    foe.dir = -dir;
    if (foe.health <= 0 || hit.down || airborne(foe)) knock(foe, dir * Math.max(2, hit.push * 0.75), hit.launch || (foe.health <= 0 ? 5.6 : 3.8));
    else { setState(foe, "hurt"); foe.t = 0; foe.stun = hit.stun; foe.vx = dir * hit.push; play(foe, "hurt", true); foe.hurtLow = hit.low; }
    spark(g, at.x, at.y, dir, "hit");
    g.freeze = Math.max(g.freeze, heavy ? 9 : 6); g.shake = Math.max(g.shake, heavy ? 7 : 3);
    emit(g, "hit", { sound: hit.sound || (heavy ? "heavy" : "light"), x: at.x });
    recoil(by, foe, dir, hit);
  }

  // In the corner the attacker is pushed back instead
  function recoil(by, foe, dir, hit) {
    const cornered = dir > 0 ? foe.x >= STAGE_W - EDGE - 2 : foe.x <= EDGE + 2;
    if (cornered && !airborne(by) && by.state === "attack") by.x -= dir * hit.push * 3;
  }

  function middle(a, b) {
    return { x: (Math.max(a.l, b.l) + Math.min(a.r, b.r)) / 2, y: (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2 };
  }

  function resolveHits(g) {
    const [a, b] = g.fighters;
    const pairs = [[a, b], [b, a]].map(([by, foe]) => ({ by, foe, m: by.move, name: by.moveName, s: strikeBox(by), h: hurtBox(foe) }));
    // both may strike at the same moment, and the first hit ends the other's move
    for (const { by, foe, m, name, s, h } of pairs) {
      if (!s || !h || !touch(s, h)) continue;
      by.landed = true;
      connect(g, by, foe, m, middle(s, h), by.dir, name.startsWith("special"));
    }
  }

  function updateShots(g) {
    for (const s of g.shots) {
      s.t += 1; if (s.wait > 0) s.wait -= 1;
      s.x += s.data.vx * s.dir;
      if (s.data.ticks) {
        if (++s.frameT >= s.data.ticks[s.frame]) { s.frameT = 0; s.frame += 1; if (s.frame >= s.data.ticks.length) s.dead = true; }
      } else s.frame = Math.floor(s.t / s.data.loop);
      if (s.data.life && s.t > s.data.life || s.x < -60 || s.x > STAGE_W + 60) s.dead = true;
      if (s.dead) continue;
      const box = shotBox(s), foe = g.fighters[1 - s.owner];
      let h = hurtBox(foe);
      // several hits in a row also reach someone who is already in the air
      if (!h && s.data.hits > 1 && s.hits < s.data.hits && foe.state === "knockdown") h = { l: foe.x - 16, r: foe.x + 16, t: foe.y - 60, b: foe.y };
      if (box && h && touch(box, h)) {
        s.hits -= 1; s.wait = s.data.every || 0;
        const last = s.hits <= 0;
        connect(g, g.fighters[s.owner], foe, Object.assign({}, s.data, { down: s.data.down, launch: last ? s.data.launch : s.data.hits > 1 ? 3.2 : s.data.launch }), middle(box, h), s.dir, true);
        if (last && !s.data.ground) s.dead = true;
      }
    }
    // two projectiles meet
    for (const s of g.shots) for (const o of g.shots) {
      if (s.owner >= o.owner || s.dead || o.dead) continue;
      const a = shotBox(s), b = shotBox(o);
      if (!a || !b || !touch(a, b)) continue;
      if (!s.data.ground) s.dead = true;
      if (!o.data.ground) o.dead = true;
      const m = middle(a, b);
      spark(g, m.x, m.y, 1, "hit"); emit(g, "block", { x: m.x });
    }
    g.shots = g.shots.filter((s) => !s.dead);
  }

  function separate(g) {
    const [a, b] = g.fighters;
    if (down(a) || down(b) || a.state === "thrown" || b.state === "thrown") return;
    if (Math.abs(a.y - b.y) > 56) return;
    const need = (a.data.width + b.data.width) / 2, gap = b.x - a.x, over = need - Math.abs(gap);
    if (over <= 0) return;
    const way = gap === 0 ? (a.dir > 0 ? 1 : -1) : Math.sign(gap);
    a.x -= (way * over) / 2; b.x += (way * over) / 2;
    for (const [f, o, w] of [[a, b, way], [b, a, -way]]) {
      if (f.x < EDGE) { f.x = EDGE; o.x = EDGE + need; } else if (f.x > STAGE_W - EDGE) { f.x = STAGE_W - EDGE; o.x = f.x - need; }
    }
  }

  function keepInView(g) {
    const [a, b] = g.fighters, most = VIEW_W - 44;
    if (Math.abs(a.x - b.x) > most) {
      const over = Math.abs(a.x - b.x) - most, way = Math.sign(b.x - a.x);
      const am = Math.abs(a.vx), bm = Math.abs(b.vx), sum = am + bm || 1;
      a.x += way * over * (am + bm ? am / sum : 0.5); b.x -= way * over * (am + bm ? bm / sum : 0.5);
    }
    const want = Math.max(0, Math.min(STAGE_W - VIEW_W, (a.x + b.x) / 2 - VIEW_W / 2));
    g.cam += (want - g.cam) * 0.18;
  }

  function animate(f) {
    const c = f.data.clips[f.anim];
    if (f.state === "attack") { f.animFrame = f.frame; return; }
    if (f.anim === "jump") { f.animFrame = f.t < 4 ? 0 : f.vy < -1.6 ? 1 : f.vy < 2 ? 2 : 3; return; }
    if (f.anim === "knockdown") { f.animFrame = f.state === "lying" ? (f.t < 6 ? 2 : 3) : f.vy < 0.5 ? 0 : 1; return; }
    if (f.anim === "hurt") { f.animFrame = f.state === "thrown" ? 1 : f.t < 4 ? 0 : f.stun > 5 ? 1 : 2; return; }
    if (!c || !c.ticks) return;
    if (++f.animT >= c.ticks) { f.animT = 0; f.animFrame += 1; }
  }

  // ---- the whole game, one tick -------------------------------------------

  function step(g, inputs) {
    g.events = []; g.tick += 1;
    if (g.dark > 0) g.dark -= 1;
    g.fighters.forEach((f, i) => readInput(f, g.phase === "fight" ? inputs[i] : noInput(), g.freeze > 0));
    if (g.freeze > 0) { g.freeze -= 1; for (const f of g.fighters) if (f.flash > 0) f.flash -= 1; return g.events; }
    if (g.shake > 0) g.shake -= 1;
    g.phaseT += 1;
    const [a, b] = g.fighters;
    // after a K.O. the fall is shown in slow motion
    const slow = g.phase === "ko" && g.phaseT < 80 && g.phaseT % 3 !== 0;
    if (!slow) {
      updateFighter(g, a, b); updateFighter(g, b, a);
      separate(g);
      if (g.phase === "fight") { resolveHits(g); }
      updateShots(g);
      g.effects.forEach((e) => { e.t += 1; });
      g.effects = g.effects.filter((e) => e.t < 24);
      g.fighters.forEach(animate);
    }
    for (const [f, o] of [[a, b], [b, a]]) if (f.combo && !["hurt", "knockdown", "thrown"].includes(o.state) && !f.comboShow) { f.combo = 0; f.comboDamage = 0; }
    keepInView(g);

    if (g.phase === "intro" && g.phaseT === 70) emit(g, "fight");
    if (g.phase === "intro" && g.phaseT >= 100) { g.phase = "fight"; g.phaseT = 0; }
    else if (g.phase === "fight") {
      g.time -= 1;
      if (a.health <= 0 || b.health <= 0) endRound(g, a.health <= 0 && b.health <= 0 ? null : a.health > 0 ? a : b, "K.O.");
      else if (g.time <= 0) {
        const pa = a.health / a.data.health, pb = b.health / b.data.health;
        endRound(g, pa === pb ? null : pa > pb ? a : b, "TIME UP");
      }
    } else if (g.phase === "ko") {
      const w = g.winner, settled = g.fighters.every((f) => !airborne(f) && f.state !== "attack" && f.state !== "hurt" && f.state !== "guard");
      if (g.phaseT > 100 && (settled || g.phaseT > 260)) {
        g.phase = "win"; g.phaseT = 0; g.shots = [];
        if (w) { setState(w, "win"); w.vx = 0; w.y = 0; w.vy = 0; play(w, "win", true); emit(g, "win", { side: w.side }); }
      }
    } else if (g.phase === "win" && g.phaseT > 130) {
      if (a.wins >= WINS || b.wins >= WINS) { g.phase = "over"; g.phaseT = 0; } else startRound(g);
    }
    return g.events;
  }

  function endRound(g, winner, result) {
    g.phase = "ko"; g.phaseT = 0; g.winner = winner; g.result = winner || result !== "K.O." ? result : "DOUBLE K.O.";
    // a draw counts for both, but nobody wins the match by it
    if (winner) winner.wins += 1;
    g.freeze = 14; g.shake = 12;
    emit(g, "ko", { result: g.result });
  }

  // ---- computer opponent ---------------------------------------------------

  function makeCpu(level = 0.6, random = Math.random) {
    let plan = noInput(), left = 0, tapWait = 0;
    return function think(g, side) {
      const me = g.fighters[side], foe = g.fighters[1 - side];
      const gap = Math.abs(foe.x - me.x), toward = foe.x > me.x ? "right" : "left", away = toward === "right" ? "left" : "right";
      const threat = (foe.state === "attack" && gap < 96 && foe.move.active && foe.frame <= Math.max(...foe.move.active)) ||
        g.shots.some((s) => s.owner !== side && Math.abs(s.x - me.x) < 80);
      if (threat && !me.cpuSaw) { me.cpuSaw = true; me.cpuGuards = random() < level; }
      if (!threat) me.cpuSaw = false;
      if (threat && me.cpuGuards && me.state !== "attack") {
        plan = noInput(); plan[away] = true; plan.down = !!(foe.move && foe.move.low) || (!(foe.move && foe.move.overhead) && random() < 0.3); left = 3;
        return plan;
      }
      if (left-- > 0) { if (tapWait-- <= 0) for (const b of ["light", "heavy", "kick", "special", "up"]) plan[b] = false; return plan; }
      plan = noInput(); tapWait = 3;
      const r = random();
      if (me.state === "attack" && me.landed && me.move.cancel && r < level * 0.6) { plan.special = true; if (r < level * 0.3) plan[toward] = true; left = 6; return plan; }
      if (me.meter >= 100 && gap < 110 && r < 0.4) { plan.special = plan.heavy = true; left = 8; return plan; }
      if (airborne(foe) && gap < 70 && r < level * 0.7) { if (me.id === "teo") plan[toward] = plan.special = true; else plan.heavy = true; left = 10; return plan; }
      if (gap > 150) {
        if (r < 0.28) plan.special = true; else if (r < 0.4) { plan.up = true; plan[toward] = true; } else plan[toward] = true;
        left = 14 + Math.floor(random() * 16);
      } else if (gap > 72) {
        if (r < 0.14) plan.special = true; else if (r < 0.26) { plan.special = true; plan[toward] = true; }
        else if (r < 0.38) { plan.up = true; plan[toward] = true; me.cpuAir = true; } else if (r < 0.5) plan[away] = true; else plan[toward] = true;
        left = 10 + Math.floor(random() * 12);
      } else {
        if (r < 0.26) plan.light = true; else if (r < 0.44) plan.heavy = true; else if (r < 0.6) plan.kick = true;
        else if (r < 0.72) { plan.down = true; plan.kick = true; } else if (r < 0.8) { plan.light = plan.heavy = true; } else plan[away] = true;
        left = 8 + Math.floor(random() * (18 - level * 10));
      }
      if (me.state === "jump" && gap < 60) plan.kick = true;
      return plan;
    };
  }

  Object.assign(SW, { create, step, rematch, makeCpu, noInput, hurtBox, strikeBox, shotBox, airborne, VIEW_W, VIEW_H, STAGE_W, FLOOR, KEYS });
})(typeof window === "undefined" ? globalThis : window);
