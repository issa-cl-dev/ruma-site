// Переадресация со старого адреса ruma.geraevinc.workers.dev на новый сайт https://ruma-site.ru.
// Ответ — короткий 301 без тела, поэтому проходит через ограничение Cloudflare в России (~16 КБ).
const NEW_SITE = "https://ruma-site.ru/";

// Старые «чистые» адреса без .html → страницы нового сайта.
const PAGES = { "": "", "index": "", "index.html": "", "menu": "menu.html", "rolls": "menu.html#rolls" };

export function target(url) {
  const u = new URL(url);
  let path = u.pathname.replace(/^\/+/, "");
  if (path === "ruma-site" || path.startsWith("ruma-site/")) path = path.slice("ruma-site".length).replace(/^\/+/, "");
  path = path.replace(/\/+$/, "");
  const mapped = Object.prototype.hasOwnProperty.call(PAGES, path) ? PAGES[path] : path;
  const [page, hash] = mapped.split("#");
  return NEW_SITE + page + u.search + (hash ? "#" + hash : "");
}

export default {
  fetch(request) {
    return new Response(null, {
      status: 301,
      headers: { Location: target(request.url), "Cache-Control": "public, max-age=86400" },
    });
  },
};
