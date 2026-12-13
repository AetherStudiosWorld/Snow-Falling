// For Winter Night: streams the open windows' rectangles and the pointer position over
// $XDG_RUNTIME_DIR/qishki-kecha-windows.sock as JSON lines (only when something changed, ~30 times/s):
//   {"w": [[id, x, y, width, height, solid], ...], "p": [x, y], "c": ctrlHeld, "m": modifierMask}
// Windows are listed topmost first. solid = 1: maximized, 2: fullscreen — holds no snow,
// only hides windows behind it; the snow can pause while a fullscreen app is in front. The pointer is needed because XWayland apps (the snow
// overlay) can't see the cursor while it's over native Wayland windows. The modifier mask
// (Clutter: Shift 1, Ctrl 4, Alt 8) tells the app when the user wants to interact with it;
// otherwise every click goes to the windows below.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const SOCKET_NAME = 'qishki-kecha-windows.sock';
const POLL_MS = 33;

function isMaximized(w) {
    if (typeof w.is_maximized === 'function') return w.is_maximized();
    return w.get_maximized() === Meta.MaximizeFlags.BOTH;
}

export default class WinterNightWindows extends Extension {
    enable() {
        this._path = GLib.build_filenamev([GLib.get_user_runtime_dir(), SOCKET_NAME]);
        this._removeSocketFile();
        this._clients = new Set();
        this._last = '';

        this._service = new Gio.SocketService();
        this._service.add_address(
            Gio.UnixSocketAddress.new(this._path),
            Gio.SocketType.STREAM, Gio.SocketProtocol.DEFAULT, null);
        this._service.connect('incoming', (_service, connection) => {
            this._clients.add({connection, busy: false, pending: null});
            this._last = ''; // a new client gets the current state right away
            return true;
        });
        this._service.start();

        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
            this._tick();
            return GLib.SOURCE_CONTINUE;
        });
    }

    disable() {
        if (this._timer) GLib.source_remove(this._timer);
        this._timer = 0;
        this._service?.stop();
        this._service?.close();
        this._service = null;
        for (const c of this._clients ?? []) this._closeClient(c);
        this._clients = null;
        this._removeSocketFile();
    }

    _removeSocketFile() {
        try {
            Gio.File.new_for_path(this._path).delete(null);
        } catch {
            // no stale socket
        }
    }

    _snapshot() {
        const workspace = global.workspace_manager.get_active_workspace();
        const windows = global.get_window_actors()
            .map(actor => actor.get_meta_window())
            .filter(w => w &&
                !w.minimized &&
                !w.skip_taskbar &&
                (w.get_window_type() === Meta.WindowType.NORMAL ||
                 w.get_window_type() === Meta.WindowType.DIALOG) &&
                w.located_on_workspace(workspace));
        const rects = global.display.sort_windows_by_stacking(windows).reverse().map(w => {
            const r = w.get_frame_rect();
            const solid = w.is_fullscreen() ? 2 : isMaximized(w) ? 1 : 0;
            return [w.get_stable_sequence(), r.x, r.y, r.width, r.height, solid];
        });
        const [px, py, mods] = global.get_pointer();
        const ctrl = (mods & Clutter.ModifierType.CONTROL_MASK) ? 1 : 0;
        return {w: rects, p: [px, py], c: ctrl, m: mods & 0xff};
    }

    _tick() {
        if (!this._clients.size) return;
        const json = JSON.stringify(this._snapshot());
        if (json === this._last) return;
        this._last = json;
        const bytes = new GLib.Bytes(new TextEncoder().encode(json + '\n'));
        for (const c of this._clients) this._send(c, bytes);
    }

    _send(client, bytes) {
        // while a write is pending, only the latest state is queued
        if (client.busy) {
            client.pending = bytes;
            return;
        }
        client.busy = true;
        const stream = client.connection.get_output_stream();
        stream.write_bytes_async(bytes, GLib.PRIORITY_DEFAULT, null, (s, res) => {
            client.busy = false;
            try {
                s.write_bytes_finish(res);
            } catch {
                this._closeClient(client);
                return;
            }
            if (client.pending) {
                const next = client.pending;
                client.pending = null;
                this._send(client, next);
            }
        });
    }

    _closeClient(client) {
        this._clients?.delete(client);
        try {
            client.connection.close(null);
        } catch {
            // already closed
        }
    }
}
