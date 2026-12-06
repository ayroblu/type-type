import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [precache()],
});

function precache() {
  let outDir;
  return {
    name: "precache",
    apply: "build",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const workerPath = join(outDir, "sw.js");
      const files = readdirSync(outDir, { recursive: true })
        .filter((file) => file !== "sw.js" && statSync(join(outDir, file)).isFile())
        .sort();
      const hash = createHash("sha256");
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const urls = files.map((file) => (file === "index.html" ? "./" : file));
      const worker = readFileSync(workerPath, "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace('"__FILES__"', JSON.stringify(urls));
      writeFileSync(workerPath, worker);
    },
  };
}
