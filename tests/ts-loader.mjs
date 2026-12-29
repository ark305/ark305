import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveTsFile(candidate) {
  for (const suffix of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const full = `${candidate}${suffix}`;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return pathToFileURL(full).href;
    }
  }
  return null;
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(repoRoot, "src", specifier.slice(2));
      const url = resolveTsFile(target);
      if (url) return { shortCircuit: true, url };
    }
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      if (context.parentURL?.startsWith("file://")) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const target = path.resolve(parentDir, specifier);
        const url = resolveTsFile(target);
        if (url) return { shortCircuit: true, url };
      }
    }
    return nextResolve(specifier, context);
  },
});
