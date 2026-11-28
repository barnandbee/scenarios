/* Offline support for Spoilt for Choice.
   Site files are fetched from the network first, so edits to scenarios.json
   show up as soon as they are live. If the network is down or very slow, the
   last good copy is used instead, so a reload mid-session still works. */

var CACHE = 'spoilt-for-choice-v1';
var CORE = [
  './', 'index.html', 'styles.css', 'app.js', 'scenarios.json',
  'fonts/josefin-sans-latin.woff2', 'fonts/josefin-sans-latin-ext.woff2',
  'fonts/source-sans-3-latin.woff2', 'fonts/source-sans-3-latin-ext.woff2'
];
var NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(CORE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys
        .filter(function (key) { return key.indexOf('spoilt-for-choice-') === 0 && key !== CACHE; })
        .map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Font files never change, so serve them from the cache when we have them.
  event.respondWith(url.pathname.indexOf('/fonts/') !== -1 ? cacheFirst(request) : networkFirst(request));
});

function networkFirst(request) {
  return caches.open(CACHE).then(function (cache) {
    var network = fetch(request).then(function (response) {
      if (response.ok) cache.put(request, response.clone()).catch(function () {});
      return response;
    });
    var timeout = new Promise(function (resolve, reject) {
      setTimeout(function () { reject(new Error('timeout')); }, NETWORK_TIMEOUT_MS);
    });
    return Promise.race([network, timeout]).catch(function () {
      return cache.match(request, { ignoreSearch: true }).then(function (hit) {
        // No saved copy yet: keep waiting for the network.
        return hit || network;
      });
    });
  });
}

function cacheFirst(request) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request).then(function (hit) {
      if (hit) return hit;
      return fetch(request).then(function (response) {
        if (response.ok) cache.put(request, response.clone()).catch(function () {});
        return response;
      });
    });
  });
}
