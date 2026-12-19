'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number.parseInt(process.env.PORT || '8787', 10);
const MAX_MESSAGE_BYTES = 2 * 1024 * 1024;
const DATA_FILE = path.join(__dirname, 'server-state.json');
const GATE_KINDS = new Set(['AND', 'NAND', 'NOR', 'OR', 'XOR', 'XNOR', 'NOT']);

function emptyProject() {
  return {
    name: 'Shared Logic Builder Project',
    description: 'A project shared by everyone on this server.',
    availableGates: ['AND', 'NAND', 'NOR', 'OR', 'XOR', 'XNOR', 'NOT'],
    nodes: [],
    connections: [],
    customBlocks: [],
    zoom: 1,
  };
}

function readSavedRoom() {
  try {
    const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return {
      project: normalizeProject(saved.project),
      description: typeof saved.description === 'string' ? saved.description.slice(0, 240) : 'LB Server',
      maxPlayers: validPlayerLimit(saved.maxPlayers) ? saved.maxPlayers : 0,
    };
  } catch (error) {
    return { project: emptyProject(), description: 'LB Server', maxPlayers: 0 };
  }
}

function normalizeProject(value) {
  if (!value || typeof value !== 'object'
    || !Array.isArray(value.nodes) || value.nodes.length > 20000
    || !Array.isArray(value.connections) || value.connections.length > 40000
    || !Array.isArray(value.customBlocks) || value.customBlocks.length > 5000) {
    throw new Error('Invalid shared project data');
  }
  return {
    name: typeof value.name === 'string' ? value.name.slice(0, 80) : 'Shared Logic Builder Project',
    description: typeof value.description === 'string' ? value.description.slice(0, 500) : '',
    availableGates: Array.isArray(value.availableGates)
      ? [...new Set(value.availableGates.filter(kind => GATE_KINDS.has(kind)))].slice(0, 7)
      : [...GATE_KINDS],
    nodes: value.nodes,
    connections: value.connections,
    customBlocks: value.customBlocks,
    zoom: Number.isFinite(value.zoom) ? Math.min(2.5, Math.max(0.25, value.zoom)) : 1,
  };
}

function validPlayerLimit(value) {
  return Number.isInteger(value) && value >= 0 && value <= 1000;
}

const savedRoom = readSavedRoom();
const room = {
  open: true,
  project: savedRoom.project,
  description: savedRoom.description,
  maxPlayers: savedRoom.maxPlayers,
  hostId: null,
  clients: new Map(),
};

function persistRoom() {
  const contents = JSON.stringify({
    project: room.project,
    description: room.description,
    maxPlayers: room.maxPlayers,
  }, null, 2);
  const temporary = `${DATA_FILE}.tmp`;
  fs.writeFileSync(temporary, contents, { mode: 0o600 });
  fs.renameSync(temporary, DATA_FILE);
}

function send(socket, message) {
  if (socket.readyState !== WebSocket.OPEN) return;
  const serialized = JSON.stringify(message);
  if (Buffer.byteLength(serialized) > MAX_MESSAGE_BYTES) return;
  socket.send(serialized);
}

function playerList() {
  return [...room.clients.values()].map(client => ({
    id: client.id,
    name: client.name,
    host: client.id === room.hostId,
    cursor: client.cursor,
  }));
}

function broadcast(message, exceptSocket = null) {
  for (const socket of room.clients.keys()) {
    if (socket !== exceptSocket) send(socket, message);
  }
}

function broadcastPlayers() {
  broadcast({ type: 'players', players: playerList(), maxPlayers: room.maxPlayers });
}

function updateHost() {
  if (room.hostId && [...room.clients.values()].some(client => client.id === room.hostId)) return;
  room.hostId = room.clients.size ? room.clients.values().next().value.id : null;
  broadcastPlayers();
}

