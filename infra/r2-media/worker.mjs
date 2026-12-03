// Public, read-only PILOT: only the ten previously byte-verified music assets.
export const ALLOWED = Object.freeze({
  "media/v1/a06a49e0fc319ad22114dade8e26564eb1dd9ea1bd973e4b63950353b06fa17d/musikk-brodert-v1.webp": 306562,
  "media/v1/7a3faf7717bdb9bbc90706e36cc7d04f0473c2b70d6e045a264aaddf2c860b04/elektronisk-brodert-v2.webp": 548326,
  "media/v1/795edc0a91a365ab673e5aa1fc09ce51a17abc348b786fbd056b3cb433adf773/hiphop-brodert-v2.webp": 550142,
  "media/v1/f68a5f09fefe090766d3691fba4d27472e2f37154a533b2894731166f1e74a6d/jazz-brodert-v2.webp": 357444,
  "media/v1/8e82554b13a4cec81a7cd346fb50d481a065b9431bf9abebbcb36fd9fad827c7/klassisk-brodert-v2.webp": 444306,
  "media/v1/19e09ed1677ea6aa92b95671f2db23121d1e9fdbd148864d986f43a5720f2cbc/konsertsteder-brodert-v2.webp": 530044,
  "media/v1/b44e0905723ba913b76e21c571b02c77db38927829011ad49b5021011bcffa35/lyd_og_produksjon-brodert-v2.webp": 517234,
  "media/v1/ab302c1bf1d0af9a94264a5ad6b83e48b0fa4067fa97ee72016ddb241fe48d93/pop-brodert-v2.webp": 385398,
  "media/v1/29fdd19b0af0495d00db2c2e8939b930a4408b05340964fa1dc7c61270108a6e/rock-brodert-v2.webp": 478234,
  "media/v1/25d0826eb78e1e6ecc9d183149e802084f114e8f512e025965923fe1f4664450/samtidsmusikk-brodert-v2.webp": 547588
});
function failure(status, message, extra = {}) {
  return new Response(message, {status, headers: {"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff", ...extra}});
}
// The production instance still uses only the ten approved music keys.
// Explicit injected allowlists are used by tests; requests cannot change the list.
export function createWorker(allowed = ALLOWED) {
  const entries = Object.freeze({...allowed});
  return {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return failure(405, "Method not allowed", {Allow:"GET, HEAD"});
    }
    const url = new URL(request.url);
    const key = url.pathname.slice(1);
    if (url.search || !Object.hasOwn(entries,key)) return failure(404, "Not found");
    const contentType = key.endsWith(".webp") ? "image/webp" : /\.png$/i.test(key) ? "image/png" : null;
    if (!contentType) return failure(404, "Not found");
    try {
      const object = request.method === "HEAD" ? await env.MEDIA.head(key) : await env.MEDIA.get(key);
      if (!object) return failure(404, "Not found");
      if (object.size !== entries[key] || object.httpMetadata?.contentType !== contentType ||
          (request.method === "GET" && !object.body)) {
        return failure(502, "Media verification mismatch");
      }
      const headers = new Headers({
        "Content-Type":contentType,
        "Content-Length":String(object.size),
        "Cache-Control":"public, max-age=86400",
        "X-Content-Type-Options":"nosniff",
        "Access-Control-Allow-Origin":"*"
      });
      if (object.httpEtag) headers.set("ETag", object.httpEtag);
      return new Response(request.method === "HEAD" ? null : object.body, {headers});
    } catch {
      return failure(503, "Media unavailable");
    }
  }
  };
}
export default createWorker();
