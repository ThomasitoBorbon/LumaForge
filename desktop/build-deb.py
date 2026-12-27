#!/usr/bin/python3
"""Build a relocatable, offline desktop editor without installing anything."""
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = '1.0.0~rc1'
OUTPUT = ROOT / 'outputs' / f'lumaforge_{VERSION}_all.deb'
CONTROL = f"""Package: lumaforge
Version: {VERSION}
Architecture: all
Section: video
Priority: optional
Maintainer: LumaForge contributors <noreply@localhost>
Depends: python3, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1 (>= 2.40)
Description: Offline projection mapping studio
 Create surface layouts, edit visuals and run a show across multiple displays.
 Includes the WebKitGTK desktop editor and Afterglow sample project.
"""


def build():
    OUTPUT.parent.mkdir(exist_ok=True)
    work = ROOT / '.local'
    work.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work) as directory:
        package = Path(directory)
        package.chmod(0o755)
        share = package / 'usr/share'
        app = share / 'lumaforge'

        def copy(source, dest):
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / source, dest)
            dest.chmod(0o644)

        for item in ['LumaForge.html', 'desktop/lumaforge.py', 'desktop/lumaforge.svg']:
            copy(item, app / item)
        for folder in ('js', 'css'):
            for item in sorted((ROOT / folder).glob('*.' + folder)):
                copy(item, app / folder / item.name)
        (app / 'desktop/lumaforge.py').chmod(0o755)
        binary = package / 'usr/bin/lumaforge'
        binary.parent.mkdir(parents=True)
        binary.symlink_to('../share/lumaforge/desktop/lumaforge.py')
        copy('desktop/io.lumaforge.Studio.desktop', share / 'applications/io.lumaforge.Studio.desktop')
        copy('desktop/lumaforge.svg', share / 'icons/hicolor/scalable/apps/io.lumaforge.Studio.svg')
        doc = share / 'doc/lumaforge'
        for source in ['LICENSE', 'README.md', 'CONTRIBUTING.md', 'CHANGELOG.md',
                       'docs/Afterglow.json', 'docs/USER_GUIDE.md', 'docs/lumaforge.png']:
            copy(source, doc / source)
        copy('LICENSE', doc / 'copyright')
        (doc / 'Afterglow.json').symlink_to('docs/Afterglow.json')
        (package / 'DEBIAN').mkdir()
        (package / 'DEBIAN/control').write_text(CONTROL)
        subprocess.run(['dpkg-deb', '--root-owner-group', '--build', package, OUTPUT], check=True)


if __name__ == '__main__':
    build()
