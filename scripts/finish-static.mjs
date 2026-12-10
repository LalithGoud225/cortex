// After `next build` in static mode: make the export GitHub Pages-ready.
import { existsSync, writeFileSync } from "node:fs";

if (!existsSync("out/index.html")) throw new Error("out/ is missing: run `npm run build:static`");
writeFileSync("out/.nojekyll", ""); // Pages' Jekyll would otherwise hide the _next/ folder
console.log("Static site ready in out/ (deploy with `npm run deploy:pages`).");
