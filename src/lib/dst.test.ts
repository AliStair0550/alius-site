import { test } from "node:test";
import assert from "node:assert/strict";
import { dstFetch } from "./dst";

const ingenPause = async () => {};

function medFetch(svar: (() => Response | never)[], fn: () => Promise<void>) {
  const original = globalThis.fetch;
  let i = 0;
  globalThis.fetch = (async () => svar[i++]()) as typeof fetch;
  return fn().finally(() => {
    globalThis.fetch = original;
  }).then(() => i);
}

const netfejl = () => {
  throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
};

test("dstFetch: en nulstillet forbindelse prøves igen og lykkes", async () => {
  const kald = await medFetch([netfejl, () => new Response("ok")], async () => {
    const res = await dstFetch("u", {}, "test", ingenPause);
    assert.equal(await res.text(), "ok");
  });
  assert.equal(kald, 2);
});

test("dstFetch: efter sidste forsøg kastes den oprindelige fejl, ikke et tomt svar", async () => {
  const kald = await medFetch([netfejl, netfejl, netfejl, netfejl], async () => {
    await assert.rejects(dstFetch("u", {}, "test", ingenPause), /fetch failed/);
  });
  assert.equal(kald, 4);
});

test("dstFetch: et afslag (429, 403) prøves ikke igen", async () => {
  for (const status of [429, 403, 400]) {
    const kald = await medFetch([() => new Response("nej", { status })], async () => {
      const res = await dstFetch("u", {}, "test", ingenPause);
      assert.equal(res.status, status);
    });
    assert.equal(kald, 1, `status ${status}`);
  }
});

test("dstFetch: 503 prøves igen; holder den ved, returneres 503 så kalderen fejler", async () => {
  const kald = await medFetch(Array(4).fill(() => new Response("", { status: 503 })), async () => {
    const res = await dstFetch("u", {}, "test", ingenPause);
    assert.equal(res.status, 503);
  });
  assert.equal(kald, 4);
});
