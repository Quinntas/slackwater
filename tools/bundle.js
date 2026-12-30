// Collects what Spritely exported into one script, so that index.html also runs by double click.  node tools/bundle.js
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), dir = path.join(root, "assets");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const sheets = {}, fonts = {}, fighters = {};
for (const file of walk(dir).sort()) {
  const rel = path.relative(root, file).split(path.sep).join("/"), name = path.basename(file).replace(/\.\w+$/, "");
  if (file.endsWith(".fnt")) {
    const text = fs.readFileSync(file, "utf8"), glyphs = {};
    for (const m of text.matchAll(/^char id=(\d+) x=(-?\d+) y=(-?\d+) width=(\d+) height=(\d+) xoffset=(-?\d+) yoffset=(-?\d+) xadvance=(-?\d+)/gm)) glyphs[String.fromCodePoint(+m[1])] = m.slice(2, 9).map(Number);
    fonts[name] = { image: rel.replace(/\.fnt$/, ".png"), line: +text.match(/lineHeight=(\d+)/)[1], glyphs };
  } else if (file.endsWith(".json") && !fs.existsSync(file.replace(/\.json$/, ".fnt"))) {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const list = Array.isArray(data.frames) ? data.frames : Object.values(data.frames);
    const frames = list.map((f) => [f.frame.x, f.frame.y, f.frame.w, f.frame.h, f.spriteSourceSize.x, f.spriteSourceSize.y]);
    sheets[name] = { image: rel.replace(/\.json$/, ".png"), w: list[0].sourceSize.w, h: list[0].sourceSize.h, frames };
    const layers = data.meta && data.meta.layers;
    if (layers && layers.length > 1) sheets[name].layers = layers.map((l) => l.name);
    // the clips of a fighter are spread over several sheets
    const m = name.match(/^(bruna|teo)-/);
    if (m && rel.includes("/fighters/")) for (const t of (data.meta && data.meta.frameTags) || []) {
      (fighters[m[1]] ||= {})[t.name.replace(/[ -]/g, "_")] = { sheet: name, from: t.from, count: t.to - t.from + 1 };
    }
  } else if (file.endsWith(".png") && !fs.existsSync(file.replace(/\.png$/, ".json"))) {
    const b = fs.readFileSync(file), w = b.readUInt32BE(16), h = b.readUInt32BE(20);
    sheets[name] = { image: rel, w, h, frames: [[0, 0, w, h, 0, 0]] };
  }
}
fs.writeFileSync(path.join(dir, "bundle.js"), "window.SW = window.SW || {};\nSW.ASSETS = " + JSON.stringify({ sheets, fonts, fighters }) + ";\n");
console.log(Object.keys(sheets).length, "sheets;", Object.entries(fighters).map(([k, v]) => k + ": " + Object.entries(v).map(([c, x]) => c + "(" + x.count + ")").join(" ")).join("\n"));
