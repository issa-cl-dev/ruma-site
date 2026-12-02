// Собирает dist/ruma-site: только то, что нужно посетителям (без тестов, brand/ и служебных файлов).
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const out = path.join(root, "dist", "ruma-site");
fs.rmSync(path.join(root, "dist"), { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of ["index.html", "menu.html", "rolls.html", "manifest.webmanifest", "css", "fonts", "img", "js"]) {
  fs.cpSync(path.join(root, name), path.join(out, name), {
    recursive: true,
    filter: (src) => !path.basename(src).startsWith("."),
  });
}
console.log("Сайт собран в dist/ruma-site");
