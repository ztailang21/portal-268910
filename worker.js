const DOMAIN = "268910.xyz";
const STATIC_ORIGIN = "https://ztailang21.github.io/portal-268910";
const STATIC_CACHE = "no-cache, must-revalidate";

const staticTypes = new Map([
  ["/", "text/html"],
  ["/index.html", "text/html"],
  ["/styles.css", "text/css"],
  ["/app.js", "text/javascript"],
  ["/data/sites.json", "application/json"],
  ["/data/sites.js", "text/javascript"],
]);

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    if (url.hostname === `www.${DOMAIN}`) {
      return Response.redirect(`https://${DOMAIN}${url.pathname}${url.search}`, 301);
    }

    const health = url.pathname === "/api/health";
    const type = staticTypes.get(url.pathname);
    if (!health && !type) {
      return new Response(request.method === "HEAD" ? null : "Not found", {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (request.method !== "GET" && (health || request.method !== "HEAD")) {
      return new Response(request.method === "HEAD" ? null : "Method not allowed", {
        status: 405,
        headers: { Allow: health ? "GET" : "GET, HEAD", "Cache-Control": "no-store" },
      });
    }

    if (health) {
      return Response.json({ ok: true, service: "portal-268910", domain: DOMAIN, now: Date.now() }, {
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    const origin = (env.STATIC_ORIGIN || STATIC_ORIGIN).replace(/\/+$/, "");
    const headers = { "Cache-Control": STATIC_CACHE };
    try {
      const upstream = await fetch(`${origin}${url.pathname}${url.search}`, {
        method: request.method,
        cf: { cacheTtlByStatus: { "200-299": 0, "400-599": 0 } },
      });
      if (upstream.ok) {
        headers["Content-Type"] = `${type}; charset=utf-8`;
      } else if (upstream.headers.has("Content-Type")) {
        headers["Content-Type"] = upstream.headers.get("Content-Type");
      }
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch {
      return new Response(request.method === "HEAD" ? null : "Upstream unavailable", {
        status: 502,
        headers,
      });
    }
  },
};
