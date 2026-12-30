// Plays many matches computer against computer and checks that nothing breaks.  node test/sim.js [matches] [seed]
require("../src/moves.js"); require("../src/logic.js");
const SW = globalThis.SW, N = +process.argv[2] || 60;
let seed = +process.argv[3] || 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const wins = {}, used = {}, results = {}; let rounds = 0, secs = 0;
for (let m = 0; m < N; m++) {
  const g = SW.create(m % 2 ? ["bruna", "teo"] : ["teo", "bruna"]), cpu = [SW.makeCpu(0.6, rnd), SW.makeCpu(0.6, rnd)];
  let n = 0; const stuck = [0, 0], last = ["", ""];
  while (g.phase !== "over") {
    const ev = SW.step(g, [cpu[0](g, 0), cpu[1](g, 1)]);
    for (const e of ev) if (e.type === "ko") { results[e.result] = (results[e.result] || 0) + 1; rounds++; }
    g.fighters.forEach((f, i) => {
      if (![f.x, f.y, f.vx, f.vy, f.health, f.meter].every(Number.isFinite)) throw Error("bad number " + JSON.stringify(f));
      if (f.x < 0 || f.x > SW.STAGE_W || f.y < -200 || f.y > 0) throw Error("out of the stage " + f.x + "," + f.y);
      if (f.moveName) (used[f.id] ||= {})[f.moveName] = (used[f.id][f.moveName] || 0) + (f.t === 1 ? 1 : 0);
      const key = f.state + f.moveName; stuck[i] = key === last[i] ? stuck[i] + 1 : 0; last[i] = key;
      if (stuck[i] > 700 && !["idle", "win", "lying"].includes(f.state)) throw Error("stuck in " + key + " phase " + g.phase);
    });
    if (++n > 60 * 60 * 12) throw Error("match never ends, phase " + g.phase);
  }
  secs += n / 60; const w = g.fighters.find((f) => f.wins >= 2); wins[w.id] = (wins[w.id] || 0) + 1;
}
console.log({ matches: N, wins, rounds, results, secondsPerMatch: Math.round(secs / N), used });
