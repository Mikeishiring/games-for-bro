// The connection to one online room. Knows about the relay, not about the game.
(function (root) {
  const TD = root.TD = root.TD || {};
  const RELAY = 'wss://games-for-bro-rooms.vibecodingdemos.workers.dev/room/';
  const PREFIX = 'towe-';
  const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alikes

  // What people type or share is the short part; the relay sees it with the prefix.
  const tidyCode = (text) => {
    let code = String(text || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (code.startsWith(PREFIX)) code = code.slice(PREFIX.length);
    return code.slice(0, 24 - PREFIX.length);
  };
  const newCode = () => Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

  class Room {
    // on: { open, join, leave, data, closed(wasOpen) }
    constructor(on) {
      this.on = on;
      this.socket = null; this.status = 'idle';
      this.code = ''; this.me = 0; this.host = 0;
    }

    get hosting() { return this.status === 'open' && this.me === this.host; }

    open(code, name) {
      this.leave();
      this.code = code;
      this.status = 'connecting';
      let socket;
      try {
        socket = new WebSocket(RELAY + PREFIX + code + '?name=' + encodeURIComponent(name));
      } catch (e) {
        this.status = 'idle';
        this.on.closed(false);
        return;
      }
      this.socket = socket;
      const ended = () => {
        clearTimeout(timer);
        if (this.socket !== socket) return;
        const wasOpen = this.status === 'open';
        this.socket = null; this.status = 'idle';
        try { socket.close(); } catch (e) { /* already closed */ }
        this.on.closed(wasOpen);
      };
      const timer = setTimeout(() => { if (this.status !== 'open') ended(); }, 9000);
      socket.onclose = ended;
      socket.onerror = () => {}; // a close always follows
      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        let m;
        try { m = JSON.parse(event.data); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'hello') {
          clearTimeout(timer);
          this.status = 'open';
          this.me = m.id; this.host = m.host;
          this.on.open(Array.isArray(m.peers) ? m.peers : []);
        } else if (this.status !== 'open') {
          return;
        } else if (m.t === 'join') {
          this.on.join(m.id, m.name);
        } else if (m.t === 'leave') {
          const before = this.host;
          if (m.host !== undefined) this.host = m.host;
          this.on.leave(m.id, before !== this.me && this.host === this.me);
        } else if (m.t === 'msg' && m.data && typeof m.data === 'object') {
          this.on.data(m.from, m.data);
        }
      };
    }

    send(data) {
      if (this.status !== 'open' || !this.socket || this.socket.readyState !== 1) return;
      try { this.socket.send(JSON.stringify({ data })); } catch (e) { /* closing */ }
    }

    leave() {
      const socket = this.socket;
      this.socket = null; this.status = 'idle';
      if (socket) try { socket.close(); } catch (e) { /* already closed */ }
    }
  }

  TD.Room = Room;
  TD.tidyCode = tidyCode;
  TD.newCode = newCode;
})(window);
