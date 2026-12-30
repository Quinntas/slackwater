// Fighter data. Boxes are measured from the point between the feet, looking right:
// x forward, y up from the ground, both in pixels. `ticks` is how long each drawn frame lasts (60 per second).
(function (root) {
  const COMMON = {
    clips: {
      idle: { ticks: 8, loop: true },
      walk: { ticks: 6, loop: true },
      crouch: { ticks: 4 },
      jump: { ticks: 0 },
      guard: { ticks: 4 },
      crouch_guard: { ticks: 4 },
      hurt: { ticks: 0 },
      knockdown: { ticks: 0 },
      getup: { ticks: 6 },
      win: { ticks: 9 },
    },
  };

  const FIGHTERS = {
    bruna: {
      name: "BRUNA FERRO", short: "BRUNA", clips: COMMON.clips, health: 1100,
      walk: 1.35, back: 1.05, jumpV: 7.4, jumpX: 2.0, width: 32, height: 88, crouchHeight: 62,
      moves: {
        jab: { clip: "jab", ticks: [3, 4, 6], active: [1], box: [14, 58, 56, 20], dmg: 45, stun: 18, guardStun: 10, push: 2.6, cancel: true, sound: "light" },
        heavy: { clip: "heavy", ticks: [5, 5, 3, 6, 9], active: [2, 3], box: [14, 34, 64, 44], dmg: 115, stun: 22, guardStun: 15, push: 4.6, cancel: true, step: [0, 1.2, 2.4, 0, 0], sound: "heavy" },
        kick: { clip: "kick", ticks: [4, 4, 5, 5, 6], active: [2], box: [12, 34, 50, 32], dmg: 80, stun: 18, guardStun: 13, push: 3.8, cancel: true, sound: "heavy" },
        sweep: { clip: "sweep", ticks: [5, 5, 6, 8], active: [2], box: [10, 0, 66, 20], dmg: 75, stun: 20, guardStun: 13, push: 3, low: true, down: true, crouch: true, sound: "heavy" },
        airkick: { clip: "airkick", ticks: [5, 14, 30], active: [1], box: [4, 8, 60, 44], dmg: 85, stun: 20, guardStun: 13, push: 3, air: true, overhead: true, sound: "heavy" },
        throw: { clip: "throw", ticks: [5, 10, 7, 14], grab: 1, release: 2, range: 54, dmg: 140, sound: "light" },
        special1: { clip: "special1", ticks: [6, 7, 4, 10, 8], spawn: { frame: 2, kind: "rivet", x: 64, y: 60 }, gain: 5, sound: "fire", title: "HOT RIVET" },
        special2: { clip: "special2", ticks: [8, 5, 5, 6, 8, 10], active: [2, 3], box: [2, 40, 44, 84], dmg: 150, stun: 24, guardStun: 18, push: 5, down: true, launch: 5.5, step: [0, 5.4, 5.4, 2, 0, 0], gain: 6, sound: "fire", title: "HULL BREAKER" },
        super: { clip: "super", ticks: [10, 8, 6, 26, 10, 10], spawn: { frame: 2, kind: "furnace", x: 66, y: 0 }, cost: 100, armor: true, sound: "super", title: "BLAST FURNACE" },
      },
    },
    teo: {
      name: "TÉO MARÉ", short: "TÉO", clips: COMMON.clips, health: 1000,
      walk: 1.9, back: 1.6, jumpV: 8.1, jumpX: 2.7, width: 26, height: 90, crouchHeight: 58,
      moves: {
        jab: { clip: "jab", ticks: [2, 4, 5], active: [1], box: [12, 58, 48, 26], dmg: 38, stun: 17, guardStun: 9, push: 2.4, cancel: true, sound: "light" },
        heavy: { clip: "heavy", ticks: [4, 4, 4, 5, 7], active: [2, 3], box: [12, 52, 56, 38], dmg: 95, stun: 20, guardStun: 14, push: 4.2, cancel: true, step: [0, 1, 1.8, 0, 0], sound: "heavy" },
        kick: { clip: "kick", ticks: [3, 4, 5, 4, 6], active: [2], box: [12, 46, 64, 36], dmg: 78, stun: 18, guardStun: 13, push: 4, cancel: true, sound: "heavy" },
        sweep: { clip: "sweep", ticks: [4, 4, 6, 7], active: [2], box: [10, 0, 64, 18], dmg: 65, stun: 20, guardStun: 12, push: 3, low: true, down: true, crouch: true, sound: "heavy" },
        airkick: { clip: "airkick", ticks: [4, 16, 30], active: [1], box: [6, 16, 64, 42], dmg: 75, stun: 20, guardStun: 12, push: 3, air: true, overhead: true, sound: "heavy" },
        throw: { clip: "throw", ticks: [5, 9, 6, 14], grab: 1, release: 2, range: 50, dmg: 120, sound: "light" },
        special1: { clip: "special1", ticks: [5, 6, 4, 9, 7], spawn: { frame: 2, kind: "riptide", x: 60, y: 56 }, gain: 5, sound: "water", title: "RIPTIDE" },
        special2: { clip: "special2", ticks: [5, 5, 6, 6, 7, 12], active: [1, 2, 3], box: [-24, 40, 82, 64], dmg: 124, stun: 24, guardStun: 16, push: 3.6, down: true, launch: 6, rise: { frame: 1, v: 6.4 }, step: [0, 2, 2, 1.4, 1, 0], invuln: [0, 1], gain: 6, sound: "water", title: "WATERSPOUT" },
        super: { clip: "super", ticks: [9, 8, 6, 26, 10, 8], spawn: { frame: 2, kind: "tide", x: 50, y: 0 }, cost: 100, armor: true, sound: "super", title: "SPRING TIDE" },
      },
    },
  };

  // Things that fly or burn on their own. `hits` with `every` is for several hits in a row.
  const SHOTS = {
    rivet: { sheet: "hot-rivet", loop: 4, vx: 4.2, box: [-14, -10, 34, 20], dmg: 80, stun: 18, guardStun: 13, push: 3.4, hits: 1, life: 150, sound: "heavy" },
    riptide: { sheet: "riptide", loop: 4, vx: 3.6, box: [-10, -16, 24, 34], dmg: 65, stun: 18, guardStun: 13, push: 3.4, hits: 1, life: 170, sound: "water" },
    furnace: { sheet: "furnace-burst", ticks: [4, 5, 9, 9, 7, 7], active: [1, 2, 3], ground: true, vx: 0, box: [-40, 0, 80, 132], dmg: 95, stun: 26, guardStun: 18, push: 1, hits: 4, every: 6, down: true, launch: 6.5, sound: "fire" },
    tide: { sheet: "spring-tide", ticks: [5, 6, 14, 14, 7, 7], active: [1, 2, 3], ground: true, vx: 3.4, box: [-44, 0, 92, 104], dmg: 88, stun: 26, guardStun: 18, push: 3.6, hits: 4, every: 8, down: true, launch: 6, sound: "water" },
  };

  root.SW = Object.assign(root.SW || {}, { FIGHTERS, SHOTS });
})(typeof window === "undefined" ? globalThis : window);
