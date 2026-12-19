/* ============================================================ MULTIPLAYER CONNECTION */
let lastSharedProjectSignature = '';
let multiplayerSyncTimer = null;
let lastCursorSentAt = 0;

function multiplayerWebSocketUrl(address) {
  const value = String(address || '').trim();
  if (/^wss?:\/\//i.test(value)) {
    const url = new URL(value);
    if (!url.pathname || url.pathname === '/') url.pathname = '/ws';
    return url.toString();
  }
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    if (!url.pathname || url.pathname === '/') url.pathname = '/ws';
    return url.toString();
  }
  const hostAndPort = value.includes(':') ? value : `${value}:8787`;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${hostAndPort}/ws`;
}

function getMultiplayerPlayerName() {
  try {
    let name = localStorage.getItem('logicBuilderPlayerName');
    if (!name) {
      name = `Player ${Math.floor(Math.random() * 9000) + 1000}`;
      localStorage.setItem('logicBuilderPlayerName', name);
    }
    return name.slice(0, 32);
  } catch (error) {
    return 'Player';
  }
}

function getSharedProjectSnapshot() {
  const shared = state.multiplayerSharedProject || {};
  return {
    name: typeof shared.name === 'string' ? shared.name : 'Shared Logic Builder Project',
    description: typeof shared.projectDescription === 'string' ? shared.projectDescription : '',
    availableGates: Array.isArray(shared.availableGates) ? shared.availableGates : [...PROJECT_GATE_KINDS],
    nodes: state.nodes,
    connections: state.connections,
    customBlocks: state.customBlocks,
    zoom: state.zoom,
  };
}

function applySharedProject(project) {
  if (!project || !Array.isArray(project.nodes) || !Array.isArray(project.connections)
    || !Array.isArray(project.customBlocks)) return false;
  state.multiplayerSharedProject = {
    name: typeof project.name === 'string' ? project.name : 'Shared Logic Builder Project',
    projectDescription: typeof project.description === 'string' ? project.description : '',
    availableGates: Array.isArray(project.availableGates) ? project.availableGates : [...PROJECT_GATE_KINDS],
  };
  state.nodes = project.nodes;
  state.connections = project.connections;
  state.customBlocks = project.customBlocks;
  state.zoom = Number.isFinite(project.zoom) ? Math.min(2.5, Math.max(0.25, project.zoom)) : 1;
  state.pendingFrom = null;
  state.editingBlockId = null;
  state.stashedNodes = [];
  state.stashedConnections = [];
  state.selectionMode = false;
  state.selectionRect = null;
  state.editorSelectionRect = null;
  state.selectedNodeIds = new Set();
  state.wireTransit = {};
  wireInternals.clear();
  lastSharedProjectSignature = JSON.stringify(getSharedProjectSnapshot());
  return true;
}

function updateSavedServer(id, updates) {
  state.multiplayerServers = state.multiplayerServers.map(server => server.id === id
    ? { ...server, ...updates }
    : server);
}

function probeSavedMultiplayerServers() {
  if (state.currentServerId) return;
  state.multiplayerServers.forEach(server => {
    if (server.probing || server.connecting) return;
    let url;
    try { url = multiplayerWebSocketUrl(server.address); } catch (error) { return; }
    const probe = new WebSocket(url);
    let receivedStatus = false;
    server.probing = true;
    const finish = updates => {
      if (!server.probing) return;
      server.probing = false;
      updateSavedServer(server.id, { probing: false, ...updates });
      notify();
    };
    const timeout = setTimeout(() => {
      if (probe.readyState === WebSocket.CONNECTING || probe.readyState === WebSocket.OPEN) probe.close();
      if (!receivedStatus) finish({ online: false, players: 0 });
    }, 2500);
    probe.addEventListener('open', () => probe.send(JSON.stringify({ type: 'status' })), { once: true });
    probe.addEventListener('message', event => {
      let message;
      try { message = JSON.parse(event.data); } catch (error) { return; }
      if (message.type !== 'status') return;
      receivedStatus = true;
      clearTimeout(timeout);
      finish({
        online: Boolean(message.open),
        players: Number.isInteger(message.players) ? message.players : 0,
        maxPlayers: Number.isInteger(message.maxPlayers) ? message.maxPlayers : 0,
        description: typeof message.description === 'string' ? message.description : server.description,
      });
      probe.close();
    });
    probe.addEventListener('error', () => {
      clearTimeout(timeout);
      finish({ online: false, players: 0 });
    }, { once: true });
    probe.addEventListener('close', () => {
      clearTimeout(timeout);
      if (!receivedStatus) finish({ online: false, players: 0 });
    }, { once: true });
  });
}

function connectToMultiplayerServer(serverId) {
  if (state.currentServerId || state.multiplayerConnectingServerId) {
    showToast('Already connected', 'Leave the current server before joining another.', 'toast-error');
    return;
  }
  const server = state.multiplayerServers.find(item => item.id === serverId);
  if (!server) return;
  let url;
  try {
    url = multiplayerWebSocketUrl(server.address);
  } catch (error) {
    showToast('Invalid server address', 'Enter a hostname or WebSocket URL such as ws://localhost:8787/ws.', 'toast-error');
    return;
  }

  state.multiplayerConnectingServerId = serverId;
  updateSavedServer(serverId, { connecting: true });
  notify();
  let socket;
  try {
    socket = new WebSocket(url);
  } catch (error) {
    state.multiplayerConnectingServerId = null;
    updateSavedServer(serverId, { online: false, connecting: false });
    notify();
    showToast('Connection failed', 'Check the server address and make sure its Node.js server is running.', 'toast-error');
    return;
  }
  state.multiplayerConnection = socket;
  let joined = false;
  let disconnectMessageShown = false;

  socket.addEventListener('open', () => {
    if (state.multiplayerConnectingServerId !== serverId) {
      socket.close();
      return;
    }
    socket.send(JSON.stringify({ type: 'join', name: getMultiplayerPlayerName() }));
  });

  socket.addEventListener('message', event => {
    let message;
    try { message = JSON.parse(event.data); } catch (error) { return; }
    if (message.type === 'error') {
      disconnectMessageShown = true;
      showToast('Server message', message.message || 'The server rejected the request.', 'toast-error');
      if (!joined) socket.close();
      return;
    }
    if (message.type === 'welcome') {
      if (state.multiplayerConnectingServerId !== serverId || !applySharedProject(message.project)) {
        socket.close();
        return;
      }
      joined = true;
      state.multiplayerConnectingServerId = null;
      state.currentServerId = serverId;
      state.currentProjectId = null;
      state.currentPuzzle = null;
      state.currentPuzzleId = null;
      state.currentPuzzleRush = null;
      state.multiplayerPlayerId = message.playerId;
      state.multiplayerIsHost = Boolean(message.host);
      state.multiplayerDescription = typeof message.description === 'string' ? message.description : 'LB Server';
      state.multiplayerMaxPlayers = Number.isInteger(message.maxPlayers) ? message.maxPlayers : 0;
      state.multiplayerPlayers = Array.isArray(message.players) ? message.players : [];
      state.multiplayerRemoteCursors = {};
      state.view = 'project';
      updateSavedServer(serverId, {
        online: true,
        connecting: false,
        description: state.multiplayerDescription,
        players: state.multiplayerPlayers.length,
        maxPlayers: state.multiplayerMaxPlayers,
      });
      notify();
      showToast('Connected', `Joined ${server.name}${state.multiplayerIsHost ? ' as host' : ''}.`);
      return;
    }
    if (message.type === 'project') {
      if (!applySharedProject(message.project)) return;
      notify();
      return;
    }
    if (message.type === 'players') {
      state.multiplayerPlayers = Array.isArray(message.players) ? message.players : [];
      const activePlayers = new Set(state.multiplayerPlayers.map(player => player.id));
      state.multiplayerRemoteCursors = Object.fromEntries(
        Object.entries(state.multiplayerRemoteCursors).filter(([id]) => activePlayers.has(id))
      );
      if (Number.isInteger(message.maxPlayers)) state.multiplayerMaxPlayers = message.maxPlayers;
      state.multiplayerIsHost = state.multiplayerPlayers.some(player => player.id === state.multiplayerPlayerId && player.host);
      updateSavedServer(serverId, {
        online: true,
        players: state.multiplayerPlayers.length,
        maxPlayers: state.multiplayerMaxPlayers,
      });
      notify();
      return;
    }
    if (message.type === 'cursor') {
      if (message.playerId === state.multiplayerPlayerId || !Number.isFinite(message.x) || !Number.isFinite(message.y)) return;
      state.multiplayerRemoteCursors[message.playerId] = {
        name: typeof message.name === 'string' ? message.name : 'Player',
        x: message.x,
        y: message.y,
      };
      notify();
      return;
    }
    if (message.type === 'server-info') {
      state.multiplayerDescription = typeof message.description === 'string' ? message.description : 'LB Server';
      state.multiplayerMaxPlayers = Number.isInteger(message.maxPlayers) ? message.maxPlayers : 0;
      if (Array.isArray(message.players)) state.multiplayerPlayers = message.players;
      updateSavedServer(serverId, {
        online: true,
        description: state.multiplayerDescription,
        players: state.multiplayerPlayers.length,
        maxPlayers: state.multiplayerMaxPlayers,
      });
      notify();
      return;
    }
    if (message.type === 'closed') {
      disconnectMessageShown = true;
      showToast('Server closed', message.message || 'The host closed this server.', 'toast-error');
      leaveMultiplayerServer();
    }
  });

  socket.addEventListener('error', () => {
    if (!joined && !disconnectMessageShown) {
      showToast('Connection failed', 'Could not reach that server. Check that it is running and that the address is correct.', 'toast-error');
    }
  });

  socket.addEventListener('close', () => {
    if (state.multiplayerConnection !== socket) return;
    state.multiplayerConnection = null;
    if (state.multiplayerConnectingServerId === serverId) state.multiplayerConnectingServerId = null;
    const wasCurrentServer = state.currentServerId === serverId;
    updateSavedServer(serverId, { online: false, connecting: false, players: 0 });
    if (wasCurrentServer) {
      state.currentServerId = null;
      state.currentProjectId = null;
      state.multiplayerSharedProject = null;
      state.multiplayerPlayerId = null;
      state.multiplayerIsHost = false;
      state.multiplayerPlayers = [];
      state.multiplayerRemoteCursors = {};
      state.view = 'multiplayer';
    }
    notify();
  });
}

function leaveMultiplayerServer({ returnToList = true } = {}) {
  const serverId = state.currentServerId || state.multiplayerConnectingServerId;
  const socket = state.multiplayerConnection;
  state.currentServerId = null;
  state.multiplayerConnectingServerId = null;
  state.multiplayerConnection = null;
  state.currentProjectId = null;
  state.multiplayerSharedProject = null;
  state.multiplayerPlayerId = null;
  state.multiplayerIsHost = false;
  state.multiplayerDescription = '';
  state.multiplayerMaxPlayers = 0;
  state.multiplayerPlayers = [];
  state.multiplayerRemoteCursors = {};
  if (serverId) updateSavedServer(serverId, { online: false, connecting: false, players: 0 });
  if (socket) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'leave' }));
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
  }
  if (returnToList) {
    state.view = 'multiplayer';
    closeAllDialogs();
    notify();
    probeSavedMultiplayerServers();
  }
}

function sendMultiplayerServerSettings(descriptionInput, maxPlayersInput) {
  const maxPlayers = Number(maxPlayersInput.value);
  if (!Number.isInteger(maxPlayers) || maxPlayers < 0 || maxPlayers > 1000) {
    showToast('Invalid player limit', 'Enter a whole number from 0 to 1000. Use 0 for unlimited.', 'toast-error');
    maxPlayersInput.focus();
    return;
  }
  const description = descriptionInput.value.trim();
  if (!description) {
    showToast('Description required', 'Enter a description for the server.', 'toast-error');
    descriptionInput.focus();
    return;
  }
  const socket = state.multiplayerConnection;
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    showToast('Server disconnected', 'Reconnect before changing server settings.', 'toast-error');
    return;
  }
  socket.send(JSON.stringify({ type: 'server-settings', description, maxPlayers }));
  showToast('Server settings sent', 'The host server will apply the changes.');
}

function confirmCloseMultiplayerServer() {
  showConfirmDialog({
    title: 'Close this server?',
    message: 'This closes the shared session for everyone connected. You will need to restart the Node.js server to host another session.',
    confirmLabel: 'Close server',
    destructive: true,
    onConfirm: () => {
      const socket = state.multiplayerConnection;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: 'close-server' }));
    },
  });
}

function sendMultiplayerCursor(clientX, clientY) {
  const socket = state.multiplayerConnection;
  if (!state.currentServerId || !socket || socket.readyState !== WebSocket.OPEN) return;
  const now = performance.now();
  if (now - lastCursorSentAt < 60) return;
  lastCursorSentAt = now;
  const viewport = document.getElementById('viewport');
  if (!viewport) return;
  const rect = viewport.getBoundingClientRect();
  if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return;
  const point = screenToWorld(clientX, clientY);
  socket.send(JSON.stringify({ type: 'cursor', x: point.x, y: point.y }));
}

function setupMultiplayerSync() {
  subscribe(() => {
    const socket = state.multiplayerConnection;
    if (!state.currentServerId || !socket || socket.readyState !== WebSocket.OPEN) return;
    if (multiplayerSyncTimer !== null) clearTimeout(multiplayerSyncTimer);
    multiplayerSyncTimer = setTimeout(() => {
      multiplayerSyncTimer = null;
      if (!state.currentServerId || socket.readyState !== WebSocket.OPEN) return;
      const project = getSharedProjectSnapshot();
      const signature = JSON.stringify(project);
      if (signature === lastSharedProjectSignature) return;
      lastSharedProjectSignature = signature;
      try {
        socket.send(JSON.stringify({ type: 'project', project }));
      } catch (error) {
        showToast('Sync failed', 'The project update could not be sent to the server.', 'toast-error');
      }
    }, 90);
  });
}