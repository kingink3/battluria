import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, normalizePath } from "vite";
import { contentAsset, loadDeck } from "./scripts/content.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const virtualId = "virtual:battluria-content";
const resolvedId = "\0" + virtualId;

function battluriaContent(includeDrafts) {
  return {
    name: "battluria-content",
    resolveId(id) {
      if (id === virtualId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return;

      const cards = Object.values(loadDeck(includeDrafts)).flat();
      const imports = [];
      const records = cards.map(card => {
        const field = card.mechanic === "wc" ? "image" : "illustration";
        if (!card[field]) return JSON.stringify(card);

        const binding = "image" + imports.length;
        imports.push("import " + binding + " from " + JSON.stringify("/content/" + contentAsset(card[field]) + "?url") + ";");
        return "{..." + JSON.stringify(card) + ", " + field + ": " + binding + "}";
      });

      return [
        ...imports,
        "export const cards = [" + records.join(",") + "];",
        "export const includesDrafts = " + includeDrafts + ";",
      ].join("\n");
    },
    handleHotUpdate({ file, server }) {
      if (!file.startsWith(normalizePath(resolve(root, "content")) + "/") || !file.endsWith(".json")) return;
      const module = server.moduleGraph.getModuleById(resolvedId);
      if (module) server.moduleGraph.invalidateModule(module);
      server.ws.send({ type: "full-reload" });
      return [];
    },
  };
}

export default defineConfig(() => {
  const includeDrafts = process.env.BATTLURIA_INCLUDE_DRAFTS === "1";
  return {
    base: "./",
    plugins: [battluriaContent(includeDrafts)],
    build: {
      outDir: includeDrafts ? "dist-preview" : "dist",
      assetsInlineLimit: 0,
    },
  };
});
