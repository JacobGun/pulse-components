import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const sourcePackage = "@material-symbols/svg-400";
const iconNames = ["home", "fact_check", "palette"];
const outputDir = new URL("./dist/icon/material/", import.meta.url);
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const sourceManifest = createRequire(import.meta.url).resolve(`${sourcePackage}/package.json`);
const outlinedDir = new URL("./outlined/", pathToFileURL(sourceManifest));
const expectedVersion = readJson(new URL("./package.json", import.meta.url)).devDependencies[sourcePackage];
const installedVersion = readJson(sourceManifest).version;

if (installedVersion !== expectedVersion) {
  throw new Error(`Expected ${sourcePackage}@${expectedVersion}, found ${installedVersion} at ${sourceManifest}.`);
}

function readArtwork(fileName) {
  const file = new URL(fileName, outlinedDir);
  const source = readFileSync(file, "utf8");
  const match = /^\s*<svg\b([^<>]*)>\s*<path\s+d="([^"]+)"\s*\/>\s*<\/svg>\s*$/.exec(source);
  if (!match) {
    throw new Error(`Invalid SVG in ${fileName}: expected an svg element with exactly one path.`);
  }

  const [, attributes, path] = match;
  const viewBox = /\sviewBox="([^"]+)"/.exec(attributes)?.[1];
  if (!viewBox || !/^-?\d+(\.\d+)?\s+-?\d+(\.\d+)?\s+-?\d+(\.\d+)?\s+-?\d+(\.\d+)?$/.test(viewBox)) {
    throw new Error(`Invalid viewBox in ${fileName}.`);
  }
  if (!/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(path)) {
    throw new Error(`Invalid path data in ${fileName}.`);
  }
  return { viewBox, path };
}

const icons = iconNames.map((name) => ({
  name,
  artwork: { outlined: readArtwork(`${name}.svg`), filled: readArtwork(`${name}-fill.svg`) },
}));

mkdirSync(outputDir, { recursive: true });
for (const { name, artwork } of icons) {
  writeFileSync(
    new URL(`${name}.js`, outputDir),
    `import { registerIcon } from "@pulse/web/icon";\n\nregisterIcon(${JSON.stringify(name)}, "outlined", ${JSON.stringify(artwork, null, 2)});\n`,
  );
  writeFileSync(new URL(`${name}.d.ts`, outputDir), "export {};\n");
}

for (const file of ["LICENSE-APACHE", "NOTICE"]) {
  copyFileSync(new URL(`../icons/${file}`, import.meta.url), new URL(file, outputDir));
}
