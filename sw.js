/* SIMAJM service worker — update otomatis + offline fallback.
   Letakkan file ini di folder yang sama dengan index.html
   (root repo GitHub Pages /simajm/) agar scope-nya mencakup aplikasi.

   PENTING tiap rilis baru: naikkan nomor versi di CACHE di bawah
   (dan APP_VERSION di index.html). Tanpa itu browser menganggap
   tidak ada versi baru dan aplikasi terinstal tidak terupdate. */
"use strict";

var CACHE = "simajm-v10-20261222";
var APP_SHELL = [
  "./",
  "./index.html",
  "./assets/manifest.webmanifest",
  "./assets/logo-ajm.jpg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(APP_SHELL.map(function (url) {
        /* cache:"reload" — lewati HTTP cache browser/GitHub Pages
           agar salinan yang disimpan benar-benar versi terbaru. */
        return cache.add(new Request(url, { cache: "reload" }))
          .catch(function () { /* abaikan yang gagal */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Halaman meminta versi baru segera aktif (tombol Update). */
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var isPage = req.mode === "navigate" ||
    url.pathname.endsWith("/") ||
    url.pathname.endsWith("/index.html");

  if (isPage) {
    /* Network-first tanpa HTTP cache: index.html selalu versi
       terbaru dari server; salinan cache hanya untuk offline. */
    event.respondWith(
      fetch(url.href, { cache: "no-store", credentials: "same-origin" })
        .then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (cache) {
              cache.put("./index.html", copy);
            });
          }
          return res;
        })
        .catch(function () {
          return caches.match("./index.html", { ignoreSearch: true })
            .then(function (cached) {
              return cached || caches.match("./", { ignoreSearch: true });
            });
        })
    );
    return;
  }

  /* Aset (ikon, logo, manifest): tampilkan cache dulu sambil
     perbarui dari jaringan di belakang (stale-while-revalidate). */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req, { cache: "no-cache" }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
