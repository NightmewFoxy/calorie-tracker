// Offline shell: always try the network first so app updates show up on the next open;
// fall back to the cached copy when offline or the network is slow.
const CACHE = 'calories-v12';
const SHELL = ['./', 'index.html', 'app.js', 'style.css', 'fooddb.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'vendor/barcode.js', 'vendor/zxing_reader.wasm'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // a new version reloads open copies of the app, so an app left running in the background still updates
  // the reload must NOT be inside waitUntil: the reloading page's request waits for activation to finish (deadlock)
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => { setTimeout(reloadClients, 0); }));
});

function reloadClients() {
  self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.navigate(c.url).catch(() => {})));
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // sheet sync always goes to the network
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const fresh = fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; });
    const slow = new Promise((r) => setTimeout(r, 4000)).then(() => c.match(e.request, { ignoreSearch: true }));
    try {
      const res = await Promise.race([fresh, slow]);
      if (res) return res;
      return await fresh;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  }));
});
