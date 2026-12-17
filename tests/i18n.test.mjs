import test from "node:test";
import assert from "node:assert/strict";
import { SQ, translateAuthError } from "../app/js/i18n-sq.js";

test("translateAuthError converts English Supabase errors to Albanian", () => {
  const samples = [
    "Invalid login credentials",
    "Email not confirmed",
    "User already registered",
    "Password should be at least 6 characters",
    "For security purposes, you can only request this after rate limit",
    "Failed to fetch",
    "Something totally unexpected",
  ];

  for (const msg of samples) {
    const out = translateAuthError(new Error(msg));
    assert.ok(out.length > 0);
    assert.ok(!/invalid|password|email not confirmed|already registered|failed to fetch|unexpected/i.test(out), `Untranslated English leaked: ${out}`);
  }
});

test("translateAuthError preserves Albanian class code error from Postgres hook", () => {
  const hookErr = "Kodi i klasës nuk është i saktë.";
  assert.equal(translateAuthError({ message: hookErr }), hookErr);
});

test("UI dictionary contains no common English UI labels", () => {
  const forbidden = /\b(login|sign up|logout|password|forgot|shuffle|settings|cards due|streak|repeat|know|submit|cancel|delete|loading)\b/i;
  for (const [key, value] of Object.entries(SQ)) {
    if (typeof value === "string") {
      assert.ok(!forbidden.test(value), `Possible English word in SQ.${key}: "${value}"`);
    }
  }
});
