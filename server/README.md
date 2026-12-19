# Logic Builder multiplayer server

This Node.js service hosts one shared Logic Builder project and relays edits and cursor positions to connected browsers.

## Start

1. Install Node.js 20 or newer.
2. From this directory, run `npm install` once and then `npm start`.
3. Keep the process running. The default WebSocket address is `ws://<computer-ip>:8787/ws`.
4. In Logic Builder, add a server using that address and click its card to join. Use `127.0.0.1:8787` when the browser is on the same computer.

Set `PORT` to change the listening port. Set `HOST=127.0.0.1` to accept connections only from this computer; the default `0.0.0.0` accepts connections on all network interfaces. The project, description, and player limit are saved in `server-state.json` while the server is running.

The host is the first connected player (and passes to another player if they leave). The host can set a description, limit players, or close the session from the in-game settings. A player limit of `0` means unlimited.

## Network safety

Anyone who can reach this WebSocket endpoint can join and edit the shared project. Use it only on a trusted network; do not expose it directly to the public internet. The default server uses unencrypted `ws://` and does not provide accounts or passwords. Public hosting requires TLS, authentication, and additional deployment hardening.