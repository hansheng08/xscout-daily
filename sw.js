/* XScout Service Worker — 夜航星圖 PWA
   - HTML / 導覽請求：Network-First（線上永遠取最新日報，離線才用快取）
   - 靜態資源（styles.css、app.js、fonts/、svg/、icons/、manifest.json、favicon）：Stale-While-Revalidate
   - 音訊（.mp3、audio/、Range 請求、destination=audio）：完全不攔截，交給瀏覽器直接處理 HTTP Range 206，確保拖曳進度與背景播放正常
   - 安裝／啟用時 skipWaiting() + clients.claim()，啟用時清除舊版快取 */
'use strict';

var VERSION = 'v2';
var CACHE = 'xscout-' + VERSION;
var STATIC_RE = /\.(?:css|js|woff2?|ttf|otf|png|svg|ico|json)$/i;
var PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './favicon.ico',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.svg',
  './icons/favicon-32.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { /* 單一檔案失敗不阻擋安裝 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('xscout-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isHtmlRequest(request, url) {
  if (request.mode === 'navigate') return true;
  var accept = request.headers.get('accept') || '';
  if (accept.indexOf('text/html') !== -1) return true;
  return /\/$/.test(url.pathname) || /\.html?$/i.test(url.pathname);
}

function offlineFallback() {
  return caches.match('./index.html').then(function (hit) {
    return hit || caches.match('./').then(function (h2) {
      return h2 || new Response('目前離線，且尚未快取此頁面。', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    });
  });
}

function networkFirst(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok && response.type === 'basic') {
      var copy = response.clone();
      caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
    }
    return response;
  }).catch(function () {
    return caches.match(request, { ignoreSearch: true }).then(function (hit) {
      return hit || offlineFallback();
    });
  });
}

function staleWhileRevalidate(request) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      }).catch(function () { return cached; });
      return cached || network;
    });
  });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  // 音訊一律不經 Service Worker（不快取、不改寫 Range 回應）
  if (request.destination === 'audio' || request.headers.has('range')) return;
  if (/\.mp3$/i.test(url.pathname) || /\/audio\//.test(url.pathname)) return;

  if (isHtmlRequest(request, url)) {
    event.respondWith(networkFirst(request));
  } else if (STATIC_RE.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
