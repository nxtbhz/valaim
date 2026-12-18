const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { createStaticAssetServer } = require("../app/static-assets.cjs");

async function fixture(t) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "open-aim-http-"));
  t.after(() => fs.promises.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "asset");
  const serve = createStaticAssetServer();
  let transforms = 0;
  const server = http.createServer(async (req, res) => {
    try {
      const stat = await fs.promises.stat(file);
      const variant = req.headers["x-test-variant"];
      const transform = variant ? (body) => {
        transforms++;
        return Buffer.from(variant + ":" + body.toString());
      } : null;
      await serve(req, res, { file, stat }, { "Content-Type": "application/octet-stream" }, transform, variant);
    } catch (error) {
      res.destroy(error);
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { file, url: `http://127.0.0.1:${server.address().port}/asset`, transforms: () => transforms };
}

test("reuses a patched bundle, validates the final bytes and refreshes after a disk edit", async (t) => {
  const asset = await fixture(t);
  await fs.promises.writeFile(asset.file, "const value = 1;");
  const headers = { "x-test-variant": "worker" };
  const [first, concurrent] = await Promise.all([
    fetch(asset.url, { headers }),
    fetch(asset.url, { headers }),
  ]);
  assert.equal(await first.text(), "worker:const value = 1;");
  assert.equal(await concurrent.text(), "worker:const value = 1;");
  assert.equal(asset.transforms(), 1);

  const etag = first.headers.get("etag");
  assert.ok(etag);
  assert.equal(first.headers.get("cache-control"), "no-cache");
  const validated = await fetch(asset.url, { headers: { ...headers, "if-none-match": `"other", W/${etag}` } });
  assert.equal(validated.status, 304);
  assert.equal(await validated.text(), "");
  assert.equal(asset.transforms(), 1);

  const other = await fetch(asset.url, { headers: { "x-test-variant": "browser", "if-none-match": etag } });
  assert.equal(await other.text(), "browser:const value = 1;");
  assert.notEqual(other.headers.get("etag"), etag);

  await fs.promises.writeFile(asset.file, "const value = 22;");
  const updated = await fetch(asset.url, { headers: { ...headers, "if-none-match": etag } });
  assert.equal(updated.status, 200);
  assert.notEqual(updated.headers.get("etag"), etag);
  assert.equal(await updated.text(), "worker:const value = 22;");
});

test("serves large assets with the same validator for HEAD and streamed GET", async (t) => {
  const asset = await fixture(t);
  const bytes = Buffer.alloc(5 * 1024 * 1024, 0x61);
  await fs.promises.writeFile(asset.file, bytes);
  const head = await fetch(asset.url, { method: "HEAD" });
  const etag = head.headers.get("etag");
  assert.ok(etag);
  assert.equal(head.headers.get("content-length"), String(bytes.length));
  assert.equal(await head.text(), "");

  const streamed = await fetch(asset.url);
  assert.equal(streamed.headers.get("etag"), etag);
  assert.deepEqual(Buffer.from(await streamed.arrayBuffer()), bytes);
  const validated = await fetch(asset.url, { headers: { "if-none-match": etag } });
  assert.equal(validated.status, 304);
  assert.equal(await validated.text(), "");
});

test("Studio invalidates cached drills and recording at the IPC write paths", async (t) => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "open-aim-studio-"));
  t.after(() => fs.promises.rm(dir, { recursive: true, force: true }));
  const source = fs.readFileSync(path.join(__dirname, "../app/studio-store.js"), "utf-8");
  let scans = 0, reads = 0;
  const fakeFs = {
    ...fs,
    readdirSync(...args) { scans++; return fs.readdirSync(...args); },
    readFileSync(...args) { reads++; return fs.readFileSync(...args); },
  };
  const studioModule = { exports: {} };
  new Function("require", "module", source)((name) => {
    if (name === "electron") return { app: { getPath: () => dir } };
    if (name === "fs") return fakeFs;
    return require(name);
  }, studioModule);
  const studio = studioModule.exports, handlers = new Map();
  studio.register({ handle: (route, fn) => handlers.set(route, fn) });
  const ipc = (key, data) => handlers.get("aim:studio:" + key)(null, data);
  const doc = () => ({ schemaVersion: 2, meta: { name: "Practice" }, rules: { studioRecord: true } });

  assert.deepEqual(studio.all(), []);
  assert.deepEqual(studio.all(), []);
  assert.equal(scans, 1);

  const { code } = ipc("save", { drill: { name: "Practice" }, doc: doc() });
  assert.equal(studio.all()[0].item.name, "Practice");
  assert.equal(studio.all()[0].item.shareCode, code);
  assert.equal(scans, 2);
  studio.rename(code, "New name");
  assert.equal(studio.all()[0].item.name, "New name");
  ipc("remove", code);
  assert.deepEqual(studio.all(), []);

  const initialReads = reads;
  assert.equal(studio.recording(), null);
  assert.equal(studio.recording(), null);
  assert.equal(reads, initialReads + 1);
  ipc("record", { doc: doc() });
  assert.equal(studio.recording().item.name, "Practice");
  ipc("clearRecording");
  assert.equal(studio.recording(), null);
  assert.equal(reads, initialReads + 1);
});
