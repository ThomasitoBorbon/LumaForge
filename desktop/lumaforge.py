#!/usr/bin/python3
"""Offline Linux host for the same LumaForge editor shipped in the browser."""
from pathlib import Path

import gi

gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gio, GLib, Gtk, WebKit2 as WebKit

ROOT = Path(__file__).resolve().parents[1]
ENTRY = (ROOT / 'LumaForge.html').as_uri()


class Studio(Gtk.Application):
    def __init__(self):
        super().__init__(application_id='io.lumaforge.Studio', flags=Gio.ApplicationFlags.FLAGS_NONE)
        self.editor = None

    def do_activate(self):
        if self.editor:
            self.editor.present()
            return
        data = WebKit.WebsiteDataManager(
            base_data_directory=str(Path(GLib.get_user_data_dir()) / 'lumaforge'),
            base_cache_directory=str(Path(GLib.get_user_cache_dir()) / 'lumaforge'),
        )
        context = WebKit.WebContext.new_with_website_data_manager(data)
        context.set_sandbox_enabled(True)
        context.connect('download-started', self.on_download)
        view = WebKit.WebView.new_with_context(context)
        settings = view.get_settings()
        settings.set_enable_fullscreen(True)
        settings.set_enable_html5_local_storage(True)
        settings.set_enable_media_stream(True)
        settings.set_enable_webgl(True)
        settings.set_media_playback_requires_user_gesture(False)
        view.connect('create', self.create_output)
        view.connect('permission-request', self.permission)
        view.connect('web-process-terminated', self.on_crash)
        self.editor = self.new_window(view, 'LumaForge', 1440, 960)
        self.editor.connect('destroy', self.close_editor)
        view.load_uri(ENTRY)
        self.editor.show_all()

    def new_window(self, view, title, width, height):
        window = Gtk.ApplicationWindow(application=self, title=title)
        window.set_default_size(width, height)
        window.set_icon_from_file(str(ROOT / 'desktop/lumaforge.svg'))
        window.add(view)
        view.connect('decide-policy', self.navigation)
        view.connect('enter-fullscreen', lambda *_: window.fullscreen())
        view.connect('leave-fullscreen', lambda *_: window.unfullscreen())
        view.connect('close', lambda *_: window.destroy())
        return window

    @staticmethod
    def navigation(view, decision, kind):
        if kind == WebKit.PolicyDecisionType.NAVIGATION_ACTION:
            uri = decision.get_navigation_action().get_request().get_uri()
            if uri not in (ENTRY, 'about:blank') and not uri.startswith('blob:'):
                decision.ignore()
                return True
        return False

    def create_output(self, view, action):
        if action.get_request().get_uri() not in ('', 'about:blank'):
            return None
        child = WebKit.WebView.new_with_related_view(view)
        window = self.new_window(child, 'LumaForge · Output', 1000, 563)
        child.connect('ready-to-show', lambda *_: window.show_all())
        child.connect('notify::title', lambda *_: window.set_title(child.get_title() or 'LumaForge · Output'))
        return child

    def close_editor(self, *_):
        self.editor = None
        for window in self.get_windows():
            window.destroy()

    def permission(self, view, request):
        if (view.get_uri() == ENTRY and isinstance(request, WebKit.UserMediaPermissionRequest)
                and request.props.is_for_audio_device and not request.props.is_for_video_device):
            prompt = Gtk.MessageDialog(transient_for=self.editor, modal=True,
                                       message_type=Gtk.MessageType.QUESTION,
                                       buttons=Gtk.ButtonsType.YES_NO,
                                       text='Allow microphone input for audio reactions?')
            allow = prompt.run() == Gtk.ResponseType.YES
            prompt.destroy()
            if allow:
                request.allow()
                return True
        request.deny()
        return True

    def on_download(self, context, download):
        if not download.get_request().get_uri().startswith('blob:'):
            download.cancel()
            return
        download.connect('decide-destination', self.save_layout)

    def save_layout(self, download, name):
        dialog = Gtk.FileChooserDialog(title='Save LumaForge layout', transient_for=self.editor,
                                       action=Gtk.FileChooserAction.SAVE)
        dialog.add_buttons('Cancel', Gtk.ResponseType.CANCEL, 'Save', Gtk.ResponseType.ACCEPT)
        dialog.set_do_overwrite_confirmation(True)
        dialog.set_current_name(Path(name).name if name and name.endswith('.json') else 'Stage.lumaforge.json')
        if dialog.run() == Gtk.ResponseType.ACCEPT:
            download.set_allow_overwrite(True)
            download.set_destination(Path(dialog.get_filename()).as_uri())
        else:
            download.cancel()
        dialog.destroy()
        return True

    def on_crash(self, view, reason):
        for window in self.get_windows():
            if window != self.editor:
                window.destroy()
        prompt = Gtk.MessageDialog(transient_for=self.editor, modal=True,
                                   message_type=Gtk.MessageType.ERROR,
                                   buttons=Gtk.ButtonsType.YES_NO,
                                   text='The editor stopped. Reopen the last local save?')
        restart = prompt.run() == Gtk.ResponseType.YES
        prompt.destroy()
        if restart:
            view.load_uri(ENTRY)
        else:
            self.editor.destroy()


if __name__ == '__main__':
    GLib.set_application_name('LumaForge')
    raise SystemExit(Studio().run())
