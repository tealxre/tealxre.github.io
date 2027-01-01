// node tools/playlist.mjs [--watch]  (Node 20+, ffprobe on PATH)
import {execFileSync} from "node:child_process";
import {existsSync, mkdirSync, readFileSync, readdirSync, statSync, watch, writeFileSync} from "node:fs";
import {join, extname} from "node:path";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const folder = join(root, "audio");
const output = join(root, "playlist.json");
const supported = new Set([".m4a", ".mp3", ".aac", ".flac", ".wav", ".ogg", ".opus", ".webm"]);
const cache = new Map();
const watching = process.argv.includes("--watch");
mkdirSync(folder, {recursive: true});

function inspect(file, path) {
  const raw = execFileSync("ffprobe", [
    "-v", "error", "-protocol_whitelist", "file", "-select_streams", "a:0",
    "-show_entries", "stream=channels,bit_rate,duration:format=duration,bit_rate:stream_tags:format_tags",
    "-of", "json", path
  ], {encoding: "utf8", timeout: 15000, windowsHide: true});
  const {format, streams} = JSON.parse(raw);
  const audio = streams[0];
  if (!audio) throw new Error("No audio stream");
  const tags = {};
  for (const source of [format.tags, audio.tags]) {
    for (const [key, value] of Object.entries(source || {})) {
      if (value.trim()) tags[key.toLowerCase()] = value.trim();
    }
  }
  const ext = extname(file);
  const date = (tags.date || tags.year || tags.originaldate || "").match(/^(\d{4})(?:[-/.]?(\d{2})(?:[-/.]?(\d{2}))?)?/);
  return {
    file,
    title: tags.title || file.slice(0, -ext.length).replaceAll("_", " "),
    artist: tags.artist || tags.album_artist || tags.albumartist || tags.author || "Unknown artist",
    date: date ? date.slice(1).filter(Boolean).join("-") : "",
    number: parseInt(tags.track || tags.tracknumber, 10) || 0,
    duration: Number(audio.duration) || Number(format.duration) || 0,
    kbps: Math.round((Number(audio.bit_rate) || Number(format.bit_rate) || 0) / 1000),
    channels: audio.channels || 0
  };
}

function build() {
  const tracks = [];
  const files = readdirSync(folder, {withFileTypes: true})
    .filter(entry => entry.isFile() && !entry.name.startsWith(".") && supported.has(extname(entry.name).toLowerCase()));
  const next = new Map();
  for (const {name} of files) {
    const path = join(folder, name);
    try {
      const {size, mtimeMs, ctimeMs} = statSync(path);
      const id = `${size}:${mtimeMs}:${ctimeMs}`;
      const old = cache.get(name);
      const track = old?.id === id ? old.track : inspect(name, path);
      next.set(name, {id, track});
      tracks.push(track);
    } catch (error) {
      if (error.code === "ENOENT" && error.syscall?.startsWith("spawn")) throw error;
      console.warn(`Skipping ${name}: ${error.message}`);
    }
  }
  cache.clear();
  for (const [name, data] of next) cache.set(name, data);
  tracks.sort((a,b) => b.date.localeCompare(a.date) || a.number - b.number ||
    a.file.localeCompare(b.file, "en", {numeric: true}));
  const contents = JSON.stringify(tracks, null, 2) + "\n";
  if (!existsSync(output) || readFileSync(output, "utf8") !== contents) {
    writeFileSync(output, contents);
    console.log(`playlist.json: ${tracks.length} tracks`);
  }
}

if (watching) {
  let timer;
  watch(folder, () => {
    clearTimeout(timer);
    timer = setTimeout(build, 450);
  });
  console.log("Watching audio/ ...");
}
build();
