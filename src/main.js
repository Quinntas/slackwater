// Keys, gamepads and the loop.
(function () {
  const SW = window.SW, query = new URLSearchParams(location.search);
  const canvas = document.getElementById("screen"), ctx = canvas.getContext("2d");
  const ui = { paused: !query.has("demo"), started: query.has("demo"), players: 1, debug: query.has("debug"), tick: 0 };
  let order = ["bruna", "teo"], game = SW.create(order), cpus = [SW.makeCpu(0.6), SW.makeCpu(0.55)];
  const pressed = new Set(), taps = new Set();

  const MOVE_1 = { left: ["KeyA"], right: ["KeyD"], up: ["KeyW"], down: ["KeyS"] };
  const LEFT_HAND = { light: ["KeyF"], heavy: ["KeyG"], kick: ["KeyH"], special: ["Space"] };
  const RIGHT_HAND = { light: ["KeyJ"], heavy: ["KeyK"], kick: ["KeyL"], special: ["KeyI"] };
  const ARROWS = { left: ["ArrowLeft"], right: ["ArrowRight"], up: ["ArrowUp"], down: ["ArrowDown"] };
  const join = (a, b) => Object.fromEntries(SW.KEYS.map((k) => [k, [...(a[k] || []), ...(b[k] || [])]]));
  const DUO = [join(MOVE_1, LEFT_HAND), join(ARROWS, RIGHT_HAND)], SOLO = join(join(MOVE_1, LEFT_HAND), join(ARROWS, RIGHT_HAND));
  const USED = new Set([...Object.values(SOLO).flat(), "Tab", "Enter"]);

  function pad(input, n) {
    const p = navigator.getGamepads && navigator.getGamepads()[n];
    if (!p) return input;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed), x = p.axes[0] || 0, y = p.axes[1] || 0;
    input.left ||= x < -0.4 || b(14); input.right ||= x > 0.4 || b(15); input.up ||= y < -0.5 || b(12); input.down ||= y > 0.5 || b(13);
    input.light ||= b(2); input.heavy ||= b(3); input.kick ||= b(0); input.special ||= b(1) || b(5);
    return input;
  }
  function keys(map) { return Object.fromEntries(SW.KEYS.map((k) => [k, map[k].some((c) => pressed.has(c) || taps.has(c))])); }
  function inputs() {
    if (query.has("demo")) return cpus.map((c, i) => c(game, i));
    return ui.players === 2 ? [pad(keys(DUO[0]), 0), pad(keys(DUO[1]), 1)] : [pad(keys(SOLO), 0), cpus[1](game, 1)];
  }

  const restart = () => { game = SW.game = SW.create(order); };
  function enter() {
    if (ui.paused) { ui.paused = false; if (!ui.started) { ui.started = true; restart(); } } else if (game.phase === "over") SW.rematch(game);
    else ui.paused = true;
  }

  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (USED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    SW.audio.wake();
    if (e.code === "Enter" || e.code === "Escape" || e.code === "KeyP") return enter();
    if (e.code === "KeyM") return void SW.audio.toggle();
    if (e.code === "Digit1" || e.code === "Digit2") { const n = +e.code.slice(-1); if (n !== ui.players) { ui.players = n; restart(); } return; }
    if (e.code === "Tab") { order = [order[1], order[0]]; restart(); return; }
    pressed.add(e.code); taps.add(e.code);
  });
  addEventListener("keyup", (e) => pressed.delete(e.code));
  addEventListener("blur", () => { pressed.clear(); taps.clear(); if (ui.started && !query.has("demo") && game.phase !== "over") ui.paused = true; });
  addEventListener("pointerdown", () => SW.audio.wake());

  function fit() {
    const r = devicePixelRatio || 1, n = Math.max(1, Math.floor(Math.min((innerWidth * r) / SW.VIEW_W, (innerHeight * r) / SW.VIEW_H)));
    canvas.style.width = (SW.VIEW_W * n) / r + "px"; canvas.style.height = (SW.VIEW_H * n) / r + "px";
  }
  addEventListener("resize", fit); fit();

  let last = 0, owed = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    owed = Math.min(owed + (now - last) / (1000 / 60), 5); last = now;
    let steps = 0;
    while (owed >= 1) {
      owed -= 1; steps += 1; ui.tick += 1;
      if (ui.paused) continue;
      const events = SW.step(game, inputs());
      taps.clear(); // a tap shorter than a frame still counts once
      for (const e of events) if (e.type === "super") game.superTitle = e.title;
      SW.audio.handle(events);
      if (query.has("demo") && game.phase === "over" && game.phaseT > 200) SW.rematch(game);
    }
    if (steps) SW.draw(ctx, game, ui);
  }
  SW.game = game; SW.ui = ui;
  SW.load().then(() => { SW.ready = true; requestAnimationFrame((t) => { last = t; frame(t); }); }).catch((e) => { document.body.textContent = e.message + ". Run: node tools/bundle.js"; });
})();
