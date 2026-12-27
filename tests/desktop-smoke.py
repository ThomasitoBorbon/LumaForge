#!/usr/bin/python3
"""Exercise the Linux app twice with disposable data. Requires a graphical display."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def check_app(app_root):
    work = ROOT / '.local'
    work.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work) as profile:
        env = dict(os.environ, XDG_DATA_HOME=profile + '/data', XDG_CACHE_HOME=profile + '/cache',
                   XDG_CONFIG_HOME=profile + '/config', PYTHONDONTWRITEBYTECODE='1',
                   GSETTINGS_BACKEND='memory')
        for stage in ('write', 'restart'):
            subprocess.run([sys.executable, __file__, app_root, stage, profile], env=env,
                           check=True, timeout=75)
        layout = json.loads((Path(profile) / 'export.json').read_text())
        assert layout['version'] == 1 and len(layout['surfaces']) == 4
        print('Desktop export, output blackout, restart, recovery and undo passed.')


def launch(app_root, stage, profile):
    sys.path.insert(0, str(app_root / 'desktop'))
    from lumaforge import Studio, GLib, WebKit

    class Smoke(Studio):
        passed = False
        visibility = None

        def do_activate(self):
            super().do_activate()
            self.view = self.editor.get_child()
            self.view.connect('load-changed', self.ready)
            GLib.timeout_add_seconds(55, self.quit)

        def ready(self, view, event):
            if event == WebKit.LoadEvent.FINISHED:
                self.steps = self.scenario()
                GLib.timeout_add(800, self.step)

        def step(self, result=None):
            try:
                script = self.steps.send(result)
            except StopIteration:
                self.passed = True
                self.editor.destroy()
                return
            except Exception:
                self.quit()
                raise
            code = "(()=>{const $=id=>document.getElementById(id);" + script + "})()"
            self.view.evaluate_javascript(code, -1, None, None, None, self.finished, None)

        def finished(self, view, result, _):
            value = view.evaluate_javascript_finish(result).to_string()
            GLib.timeout_add(250, self.step, value)

        def save_layout(self, download, name):
            assert name.endswith('.lumaforge.json')
            download.set_destination((Path(profile) / 'export.json').as_uri())
            return True

        def capture(self, view, result, _):
            self.visibility = view.evaluate_javascript_finish(result).to_string()

        def scenario(self):
            count = "return document.querySelectorAll('.layer').length"
            assert (yield "return document.querySelectorAll('.cue').length") == '4'
            yield "$('play').click()"
            if stage == 'restart':
                assert (yield count) == '4', 'Autosave missing after relaunch'
                yield "$('saveStatus').click();$('ok').click()"
                assert (yield count) == '3', 'Previous save missing after relaunch'
                yield "$('undo').click()"
                assert (yield count) == '4'
                return
            yield "$('add').click()"
            assert (yield count) == '4'
            yield """$('project').click();
                [...$('menu').querySelectorAll('button')].find(b => b.textContent === 'Save layout and scenes').click()"""
            yield "$('output').click()"
            assert len(self.get_windows()) == 2
            yield "$('black').click()"
            output = next(w for w in self.get_windows() if w != self.editor)
            visibility = "getComputedStyle(document.querySelector('.renderPlane')).visibility"
            output.get_child().evaluate_javascript(visibility, -1, None, None, None, self.capture, None)
            assert (yield 'return ' + visibility) == 'visible'
            assert self.visibility == 'hidden'
            yield "$('black').click(); $('output').click()"
            assert len(self.get_windows()) == 1
            yield "$('perform').click();document.querySelectorAll('.cue')[2].click()"
            assert 'Tunnel' in (yield "return $('liveName').textContent")

    app = Smoke()
    # Avoid connecting to an existing production window on the session bus.
    app.set_application_id('io.lumaforge.SmokeTest.P' + str(os.getpid()))
    app.run([])
    if not app.passed:
        raise SystemExit(1)


if __name__ == '__main__':
    app_root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT
    if len(sys.argv) == 4:
        launch(app_root, sys.argv[2], sys.argv[3])
    else:
        check_app(app_root)
