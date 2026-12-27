'use strict';
LumaForge.createLibrary = function createLibrary(paints) {
  const { canvas, el, tell } = LumaForge.dom;
  const imports = new Map(), favorites = new Set();
  const sourceName = (s) => (s.startsWith('local:') ? s.slice(6) : s);
  const sourceOf = (s) => paints.get(s) || imports.get(s);

  // Local assets stay in IndexedDB. Exported layouts only reference filenames.
  let database;
  function db() {
    if (!database)
      database = new Promise((resolve, reject) => {
        let req = indexedDB.open('lumaforge-media', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('files');
        req.onsuccess = () => resolve(req.result);
        req.onerror = reject;
      });
    return database;
  }
  async function storeFile(key, file) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction('files', file ? 'readwrite' : 'readonly'),
        s = t.objectStore('files'),
        r = file ? s.put(file, key) : s.get(key);
      t.oncomplete = () => resolve(r.result);
      t.onabort = t.onerror = reject;
    });
  }
  function imageSize(node, svg) {
    if (svg) {
      // For a viewBox without fixed dimensions naturalWidth/Height are rounded
      // (e.g. 267 × 150 for 16:9). Measure the browser's fractional size once.
      node.style.cssText = 'position:fixed;visibility:hidden;max-width:100vw;max-height:100vh';
      document.body.append(node);
      const { width, height } = node.getBoundingClientRect();
      node.remove();
      node.removeAttribute('style');
      if (width && height) return [width, height];
    }
    return [node.videoWidth || node.naturalWidth, node.videoHeight || node.naturalHeight];
  }
  async function loadAsset(f, key, restore = false) {
    if (!f || key.length >= 300) throw Error();
    const svgType = /^image\/svg\+xml(?:;|$)/i.test(f.type);
    const svg = svgType || /\.svg$/i.test(f.name || key);
    if (!svg && !/^(image|video)\//.test(f.type)) throw Error();
    // Some file pickers omit the SVG MIME type. Keep the original file for storage.
    const source = svg && !svgType ? f.slice(0, f.size, 'image/svg+xml') : f;
    const movie = !svg && f.type.startsWith('video/'),
      node = el(movie ? 'video' : 'img'),
      url = URL.createObjectURL(source);
    if (movie) {
      node.muted = true;
      node.playsInline = true;
      node.loop = true;
      node.preload = 'auto';
    }
    try {
      await new Promise((resolve, reject) => {
        let timer = setTimeout(reject, 20000);
        node[movie ? 'onloadeddata' : 'onload'] = () => {
          clearTimeout(timer);
          resolve();
        };
        node.onerror = () => {
          clearTimeout(timer);
          reject();
        };
        node.src = url;
      });
      // Cue previews need the whole source without any thumbnail padding.
      const [w, h] = imageSize(node, svg);
      if (!w || !h) throw Error();
      const scale = Math.min(240 / w, 150 / h);
      const still = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
      still.getContext('2d').drawImage(node, 0, 0, still.width, still.height);
      const asset = {
        node,
        width: w,
        height: h,
        still,
        thumb: still.toDataURL('image/jpeg', 0.9),
        url,
        defaultFit: svg ? 'contain' : 'fill',
      };
      let old = imports.get(key);
      if (old && restore) {
        // An explicit import may have finished while IndexedDB was loading.
        URL.revokeObjectURL(url);
        return;
      }
      if (old) {
        old.node.pause?.();
        URL.revokeObjectURL(old.url);
      }
      imports.set(key, asset);
      if (!restore)
        try {
          await storeFile(key, f);
        } catch {
          asset.volatile = true;
          tell('Storage unavailable. This file is loaded for this session only.');
        }
    } catch {
      URL.revokeObjectURL(url);
      throw Error();
    }
  }

  async function recover() {
    try {
      const d = await db(),
        keys = await new Promise((resolve, reject) => {
          let r = d.transaction('files').objectStore('files').getAllKeys();
          r.onsuccess = () => resolve(r.result);
          r.onerror = reject;
        });
      for (let key of keys)
        try {
          await loadAsset(await storeFile(key), key, true);
        } catch {}
    } catch {
      /* Browser storage may be disabled for local files. */
    }
  }
  function status(keys) {
    for (const key of keys) if (!sourceOf(key)) return 'Missing media';
    for (const key of keys) if (imports.get(key)?.volatile) return 'Media in memory';
    return null;
  }
  return {
    sourceName,
    sourceOf,
    status,
    recover,
    loadAsset,
    favorites,
    entries: () => [...paints, ...imports].sort(([a], [b]) => favorites.has(b) - favorites.has(a)),
    imported: () => imports.entries(),
  };
};
