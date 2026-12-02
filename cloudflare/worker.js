// Код Worker "ruma": главный адрес ведёт на /ruma-site/, остальное отдаётся как файлы сайта.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") return Response.redirect(new URL("/ruma-site/", url).toString(), 302);
    return env.ASSETS.fetch(request);
  },
};
