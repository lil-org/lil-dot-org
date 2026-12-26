export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const lastSegment = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
    if (lastSegment && !lastSegment.includes(".")) {
      url.pathname += "/";
      return Response.redirect(url.href, 301);
    }

    try {
      const method = request.method === "HEAD" ? "HEAD" : "GET";
      const home = await env.ASSETS.fetch(new URL("/index.html", url), { method });
      if (home.status !== 200) throw new Error(`/index.html returned ${home.status}`);
      return new Response(home.body, {
        status: 404,
        statusText: "Not Found",
        headers: home.headers,
      });
    } catch (error) {
      console.error({ message: "Failed to serve 404 page", path: url.pathname, error: String(error) });
      return new Response("Internal Server Error", { status: 500 });
    }
  },
};
