/**
 * BoldLime Market relay (Durable Object version).
 *
 * Public HTTPS in -> Durable Object -> persistent WebSocket to the relay agent
 * running next to the bridge (outbound-only from the server side).
 * The Durable Object guarantees every request reaches the SAME coordinator
 * that holds the agent's WebSocket (plain Worker globals are per-isolate and
 * do NOT work for this).
 *
 * Deploy:
 *  1. dash.cloudflare.com -> Workers & Pages -> flowmusic-bridge -> Edit code
 *  2. Delete everything, paste THIS whole file, Save and deploy
 *  3. Settings -> Bindings -> Add binding -> Durable Objects:
 *       Binding name = RELAY, Class name = RelayRoom  -> Add
 *  4. Settings -> Migrations (kalau diminta) -> New migration ->
 *     tambahkan RelayRoom sebagai new class -> Save
 *  5. Deploy ulang (Retry deployment / Save and deploy)
 */

const RELAY_SECRET = "_WVsC_xo9ZFXvHJBBg_DjFZb7SCjv92vp2JcXFct4oo";

function b64encode(buf) {
  const bytes = new Uint8Array(buf);
  let out = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(out);
}

function b64decode(s) {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export class RelayRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.agentSocket = null;
    this.pending = new Map();
  }

  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === "/ws-agent") {
      const want = "Bearer " + (this.env.RELAY_SECRET || RELAY_SECRET);
      if (req.headers.get("Authorization") !== want) {
        return new Response("unauthorized", { status: 401 });
      }
      if (req.headers.get("Upgrade") !== "websocket") {
        return new Response("websocket required", { status: 426 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.handleAgent(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (!this.agentSocket) {
      return new Response("market offline (relay agent not connected)", { status: 502 });
    }
    return this.relay(req, url);
  }

  handleAgent(server) {
    server.accept();
    if (this.agentSocket) {
      try { this.agentSocket.close(1000, "replaced"); } catch (e) {}
    }
    this.agentSocket = server;
    server.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        const cb = this.pending.get(msg.id);
        if (cb) {
          this.pending.delete(msg.id);
          cb(msg);
        }
      } catch (e) {}
    });
    const drop = () => { if (this.agentSocket === server) this.agentSocket = null; };
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
  }

  async relay(req, url) {
    const id = crypto.randomUUID();
    const headers = {};
    req.headers.forEach((v, k) => { headers[k] = v; });
    const bodyBuf = req.body ? await req.arrayBuffer() : null;
    const frame = {
      id,
      method: req.method,
      path: url.pathname + url.search,
      headers,
      body: bodyBuf && bodyBuf.byteLength ? b64encode(bodyBuf) : null,
    };

    const reply = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve(null);
      }, 115000);
      this.pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      try {
        this.agentSocket.send(JSON.stringify(frame));
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(null);
      }
    });

    if (!reply) return new Response("relay timeout / agent error", { status: 504 });

    const rheaders = new Headers(reply.headers || {});
    rheaders.delete("content-length");
    rheaders.delete("transfer-encoding");
    const rbody = reply.body ? b64decode(reply.body) : null;
    return new Response(rbody, { status: reply.status || 200, headers: rheaders });
  }
}



export class SshRoom {
  // SSH bytes travel as TEXT frames with base64 payloads (binary WS frames
  // lose their payload on this network path; text frames are reliable).
  //   user -> DO:   {"t":"data","b64":"..."}
  //   DO -> agent:  {"t":"data","sid":"...","b64":"..."}
  //   agent -> DO:  {"t":"data","sid":"...","b64":"..."}
  //   DO -> user:   {"t":"data","b64":"..."}
  //   control:      {"t":"open","sid":"..."} / {"t":"close","sid":"..."}
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.agentSocket = null;
    this.users = new Map(); // sid -> user WebSocket
  }

  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === "/ssh-agent") {
      const want = "Bearer " + (this.env.RELAY_SECRET || RELAY_SECRET);
      if (req.headers.get("Authorization") !== want) {
        return new Response("unauthorized", { status: 401 });
      }
      if (req.headers.get("Upgrade") !== "websocket") {
        return new Response("websocket required", { status: 426 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.handleAgent(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname === "/ssh") {
      if (req.headers.get("Upgrade") !== "websocket") {
        return new Response("websocket required", { status: 426 });
      }
      const token = url.searchParams.get("token");
      if (!token || token !== (this.env.SSH_TOKEN || "")) {
        return new Response("forbidden", { status: 403 });
      }
      if (!this.agentSocket) {
        return new Response("ssh relay offline (agent not connected)", { status: 502 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.handleUser(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("not found", { status: 404 });
  }

  handleAgent(server) {
    server.accept();
    if (this.agentSocket) {
      try { this.agentSocket.close(1000, "replaced"); } catch (e) {}
    }
    this.agentSocket = server;
    server.addEventListener("message", (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.t === "close") {
        const u = this.users.get(msg.sid);
        if (u) {
          try { u.close(1000, "ssh closed"); } catch (e) {}
          this.users.delete(msg.sid);
        }
      } else if (msg.t === "data" && msg.sid && msg.b64) {
        const u = this.users.get(msg.sid);
        if (u) {
          try { u.send(JSON.stringify({ t: "data", b64: msg.b64 })); } catch (e) {}
        }
      }
    });
    const drop = () => {
      if (this.agentSocket === server) this.agentSocket = null;
      for (const [, u] of this.users) {
        try { u.close(1012, "agent gone"); } catch (e) {}
      }
      this.users.clear();
    };
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
  }

  handleUser(server) {
    server.accept();
    const sid = crypto.randomUUID();
    this.users.set(sid, server);
    try {
      this.agentSocket.send(JSON.stringify({ t: "open", sid }));
    } catch (e) {
      this.users.delete(sid);
      try { server.close(1011, "agent send failed"); } catch (_) {}
      return;
    }
    server.addEventListener("message", (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.t === "data" && msg.b64 && this.agentSocket) {
        try {
          this.agentSocket.send(JSON.stringify({ t: "data", sid, b64: msg.b64 }));
        } catch (e) {}
      }
    });
    const drop = () => {
      this.users.delete(sid);
      try {
        if (this.agentSocket) this.agentSocket.send(JSON.stringify({ t: "close", sid }));
      } catch (e) {}
    };
    server.addEventListener("close", drop);
    server.addEventListener("error", drop);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/ssh" || url.pathname === "/ssh-agent") {
      const id = env.SSH_RELAY.idFromName("ssh-relay");
      return env.SSH_RELAY.get(id).fetch(req);
    }
    const id = env.RELAY.idFromName("flowmusic-bridge");
    return env.RELAY.get(id).fetch(req);
  },
};
