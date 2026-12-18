'use strict';
LumaForge.createLibrary = function createLibrary(paints) {
  const { canvas, el, tell } = LumaForge.dom;
  const imports = new Map();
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
  async function loadAsset(f, key, restore = false) {
    if (!f || !/^((image)|(video))\//.test(f.type)) throw Error();
    let movie = f.type.startsWith('video'),
      node = el(movie ? 'video' : 'img'),
      url = URL.createObjectURL(f);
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
      const still = canvas(240, 150);
      still.getContext('2d').drawImage(node, 0, 0, 240, 150);
      const asset = { node, still, thumb: still.toDataURL('image/jpeg', 0.9), url };
      let old = imports.get(key);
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
    entries: () => [...paints, ...imports],
    imported: () => imports.entries(),
  };
};
