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
  async function files(mode, request) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction('files', mode);
      const r = request(t.objectStore('files'));
      t.oncomplete = () => resolve(r.result);
      t.onabort = t.onerror = reject;
    });
  }
  function release({ node, url }) {
    node.pause?.();
    node.removeAttribute('src');
    node.load?.();
    URL.revokeObjectURL(url);
  }
  // Recovery decodes one file at a time. Invalidate a pending decode on removal.
  let restoring;
  async function removeAsset(key, asset) {
    if (!asset || imports.get(key) !== asset) return false;
    if (!asset.volatile) await files('readwrite', (store) => store.delete(key));
    if (imports.get(key) !== asset) return false;
    if (restoring?.key === key) restoring.cancelled = true;
    imports.delete(key);
    favorites.delete(key);
    release(asset);
    return true;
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
      const old = imports.get(key);
      if (restore && (old || restore.cancelled)) {
        // An explicit import or removal may have finished during recovery.
        release(asset);
        return;
      }
      if (old) release(old);
      imports.set(key, asset);
      if (!restore)
        try {
          await files('readwrite', (store) => store.put(f, key));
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
      const keys = await files('readonly', (store) => store.getAllKeys());
      for (const key of keys) {
        restoring = { key };
        try {
          const file = await files('readonly', (store) => store.get(key));
          await loadAsset(file, key, restoring);
        } catch {}
        restoring = undefined;
      }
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
    removeAsset,
    favorites,
    entries: () => [...paints, ...imports].sort(([a], [b]) => favorites.has(b) - favorites.has(a)),
    imported: () => imports.entries(),
  };
};
