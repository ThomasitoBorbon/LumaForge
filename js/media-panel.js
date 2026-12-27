'use strict';
LumaForge.bindMediaPanel = function bindMediaPanel(project, library, editor, renderer, storage) {
  const { $, btn, el, icon, closeDrawer, tell } = LumaForge.dom;
  const { sourceOf, sourceName, favorites } = library;
  const { state, style } = project;
  const dialog = $('mediaDialog'), results = $('mediaResults'), note = $('mediaNote');
  const favoriteKey = 'lumaforge.media.favorites';
  let loading = false;
  try {
    const saved = JSON.parse(storage?.getItem(favoriteKey) || '[]');
    if (Array.isArray(saved))
      for (const key of saved) if (typeof key === 'string') favorites.add(key);
  } catch { /* Preferences are optional. */ }

  function time(seconds) {
    if (!Number.isFinite(seconds)) return '–:––';
    const tenths = Math.floor(seconds * 10);
    return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
      '.' + tenths % 10;
  }
  const kind = (item) => !item ? 'missing' : item.draw ? 'builtin' :
    item.node.tagName === 'VIDEO' ? 'video' : 'image';

  function usage() {
    const uses = new Map();
    for (const scene of state.scenes)
      scene.looks.forEach(({ src }, i) => {
        if (!uses.has(src)) uses.set(src, []);
        uses.get(src).push(scene.name + ' / ' + state.surfaces[i].name);
      });
    return uses;
  }
  function saveFavorites() {
    try {
      storage.setItem(favoriteKey, JSON.stringify([...favorites]));
    } catch {
      note.textContent = 'Favorites are available for this session only.';
    }
  }
  function favorite(key) {
    if (favorites.has(key)) favorites.delete(key);
    else favorites.add(key);
    saveFavorites();
    editor.media();
    render();
    const buttons = [...results.querySelectorAll('.mediaStar')];
    (buttons.find((b) => b.dataset.key === key) || $('mediaFilter')).focus();
  }
  const removal = $('removeMediaDialog'), replacement = $('removeMediaReplacement');
  const cancel = $('removeMediaCancel'), confirm = $('removeMediaConfirm');
  cancel.onclick = () => removal.close();
  removal.onclose = () => { if (!removal.open) confirm.onclick = null; };
  removal.oncancel = (event) => { if (confirm.disabled) event.preventDefault(); };
  removal.ondragover = removal.ondrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  function askRemove(key, asset) {
    const count = usage().get(key)?.length || 0;
    const label = sourceName(key);
    $('removeMediaInfo').textContent = '“' + label + '” ' + (count
      ? 'has ' + count + (count === 1 ? ' use' : ' uses') + ' in this layout.'
      : 'is unused in this layout.');
    $('removeMediaUses').hidden = !count;
    replacement.replaceChildren(new Option('Keep assignments as missing', ''));
    if (count) {
      for (const [id] of library.entries())
        if (id !== key) replacement.add(new Option('Replace with ' + sourceName(id), id));
    }
    confirm.onclick = async () => {
      const to = replacement.value, starred = favorites.has(key);
      confirm.disabled = cancel.disabled = replacement.disabled = true;
      let removed;
      try {
        removed = await library.removeAsset(key, asset);
      } catch {
        note.textContent = 'Could not remove ' + label + ' from browser storage. Try again.';
        return;
      } finally {
        confirm.disabled = cancel.disabled = replacement.disabled = false;
        removal.close();
        $('mediaSearch').focus();
      }
      if (!removed) {
        note.textContent = 'The media changed. Review it before removing it.';
        return;
      }
      if (to) {
        project.relink(key, to, kind(sourceOf(to)) === 'video');
        editor.commit();
      } else editor.refresh();
      note.textContent = 'Removed ' + label + '.' + (to
        ? ' Replaced with ' + sourceName(to) + '.'
        : count ? ' Add a file with the same name to reconnect it.' : '');
      if (starred) saveFavorites();
    };
    removal.showModal();
  }
  function repair(row, key, entries) {
    const choices = el('select');
    choices.setAttribute('aria-label', 'Replacement for ' + sourceName(key));
    choices.add(new Option('Choose replacement…', ''));
    for (const [id] of entries) choices.add(new Option(sourceName(id), id));
    const apply = btn('outline', 'Relink all uses of ' + sourceName(key), () => {
      const to = choices.value;
      if (!sourceOf(to) || sourceOf(key)) return;
      project.relink(key, to, kind(sourceOf(to)) === 'video');
      editor.commit();
      note.textContent = 'Relinked ' + sourceName(key) + ' to ' + sourceName(to) + '.';
    });
    apply.textContent = 'Relink';
    apply.disabled = true;
    choices.onchange = () => { apply.disabled = !choices.value; };
    const tools = el('div', 'row repair');
    tools.append(choices, apply);
    row.append(tools);
  }
  function render() {
    const uses = usage(), entries = library.entries();
    const keys = [...new Set([...uses.keys(), ...entries.map(([id]) => id)])];
    const query = $('mediaSearch').value.trim().toLowerCase();
    const filter = $('mediaFilter').value;
    const rank = (id) => !sourceOf(id) ? 0 : favorites.has(id) ? 1 : id.startsWith('local:') ? 2 : 3;
    keys.sort((a, b) => rank(a) - rank(b) || sourceName(a).localeCompare(sourceName(b)));
    results.replaceChildren();
    for (const key of keys) {
      const asset = sourceOf(key), type = kind(asset), label = sourceName(key);
      const refs = uses.get(key) || [], starred = favorites.has(key);
      if (filter !== 'all' && filter !== type && !(filter === 'favorite' && starred) &&
          !(filter === 'used' && refs.length) &&
          !(filter === 'unused' && asset && !asset.draw && !refs.length)) continue;
      if (![label, ...refs].some((s) => s.toLowerCase().includes(query))) continue;
      const row = el('div', 'mediaItem' + (asset ? '' : ' missing'));
      row.setAttribute('role', 'listitem');
      const info = el('div', 'mediaInfo');
      const name = el('strong', 'ellipsis', label);
      name.title = label;
      info.append(name);
      if (asset) {
        const image = el('img');
        image.src = asset.thumb;
        image.alt = '';
        row.append(image);
        const details = [type === 'builtin' ? 'Built-in' : type === 'video' ? 'Video' : 'Image',
          Math.round(asset.width) + ' × ' + Math.round(asset.height)];
        if (type === 'video') details.push(time(asset.node.duration));
        if (asset.volatile) details.push('Session only');
        info.append(el('small', 'muted', details.join(' · ')));
      } else {
        row.append(el('span', 'missingTag', 'Missing'));
      }
      if (refs.length) {
        const list = el('details');
        list.append(el('summary', '', refs.length + (refs.length === 1 ? ' use' : ' uses')));
        for (const ref of refs) list.append(el('div', 'muted', ref));
        info.append(list);
      }
      row.append(info);
      if (!asset) repair(row, key, entries);
      else {
        const star = btn('icon mediaStar', 'Favorite ' + label, () => favorite(key), 'star');
        star.dataset.key = key;
        star.setAttribute('aria-pressed', starred);
        const apply = btn('outline', 'Apply ' + label + ' to ' + project.surface().name, () => {
          dialog.close();
          editor.assign(key);
          closeDrawer();
        });
        apply.textContent = 'Apply';
        row.append(star, apply);
        if (type !== 'builtin') {
          const remove = btn('icon danger mediaRemove', 'Remove ' + label + ' from library',
            () => askRemove(key, asset), 'trash');
          remove.setAttribute('aria-haspopup', 'dialog');
          row.append(remove);
        }
      }
      results.append(row);
    }
    const count = results.childElementCount;
    $('resultCount').textContent = count + ' of ' + keys.length;
    if (!count) results.append(el('p', 'noMedia', 'No matches. Try another search or filter.'));
  }

  async function add(files) {
    if (!files.length || loading) return;
    loading = true;
    $('mediaAdd').disabled = true;
    let added = 0, skipped = 0, failed = 0;
    for (const file of files) {
      const key = 'local:' + file.name;
      if (sourceOf(key)) { skipped++; continue; }
      note.textContent = 'Loading ' + file.name + '…';
      try {
        await library.loadAsset(file, key);
        added++;
      } catch { failed++; }
    }
    loading = false;
    $('mediaAdd').disabled = false;
    editor.refresh();
    const report = ['Added ' + added];
    if (skipped) report.push(skipped + ' already in library');
    if (failed) report.push(failed + ' could not open');
    const message = report.join(' · ');
    if (dialog.open) note.textContent = message;
    else tell(message);
  }
  $('manageMedia').onclick = () => {
    editor.pauseShow();
    $('mediaSearch').value = '';
    $('mediaFilter').value = 'all';
    note.textContent = $('manageMedia').classList.contains('warn')
      ? 'Add matching files or choose a replacement to relink every use.'
      : 'Add files here without changing the selected surface.';
    render();
    dialog.showModal();
    results.scrollTop = 0;
  };
  $('mediaClose').onclick = () => dialog.close();
  $('mediaSearch').oninput = $('mediaFilter').onchange = render;
  $('mediaAdd').onclick = () => $('libraryFiles').click();
  $('libraryFiles').onchange = (event) => {
    const files = [...event.target.files];
    event.target.value = '';
    return add(files);
  };
  dialog.ondrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    add([...event.dataTransfer.files]);
  };
  dialog.ondragover = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  let video;
  function progress() {
    const { held, finished } = renderer.player(video);
    const seek = $('clipSeek');
    const duration = video.duration;
    seek.disabled = !Number.isFinite(duration) || duration <= 0;
    if (!seek.disabled) {
      seek.max = duration;
      seek.value = video.currentTime;
      seek.style.setProperty('--fill', (100 * video.currentTime / duration) + '%');
    }
    $('clipTime').textContent = time(video.currentTime) + ' / ' + time(duration);
    const toggle = $('clipPlay');
    const title = !renderer.playing ? 'Resume the main transport first' :
      finished ? 'Replay clip' : held ? 'Play clip' : 'Pause clip';
    if (toggle.title === title) return;
    toggle.disabled = !renderer.playing;
    toggle.title = title;
    toggle.setAttribute('aria-label', toggle.title);
    toggle.innerHTML = icon(held || finished || !renderer.playing ? 'play' : 'pause');
  }
  renderer.onVideoChange = (node) => { if (node === video) progress(); };
  for (const rate of LumaForge.project.clipRates) $('clipRate').add(new Option(rate + '×', rate));
  function sync() {
    const missing = [...project.needed()].filter((id) => !sourceOf(id)).length;
    $('mediaCount').textContent = missing ? missing + ' missing' : library.entries().length;
    $('manageMedia').classList.toggle('warn', missing > 0);
    if (dialog.open) render();
    const asset = sourceOf(style().src);
    video = kind(asset) === 'video' ? asset.node : null;
    $('clipPanel').hidden = !video;
    if (!video) return;
    const { rate, loop, start, end } = project.clip(style().src);
    $('clipRate').value = rate;
    $('clipLoop').setAttribute('aria-pressed', loop);
    $('clipLoop').classList.toggle('on', loop);
    $('clipClear').disabled = !start && end === null;
    $('clipRange').textContent = $('clipClear').disabled ? 'Full clip' :
      time(start) + ' – ' + (end === null ? 'End' : time(end));
    progress();
  }
  function change(settings) {
    project.setClip(style().src, settings);
    editor.commit();
  }
  $('clipPanel').onkeydown = (e) => {
    if (e.key.startsWith('Arrow') || (e.key === ' ' && e.target.matches('button, select')))
      e.stopPropagation();
  };
  $('clipRestart').onclick = () => renderer.controlVideo(video, 'restart');
  $('clipPlay').onclick = () => renderer.controlVideo(video, 'toggle');
  $('clipSeek').oninput = (e) => renderer.controlVideo(video, 'seek', e.target.valueAsNumber);
  $('clipRate').onchange = (e) => change({ rate: Number(e.target.value) });
  $('clipLoop').onclick = () => change({ loop: !project.clip(style().src).loop });
  $('clipIn').onclick = () => {
    const start = video.currentTime;
    if (start < (project.clip(style().src).end ?? video.duration)) change({ start });
    else tell('Choose an in point before the end of the clip.');
  };
  $('clipOut').onclick = () => {
    const end = video.currentTime;
    if (end > project.clip(style().src).start) change({ end });
    else tell('Choose an out point after the in point.');
  };
  $('clipClear').onclick = () => change({ start: 0, end: null });

  return { sync };
};
