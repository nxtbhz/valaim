const { createHash } = require("node:crypto");
const { createReadStream, promises: fs } = require("node:fs");
const { pipeline } = require("node:stream/promises");

const MAX_ASSET_BYTES = 4 * 1024 * 1024;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;

function matchesETag(value, etag) {
  const weak = (tag) => tag.replace(/^W\//, "");
  return String(value || "").split(",").some((part) => {
    const tag = part.trim();
    return tag === "*" || weak(tag) === weak(etag);
  });
}

function createStaticAssetServer() {
  const cache = new Map();
  const pending = new Map();
  let bytes = 0;

  async function load(file, version, transform, variant) {
    const key = file + "\0" + variant;
    const stored = cache.get(key);
    if (stored?.version === version) {
      cache.delete(key);
      cache.set(key, stored);
      return stored;
    }
    const request = key + "\0" + version;
    if (pending.has(request)) return pending.get(request);
    const read = fs.readFile(file).then((raw) => {
      const body = transform ? transform(raw) : raw;
      const etag = '"' + createHash("sha256").update(body).digest("base64url") + '"';
      const entry = { body, etag, version };
      if (body.length <= MAX_ASSET_BYTES) {
        bytes -= cache.get(key)?.body.length ?? 0;
        cache.delete(key);
        cache.set(key, entry);
        bytes += body.length;
        while (bytes > MAX_CACHE_BYTES) {
          const oldest = cache.keys().next().value;
          bytes -= cache.get(oldest).body.length;
          cache.delete(oldest);
        }
      }
      return entry;
    }).finally(() => pending.delete(request));
    pending.set(request, read);
    return read;
  }

  return async function serve(req, res, { file, stat }, headers, transform, variant = "") {
    const version = [stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join("-");
    const stream = !transform && stat.size > MAX_ASSET_BYTES;
    const asset = stream ? null : await load(file, version, transform, variant);
    const etag = asset?.etag ?? `W/"${version}"`;
    // Updates replace assets in place, including bundles under versioned paths.
    const response = { ...headers, "Cache-Control": "no-cache", ETag: etag };
    if (matchesETag(req.headers["if-none-match"], etag)) {
      res.writeHead(304, response).end();
      return;
    }
    response["Content-Length"] = asset?.body.length ?? stat.size;
    res.writeHead(200, response);
    if (req.method === "HEAD") res.end();
    else if (stream) await pipeline(createReadStream(file), res);
    else res.end(asset.body);
  };
}

module.exports = { createStaticAssetServer };
