'use strict';
LumaForge.bindPanels = function bindPanels(storage, onChange) {
  const { $, el, closeDrawer } = LumaForge.dom;
  const { clamp } = LumaForge.geometry;
  const app = $('app');
  const mobile = matchMedia('(max-width: 950px)');
  const key = 'lumaforge.panels.v1';
  const preferences = {};
  let saved;
  try {
    saved = JSON.parse(storage?.getItem(key) || '{}');
  } catch {
    // A corrupt preference should never prevent the editor from loading.
  }
  function save() {
    try {
      storage?.setItem(key, JSON.stringify(preferences));
    } catch {
      // Keep the arrangement for this session when storage is unavailable.
    }
  }

  function bindStack(id, buttonId, defaults) {
    const stack = $(id);
    const button = $(buttonId);
    const name = id === 'left' ? 'left' : 'right';
    const panels = Object.entries(defaults).map(([bodyId, size]) => {
      const body = $(bodyId);
      const header = stack.querySelector('h2 button[aria-controls="' + bodyId + '"]');
      const shortcut = document.querySelector('.toolbar button[aria-controls="' + bodyId + '"]');
      const stored = saved?.[bodyId];
      const weight = stored?.size;
      const state = {
        size: Number.isFinite(weight) && weight > 0 && weight <= 100 ? weight : size,
        open: stored?.open !== false,
      };
      preferences[bodyId] = state;
      return { body, header, shortcut, state, label: header.textContent.trim() };
    });
    const visible = () => stack.getClientRects().length > 0;
    function syncToolbar() {
      const shown = visible();
      button.setAttribute('aria-expanded', String(shown));
      button.title = (shown ? 'Hide ' : 'Show ') + name + ' panels';
      button.setAttribute('aria-label', button.title);
      for (const { shortcut, state } of panels) {
        if (!shortcut) continue;
        shortcut.classList.toggle('on', shown && state.open);
        shortcut.setAttribute('aria-expanded', String(shown && state.open));
      }
    }
    function toggleStack() {
      if (mobile.matches) {
        const show = !visible();
        closeDrawer();
        if (show) app.classList.add('drawer-' + id);
      } else {
        preferences[id] = app.classList.toggle('hide-' + id);
        save();
      }
      syncToolbar();
    }
    preferences[id] = saved?.[id] === true;
    app.classList.toggle('hide-' + id, preferences[id]);
    button.onclick = toggleStack;
    new ResizeObserver(syncToolbar).observe(stack);

    // Each open body gets a minimum height from CSS and a share of the remaining space.
    function sizePanels() {
      const total = panels.reduce((sum, { state }) => sum + (state.open ? state.size : 0), 0);
      for (const { body, state, divider, next } of panels) {
        if (!state.open) continue;
        body.style.flexGrow = (100 * state.size) / total;
        if (next) {
          const percent = Math.round((100 * state.size) / (state.size + next.state.size));
          divider.setAttribute('aria-valuenow', percent);
        }
      }
    }
    function arrange() {
      let next = null;
      for (let i = panels.length - 1; i >= 0; i--) {
        const panel = panels[i];
        const { body, header, state, divider, label } = panel;
        body.hidden = !state.open;
        header.setAttribute('aria-expanded', String(state.open));
        panel.next = state.open ? next : null;
        if (divider) {
          divider.hidden = !panel.next;
          if (panel.next) {
            divider.title = 'Resize ' + label + ' and ' + next.label;
            divider.setAttribute('aria-label', divider.title);
          }
        }
        if (state.open) next = panel;
      }
      sizePanels();
      syncToolbar();
    }
    function togglePanel(panel) {
      panel.state.open = !panel.state.open;
      arrange();
      onChange[panel.body.id]?.(panel.state.open);
      save();
    }
    function bindDivider(panel) {
      const divider = el('div', 'panelDivider');
      panel.divider = divider;
      panel.body.after(divider);
      divider.tabIndex = 0;
      divider.setAttribute('role', 'separator');
      divider.setAttribute('aria-orientation', 'horizontal');
      divider.setAttribute('aria-controls', panel.body.id);

      // Only exchange space between the nearest two expanded panels.
      function startResize() {
        const below = panel.next;
        const extra = (body) =>
          body.getBoundingClientRect().height - parseFloat(getComputedStyle(body).flexBasis);
        const space = extra(panel.body) + extra(below.body);
        const initial = panel.state.size;
        const total = initial + below.state.size;
        return (delta) => {
          if (space <= 0 || panel.next !== below) return;
          // Leave a small relative share so even two minimized neighbors can be resized.
          const share = clamp(initial / total + delta / space, 0.001, 0.999);
          panel.state.size = total * share;
          below.state.size = total - panel.state.size;
          sizePanels();
        };
      }
      let drag;
      divider.onpointerdown = (event) => {
        if (event.button !== 0 || drag) return;
        divider.setPointerCapture(event.pointerId);
        divider.classList.add('dragging');
        drag = { id: event.pointerId, y: event.clientY, move: startResize() };
      };
      divider.onpointermove = (event) => {
        if (drag?.id === event.pointerId) drag.move(event.clientY - drag.y);
      };
      divider.onlostpointercapture = (event) => {
        if (drag?.id !== event.pointerId) return;
        drag = null;
        divider.classList.remove('dragging');
        save();
      };
      divider.onkeydown = (event) => {
        if (!event.key.startsWith('Arrow')) return;
        event.preventDefault();
        event.stopPropagation();
        if (drag || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        const step = event.shiftKey ? 40 : 10;
        startResize()(event.key === 'ArrowDown' ? step : -step);
        save();
      };
    }
    panels.forEach((panel, index) => {
      panel.header.onclick = () => togglePanel(panel);
      if (panel.shortcut) {
        panel.shortcut.onclick = () => {
          if (!visible()) {
            toggleStack();
            if (panel.state.open) return;
          }
          togglePanel(panel);
        };
      }
      if (index < panels.length - 1) bindDivider(panel);
    });
    arrange();
  }
  mobile.addEventListener('change', closeDrawer);
  bindStack('left', 'openLeft', { effectsPanel: 36, library: 34, audioPanel: 30 });
  bindStack('side', 'openSide', { mapPanel: 34, layers: 28, inspectorPanel: 38 });
};
