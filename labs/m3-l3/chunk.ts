// See what fixed-size chunking does to a document.
// Usage: npx tsx chunk.ts <file> <words per chunk> <overlap words>
// (A knowledge base counts tokens, not words. Words keep the demo simple.)
import { readFileSync } from "node:fs";

const [file, size = "40", overlap = "10"] = process.argv.slice(2);
const words = readFileSync(file, "utf8").split(/\s+/).filter(Boolean);
const step = Number(size) - Number(overlap);

for (let start = 0, n = 1; start < words.length; start += step, n++) {
  const chunk = words.slice(start, start + Number(size)).join(" ");
  console.log(`--- chunk ${n} (${chunk.split(" ").length} words)\n${chunk}\n`);
  if (start + Number(size) >= words.length) break;
}
