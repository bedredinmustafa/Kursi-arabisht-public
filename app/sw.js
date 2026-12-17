/**
 * Kursi Arabisht — Service Worker për punë jashtë linje (Offline PWA)
 */

const CACHE_NAME = "kursi-arabisht-v13";
const SUPABASE_UMD_URL =
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.102.0/dist/umd/supabase.min.js";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=13",
  "./config.js?v=13",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./data/fallback-words.json",
  "./data/cognates-sq.json",
  "./js/main.js?v=13",
  "./js/components.js",
  "./js/srs.js",
  "./js/olive-tree.js",
  "./js/storage-client.js",
  "./js/audio-player.js",
  "./js/quiz-engine.js",
  "./js/format-arabic.js",
  "./js/sync-parser.js",
  "./js/i18n-sq.js",
  "./illustrations/003.png",
  "./audio/003.mp3?v=6",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(CORE_ASSETS.map((asset) => cache.add(asset)));
      try {
        const res = await fetch(SUPABASE_UMD_URL, { mode: "cors" });
        if (res.ok || res.type === "opaque") {
          await cache.put(SUPABASE_UMD_URL, res);
        }
      } catch {
        // Mund të jemi jashtë linje gjatë instalimit; do të ruhet në kërkesën e parë
      }
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Mos ruaj në cache thirrjet e autentifikimit ose REST API të Supabase
  if (url.pathname.includes("/auth/v1/") || url.pathname.includes("/rest/v1/")) {
    return;
  }

  // Ruaj në cache skriptin cross-origin Supabase UMD (cache-first + rifreskim në sfond)
  if (
    url.hostname === "cdn.jsdelivr.net" &&
    url.pathname.includes("/npm/@supabase/supabase-js")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const refreshPromise = fetch(req)
          .then((fresh) => {
            if (fresh.ok || fresh.type === "opaque") {
              cache.put(req, fresh.clone());
            }
            return fresh;
          })
          .catch(() => cached);

        if (cached) {
          event.waitUntil(refreshPromise);
          return cached;
        }
        return refreshPromise;
      })
    );
    return;
  }

  // Ruaj në cache ilustrimet dhe skedarët audio (cache-first)
  if (
    url.pathname.includes("/storage/v1/object/public/illustrations/") ||
    url.pathname.includes("/storage/v1/object/public/audio/") ||
    url.pathname.includes("/illustrations/") ||
    url.pathname.includes("/audio/")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      })
    );
    return;
  }

  // Për skedarët e aplikacionit: network-first me fallback nga cache (offline)
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req)
            .then((hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined))
        )
    );
  }
});
