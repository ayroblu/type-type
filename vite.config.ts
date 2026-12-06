import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin, type Rolldown } from "vite";

const root = import.meta.dirname;
const publicDir = resolve(root, "public");

export default defineConfig({
  base: "./",
  build: {
    rolldownOptions: {
      input: {
        index: resolve(root, "index.html"),
        sw: resolve(root, "src", "sw.ts"),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js"),
      },
    },
  },
  plugins: [serviceWorker()],
});

function serviceWorker(): Plugin {
  return {
    name: "service-worker",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const sw = bundle["sw.js"] as Rolldown.OutputChunk;
      const bundled = Object.values(bundle)
        .filter((file) => file !== sw)
        .map((file) => ({ url: file.fileName, revision: hash(file.type === "chunk" ? file.code : file.source) }));
      const copied = readdirSync(publicDir).map((name) => ({
        url: name,
        revision: hash(readFileSync(resolve(publicDir, name))),
      }));
      sw.code = sw.code.replace("self.__PRECACHE_MANIFEST", JSON.stringify([...bundled, ...copied]));
    },
  };
}

function hash(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}