function handleMessage(socket, raw) {
  let message;
  try {
    message = JSON.parse(raw.toString());
  } catch (error) {
    send(socket, { type: 'error', message: 'Message must be valid JSON.' });
    return;
  }
  if (!message || typeof message !== 'object' || typeof message.type !== 'string') return;

  if (!socket.clientId) {
    if (message.type === 'status') {
      send(socket, {
        type: 'status',
        open: room.open,
        players: room.clients.size,
        maxPlayers: room.maxPlayers,
        description: room.description,
      });
      socket.close(1000, 'Status checked');
      return;
    }
    if (message.type !== 'join') {
      send(socket, { type: 'error', message: 'Join the server before sending other messages.' });
      return;
    }
    if (!room.open) {
      send(socket, { type: 'error', message: 'This server is closed.' });
      socket.close(4001, 'Server closed');
      return;
    }
    if (room.maxPlayers > 0 && room.clients.size >= room.maxPlayers) {
      send(socket, { type: 'error', message: 'This server is full.' });
      socket.close(4002, 'Server full');
      return;
    }
    socket.clientId = randomUUID();
    const name = typeof message.name === 'string' ? message.name.trim().slice(0, 32) : '';
    room.clients.set(socket, { id: socket.clientId, name: name || `Player ${room.clients.size + 1}`, cursor: null });
    if (!room.hostId) room.hostId = socket.clientId;
    send(socket, {
      type: 'welcome',
      playerId: socket.clientId,
      host: socket.clientId === room.hostId,
      project: room.project,
      description: room.description,
      maxPlayers: room.maxPlayers,
      players: playerList(),
    });
    broadcastPlayers();
    return;
  }

  const client = room.clients.get(socket);
  if (!client) return;
  if (message.type === 'project') {
    try {
      room.project = normalizeProject(message.project);
      persistRoom();
      broadcast({ type: 'project', project: room.project }, socket);
    } catch (error) {
      send(socket, { type: 'error', message: 'Project update was invalid or too large.' });
    }
    return;
  }
  if (message.type === 'cursor') {
    const x = Number(message.x);
    const y = Number(message.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 50000 || Math.abs(y) > 50000) return;
    client.cursor = { x, y };
    broadcast({ type: 'cursor', playerId: client.id, name: client.name, x, y }, socket);
    return;
  }
  if (message.type === 'server-settings') {
    if (client.id !== room.hostId) {
      send(socket, { type: 'error', message: 'Only the current host can change server settings.' });
      return;
    }
    const description = typeof message.description === 'string' ? message.description.trim().slice(0, 240) : '';
    const maxPlayers = Number(message.maxPlayers);
    if (!validPlayerLimit(maxPlayers)) {
      send(socket, { type: 'error', message: 'Max players must be a whole number from 0 to 1000.' });
      return;
    }
    room.description = description || 'LB Server';
    room.maxPlayers = maxPlayers;
    persistRoom();
    broadcast({ type: 'server-info', description: room.description, maxPlayers: room.maxPlayers, players: playerList() });
    return;
  }
  if (message.type === 'close-server') {
    if (client.id !== room.hostId) {
      send(socket, { type: 'error', message: 'Only the current host can close this server.' });
      return;
    }
    room.open = false;
    broadcast({ type: 'closed', message: 'The host closed this server.' });
    for (const peer of room.clients.keys()) peer.close(4001, 'Server closed by host');
  }
}

const httpServer = http.createServer((request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify({
      name: 'Logic Builder Server',
      open: room.open,
      players: room.clients.size,
      maxPlayers: room.maxPlayers,
      description: room.description,
    }));
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  response.end('Logic Builder multiplayer endpoint. Use /ws for WebSocket connections.\n');
});

const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false });
httpServer.on('upgrade', (request, socket, head) => {
  if (request.url !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  webSocketServer.handleUpgrade(request, socket, head, clientSocket => {
    webSocketServer.emit('connection', clientSocket, request);
  });
});

webSocketServer.on('connection', socket => {
  socket.on('message', raw => handleMessage(socket, raw));
  socket.on('error', error => console.error('Client socket error:', error.message));
  socket.on('close', () => {
    if (!socket.clientId) return;
    room.clients.delete(socket);
    updateHost();
    broadcastPlayers();
  });
});

httpServer.listen(PORT, HOST, () => {
  console.log(`Logic Builder server listening on ws://<this-computer-ip>:${PORT}/ws`);
  console.log(`Local health check: http://127.0.0.1:${PORT}/health`);
  console.log('Only share this server address with people you trust.');
});

function shutDown() {
  for (const socket of room.clients.keys()) socket.close(1001, 'Server shutting down');
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 3000).unref();
}

process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);