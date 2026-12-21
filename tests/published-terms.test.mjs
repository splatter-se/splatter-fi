import assert from "node:assert/strict";
import test from "node:test";
import { loadPublishedTerms } from "../src/scripts/published-terms.ts";

const site = "https://splatter.fi/ehdot";
const current = { id: "fi-test-version", market: "FI", version: "2026-12-21", markdown: "# Käyttöehdot\n\nEhdot." };

test("reads only the requested Finnish production version without forwarding credentials", async () => {
  const result = await loadPublishedTerms(new URL(site + "?version=fi-test-version"), async (url, init) => {
    assert.equal(url, "https://api.splatter.se/v1/terms/FI/fi-test-version");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    return Response.json(current);
  });
  assert.equal(result.id, current.id);
  assert.equal(result.markdown, current.markdown);
});

test("rejects malformed or repeated version IDs without fetching", async () => {
  for (const search of ["?version=one&version=two", "?version=%2FNO", "?version="]) {
    const result = await loadPublishedTerms(new URL(site + search), async () => assert.fail("unexpected fetch"));
    assert.equal(result, null);
  }
});

test("does not substitute draft text, a different version or another market", async () => {
  const url = new URL(site + "?version=fi-test-version");
  assert.equal(await loadPublishedTerms(url, async () => new Response(null, { status: 404 })), null);
  for (const update of [{ market: "DK" }, { id: "wrong-version" }, { markdown: "" }]) {
    await assert.rejects(loadPublishedTerms(url, async () => Response.json({ ...current, ...update })));
  }
  await assert.rejects(loadPublishedTerms(new URL(site), async () => new Response("<html>error</html>")));
});
