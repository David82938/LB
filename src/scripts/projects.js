/* ============================================================ PROJECTS */
const PROJECTS_STORAGE_KEY = 'logicBuilderProjects';
const MULTIPLAYER_SERVERS_STORAGE_KEY = 'logicBuilderServers';
const PROJECT_GATE_KINDS = ['AND', 'NAND', 'NOR', 'OR', 'XOR', 'XNOR', 'NOT'];

function loadMultiplayerServers() {
  let raw;
  try {
    raw = localStorage.getItem(MULTIPLAYER_SERVERS_STORAGE_KEY);
  } catch (error) {
    showToast('Servers unavailable', 'Local storage could not be accessed.', 'toast-error');
    return;
  }
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) throw new Error('Invalid server list');
    state.multiplayerServers = saved.filter(server =>
      server && typeof server.id === 'string'
      && typeof server.name === 'string'
      && typeof server.address === 'string'
    ).map(server => ({
      id: server.id,
      name: server.name,
      address: server.address,
      description: typeof server.description === 'string' ? server.description : 'LB Server',
      online: false,
      connecting: false,
      players: 0,
      maxPlayers: Number.isInteger(server.maxPlayers) ? server.maxPlayers : 0,
    }));
    if (state.multiplayerServers.length !== saved.length) {
      showToast('Some servers could not be loaded', 'Invalid server entries were skipped.', 'toast-error');
    }
  } catch (error) {
    showToast('Server list invalid', 'Saved servers could not be loaded.', 'toast-error');
  }
}

function persistMultiplayerServers() {
  try {
    localStorage.setItem(MULTIPLAYER_SERVERS_STORAGE_KEY, JSON.stringify(state.multiplayerServers));
    return true;
  } catch (error) {
    showToast('Servers save failed', 'Your server list could not be saved to local storage.', 'toast-error');
    return false;
  }
}

function exportMultiplayerServers() {
  const data = { format: 'logic-builder-server-list', version: 1, servers: state.multiplayerServers };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `logic-builder-servers-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Server list exported', 'Your server list was downloaded.');
}

function importMultiplayerServers(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let imported;
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || data.format !== 'logic-builder-server-list' || data.version !== 1 || !Array.isArray(data.servers)
        || data.servers.some(server => !server || typeof server.name !== 'string' || typeof server.address !== 'string')) {
        throw new Error('Invalid server list');
      }
      imported = data.servers.map(server => ({
        id: uid('server'),
        name: server.name,
        address: server.address,
        online: false,
        players: 0,
        maxPlayers: 0,
      }));
    } catch (error) {
      showToast('Import failed', 'Choose a valid Logic Builder server-list file.', 'toast-error');
      return;
    }
    state.multiplayerServers = imported;
    persistMultiplayerServers();
    notify();
    probeSavedMultiplayerServers();
    showToast('Server list imported', `${imported.length} servers loaded.`);
  };
  reader.onerror = () => showToast('Import failed', 'The selected server list could not be read.', 'toast-error');
  reader.readAsText(file);
}

function chooseMultiplayerServersImportFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    importMultiplayerServers(input.files && input.files[0]);
    input.remove();
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.appendChild(input);
  input.click();
}

function clearMultiplayerServers() {
  state.multiplayerServers = [];
  persistMultiplayerServers();
  notify();
  showToast('Server list cleared', 'All saved servers were removed.');
}

function showServerListSettingsDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category">
      <h3>Server list</h3>
      <p>Export, import, or clear your saved server list.</p>
      <div class="puzzle-settings-actions">
        <button class="btn btn-sm" id="exportServerListBtn" type="button">Export list</button>
        <button class="btn btn-sm" id="importServerListBtn" type="button">Import list</button>
        <button class="btn btn-sm btn-destructive" id="clearServerListBtn" type="button">Clear list</button>
      </div>
    </section>
  `;
  const dlg = showDialog({ title: 'Server list settings', body, maxWidth: 'medium' });
  body.querySelector('#exportServerListBtn').onclick = exportMultiplayerServers;
  body.querySelector('#importServerListBtn').onclick = () => {
    dlg.close();
    chooseMultiplayerServersImportFile();
  };
  body.querySelector('#clearServerListBtn').onclick = () => {
    dlg.close();
    showConfirmDialog({
      title: 'Clear server list?',
      message: 'This permanently removes all saved servers from this browser.',
      confirmLabel: 'Clear list',
      destructive: true,
      onConfirm: clearMultiplayerServers,
    });
  };
}

function getCurrentProject() {
  if (state.currentServerId && state.multiplayerSharedProject) return state.multiplayerSharedProject;
  return state.projects.find(project => project.id === state.currentProjectId) || null;
}

function formatProjectLastModified(timestamp) {
  const date = new Date(Number.isFinite(timestamp) ? timestamp : Date.now());
  return date.toLocaleString();
}

function persistProjects() {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(state.projects));
    return true;
  } catch (error) {
    showToast('Projects save failed', 'Your projects could not be saved to local storage.', 'toast-error');
    return false;
  }
}

function loadProjects() {
  let raw;
  try {
    raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
  } catch (error) {
    showToast('Projects unavailable', 'Local storage could not be accessed.', 'toast-error');
    return;
  }
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) throw new Error('Invalid projects save');
    state.projects = saved.filter(project =>
      project
      && typeof project.id === 'string'
      && typeof project.name === 'string'
      && Array.isArray(project.availableGates)
      && Array.isArray(project.nodes)
      && Array.isArray(project.connections)
      && Array.isArray(project.customBlocks)
    ).map(project => ({
      ...project,
      description: typeof project.description === 'string' ? project.description : '',
      availableGates: project.availableGates.filter(kind => PROJECT_GATE_KINDS.includes(kind)),
      zoom: Number.isFinite(project.zoom) ? project.zoom : 1,
      lastModified: Number.isFinite(project.lastModified)
        ? project.lastModified
        : Number.isFinite(project.createdAt) ? project.createdAt : Date.now(),
    }));
    if (state.projects.length !== saved.length) {
      showToast('Some projects could not be loaded', 'Invalid project entries were skipped.', 'toast-error');
    }
  } catch (error) {
    showToast('Projects save invalid', 'Saved projects could not be loaded.', 'toast-error');
  }
}

function saveCurrentProject() {
  if (state.currentServerId) return;
  const project = getCurrentProject();
  if (!project) return;
  const changed = project.nodes !== state.nodes
    || project.connections !== state.connections
    || project.customBlocks !== state.customBlocks
    || project.zoom !== state.zoom;
  if (!changed) return;
  state.projects = state.projects.map(item => item.id === project.id ? {
    ...item,
    nodes: state.nodes,
    connections: state.connections,
    customBlocks: state.customBlocks,
    zoom: state.zoom,
    lastModified: Date.now(),
  } : item);
  persistProjects();
}

function showProjectsMenu() {
  if (state.currentServerId) {
    leaveMultiplayerServer();
    return;
  }
  if (state.currentPuzzle) leavePuzzle(false);
  if (state.currentProjectId) saveCurrentProject();
  state.currentProjectId = null;
  state.view = 'projects';
  closeAllDialogs();
  notify();
}

function openProject(id) {
  if (state.currentServerId) leaveMultiplayerServer({ returnToList: false });
  const project = state.projects.find(item => item.id === id);
  if (!project) {
    showToast('Project unavailable', 'This project could not be found.', 'toast-error');
    return;
  }
  state.currentProjectId = id;
  state.currentPuzzle = null;
  state.currentPuzzleId = null;
  state.nodes = project.nodes;
  state.connections = project.connections;
  state.customBlocks = project.customBlocks;
  state.zoom = project.zoom;
  state.pendingFrom = null;
  state.editingBlockId = null;
  state.stashedNodes = [];
  state.stashedConnections = [];
  state.selectionMode = false;
  state.selectionRect = null;
  state.wireTransit = {};
  wireInternals.clear();
  state.view = 'project';
  notify();
}

function showCreateProjectDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="form-group">
      <label class="form-label" for="projectNameInput">Project name</label>
      <input class="form-input" id="projectNameInput" maxlength="80" placeholder="My project">
    </div>
    <div class="form-group">
      <label class="form-label" for="projectDescriptionInput">Description</label>
      <textarea class="form-input project-description-input" id="projectDescriptionInput" maxlength="500" placeholder="What are you building?"></textarea>
    </div>
    <div class="form-group">
      <label class="form-label" for="projectGatePreset">Starting gates</label>
      <select class="form-input" id="projectGatePreset">
        <option value="basic">Basic (AND, NOT)</option>
        <option value="common">Common (AND, OR, NOT)</option>
        <option value="nand">NAND gate only</option>
        <option value="all">All seven gates</option>
        <option value="custom">Custom</option>
      </select>
    </div>
    <div class="project-gate-options hidden" id="projectGateOptions"></div>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="createProjectCancel">Cancel</button>
      <button class="btn btn-primary" id="createProjectConfirm">Create project</button>
    </div>
  `;
  const dlg = showDialog({ title: 'New project', body, maxWidth: 'medium' });
  const preset = body.querySelector('#projectGatePreset');
  const customOptions = body.querySelector('#projectGateOptions');
  customOptions.innerHTML = PROJECT_GATE_KINDS.map(kind =>
    `<label><input type="checkbox" value="${kind}" ${['AND', 'NOT'].includes(kind) ? 'checked' : ''}> ${kind}</label>`
  ).join('');
  const updateGateSelection = () => {
    customOptions.classList.toggle('hidden', preset.value !== 'custom');
  };
  preset.addEventListener('change', updateGateSelection);
  updateGateSelection();
  body.querySelector('#createProjectCancel').onclick = () => dlg.close();
  body.querySelector('#createProjectConfirm').onclick = () => {
    const name = body.querySelector('#projectNameInput').value.trim();
    if (!name) {
      showToast('Project name required', 'Enter a name for your project.', 'toast-error');
      body.querySelector('#projectNameInput').focus();
      return;
    }
    const presets = {
      basic: ['AND', 'NOT'],
      common: ['AND', 'OR', 'NOT'],
      nand: ['NAND'],
      all: PROJECT_GATE_KINDS,
    };
    const availableGates = preset.value === 'custom'
      ? Array.from(customOptions.querySelectorAll('input:checked')).map(input => input.value)
      : presets[preset.value];
    if (availableGates.length === 0) {
      showToast('Choose a starting gate', 'Select at least one gate for this project.', 'toast-error');
      return;
    }
    const now = Date.now();
    const project = {
      id: uid('project'),
      name,
      description: body.querySelector('#projectDescriptionInput').value.trim(),
      availableGates,
      nodes: [],
      connections: [],
      customBlocks: [],
      zoom: 1,
      createdAt: now,
      lastModified: now,
    };
    state.projects = [...state.projects, project];
    persistProjects();
    dlg.close();
    openProject(project.id);
  };
  setTimeout(() => body.querySelector('#projectNameInput').focus(), 0);
}

function showAddServerDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="form-group">
      <label class="form-label" for="serverNameInput">Name</label>
      <input class="form-input" id="serverNameInput" maxlength="80" placeholder="My server">
    </div>
    <div class="form-group">
      <label class="form-label" for="serverAddressInput">Server address</label>
      <input class="form-input" id="serverAddressInput" maxlength="255" placeholder="127.0.0.1:8787 or ws://host:8787/ws">
    </div>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="addServerCancel" type="button">Cancel</button>
      <button class="btn btn-primary" id="addServerConfirm" type="button">Add server</button>
    </div>
  `;
  const dlg = showDialog({ title: 'Add server', body, maxWidth: 'medium' });
  const nameInput = body.querySelector('#serverNameInput');
  const addressInput = body.querySelector('#serverAddressInput');
  body.querySelector('#addServerCancel').onclick = () => dlg.close();
  body.querySelector('#addServerConfirm').onclick = () => {
    const name = nameInput.value.trim();
    const address = addressInput.value.trim();
    if (!name || !address) {
      showToast('Name and address required', 'Enter both a name and a server address.', 'toast-error');
      (!name ? nameInput : addressInput).focus();
      return;
    }
    state.multiplayerServers = [...state.multiplayerServers, {
      id: uid('server'),
      name,
      address,
      online: false,
      description: 'LB Server',
      connecting: false,
      players: 0,
      maxPlayers: 0,
    }];
    persistMultiplayerServers();
    dlg.close();
    notify();
    probeSavedMultiplayerServers();
  };
  setTimeout(() => nameInput.focus(), 0);
}

function showServerInfoDialog(serverId) {
  const server = state.multiplayerServers.find(item => item.id === serverId);
  if (!server) return;
  const body = document.createElement('div');
  const statusText = server.online
    ? `Online - ${Number(server.players) || 0}/${Number(server.maxPlayers) > 0 ? server.maxPlayers : '∞'}`
    : 'Offline';
  body.innerHTML = `
    <section class="server-info-section">
      <h3>List</h3>
      <div class="form-group">
        <label class="form-label" for="serverInfoName">Name</label>
        <input class="form-input" id="serverInfoName" maxlength="80" value="${escapeHtml(server.name)}">
      </div>
      <div class="form-group">
        <label class="form-label" for="serverInfoAddress">Server address</label>
        <input class="form-input" id="serverInfoAddress" maxlength="255" value="${escapeHtml(server.address)}">
      </div>
    </section>
    <section class="server-info-section">
      <h3>Server</h3>
      <div class="server-info-subsection">
        <div class="server-info-label">Status</div>
        <div class="server-info-value ${server.online ? 'server-status-online' : 'server-status-offline'}">${escapeHtml(server.connecting ? 'Connecting...' : statusText)}</div>
      </div>
      <div class="server-info-subsection">
        <div class="server-info-label">Description</div>
        <div class="server-info-description">${escapeHtml(server.description || 'LB Server')}</div>
      </div>
    </section>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="serverInfoCancel" type="button">Cancel</button>
      <button class="btn btn-primary" id="serverInfoSave" type="button">Save changes</button>
    </div>
  `;
  const dlg = showDialog({ title: 'Server info', body, maxWidth: 'medium' });
  const nameInput = body.querySelector('#serverInfoName');
  const addressInput = body.querySelector('#serverInfoAddress');
  body.querySelector('#serverInfoCancel').onclick = () => dlg.close();
  body.querySelector('#serverInfoSave').onclick = () => {
    const name = nameInput.value.trim();
    const address = addressInput.value.trim();
    if (!name || !address) {
      showToast('Name and address required', 'Enter both a name and a server address.', 'toast-error');
      (!name ? nameInput : addressInput).focus();
      return;
    }
    state.multiplayerServers = state.multiplayerServers.map(item => item.id === serverId
      ? { ...item, name, address }
      : item);
    persistMultiplayerServers();
    dlg.close();
    notify();
  };
}

function saveCurrentProjectDetails(nameInput, descriptionInput) {
  const project = getCurrentProject();
  if (!project) return false;
  const name = nameInput.value.trim();
  if (!name) {
    showToast('Project name required', 'Enter a name for your project.', 'toast-error');
    nameInput.focus();
    return false;
  }
  const previousProjects = state.projects;
  state.projects = state.projects.map(item => item.id === project.id ? {
    ...item,
    name,
    description: descriptionInput.value.trim(),
    lastModified: Date.now(),
  } : item);
  if (!persistProjects()) {
    state.projects = previousProjects;
    nameInput.value = project.name;
    descriptionInput.value = project.description;
    return false;
  }
  notify();
  showToast('Project saved', 'Project information was updated.');
  return true;
}

function isValidImportedProject(project) {
  return project
    && typeof project === 'object'
    && typeof project.id === 'string'
    && project.id.trim()
    && typeof project.name === 'string'
    && project.name.trim()
    && typeof project.description === 'string'
    && Array.isArray(project.availableGates)
    && project.availableGates.every(kind => PROJECT_GATE_KINDS.includes(kind))
    && Array.isArray(project.nodes)
    && Array.isArray(project.connections)
    && Array.isArray(project.customBlocks);
}

function importProjectsFromJson(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(String(reader.result));
    } catch (error) {
      showToast('Import failed', 'Choose a valid Logic Builder projects JSON file.', 'toast-error');
      return;
    }
    if (!data
      || data.format !== 'logic-builder-projects'
      || data.version !== 1
      || !Array.isArray(data.projects)
      || !data.projects.every(isValidImportedProject)) {
      showToast('Import failed', 'Choose a valid Logic Builder projects JSON file.', 'toast-error');
      return;
    }

    const importedProjects = data.projects.map(project => {
      const importedAt = Date.now();
      return {
        ...project,
        availableGates: [...new Set(project.availableGates)],
        zoom: Number.isFinite(project.zoom) ? Math.max(0.25, Math.min(2.5, project.zoom)) : 1,
        createdAt: Number.isFinite(project.createdAt) ? project.createdAt : importedAt,
        lastModified: Number.isFinite(project.lastModified) ? project.lastModified : importedAt,
      };
    });
    showProjectImportOptions(importedProjects);
  };
  reader.onerror = () => {
    showToast('Import failed', 'The selected projects file could not be read.', 'toast-error');
  };
  reader.readAsText(file);
}

function showProjectImportOptions(importedProjects) {
  const body = document.createElement('div');
  body.innerHTML = `
    <p>Projects with IDs that already exist locally will be kept unless you choose to overwrite them.</p>
    <label class="puzzle-save-option">
      <input id="overwriteImportedProjects" type="checkbox">
      Overwrite existing projects with matching IDs
    </label>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="cancelProjectImport">Cancel</button>
      <button class="btn btn-primary" id="confirmProjectImport">Import projects</button>
    </div>
  `;
  const dlg = showDialog({ title: 'Import projects', body, maxWidth: 'medium' });
  body.querySelector('#cancelProjectImport').onclick = () => dlg.close();
  body.querySelector('#confirmProjectImport').onclick = () => {
    const overwriteMatching = body.querySelector('#overwriteImportedProjects').checked;
    dlg.close();
    applyImportedProjects(importedProjects, overwriteMatching);
  };
}

function applyImportedProjects(importedProjects, overwriteMatching) {
  const uniqueProjects = new Map(importedProjects.map(project => [project.id, project]));
  const nextProjects = [...state.projects];
  const projectIndexes = new Map(nextProjects.map((project, index) => [project.id, index]));
  let added = 0;
  let overwritten = 0;
  let skipped = 0;

  uniqueProjects.forEach(project => {
    if (projectIndexes.has(project.id)) {
      if (overwriteMatching) {
        nextProjects[projectIndexes.get(project.id)] = project;
        overwritten += 1;
      } else {
        skipped += 1;
      }
      return;
    }
    projectIndexes.set(project.id, nextProjects.length);
    nextProjects.push(project);
    added += 1;
  });

  const previousProjects = state.projects;
  state.projects = nextProjects;
  if (!persistProjects()) {
    state.projects = previousProjects;
    return;
  }
  notify();
  if (added === 0 && overwritten === 0) {
    showToast('No projects imported', `${skipped} matching project(s) were kept unchanged.`);
    return;
  }
  showToast('Projects imported', `${added} added, ${overwritten} overwritten, ${skipped} matching project(s) kept unchanged.`);
}

function chooseProjectImportFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    importProjectsFromJson(input.files && input.files[0]);
  });
  document.body.appendChild(input);
  input.click();
  input.remove();
}

function deleteCurrentProject() {
  const project = getCurrentProject();
  if (!project) return;
  state.projects = state.projects.filter(item => item.id !== project.id);
  persistProjects();
  state.currentProjectId = null;
  state.nodes = [];
  state.connections = [];
  state.customBlocks = [];
  state.view = 'projects';
  wireInternals.clear();
  state.wireTransit = {};
  notify();
}

function deleteAllProjects() {
  state.projects = [];
  persistProjects();
  if (state.currentProjectId) {
    state.currentProjectId = null;
    state.nodes = [];
    state.connections = [];
    state.customBlocks = [];
    state.view = 'projects';
  }
  notify();
}

function exportAllProjects() {
  const data = {
    format: 'logic-builder-projects',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: state.projects,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `logic-builder-projects-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Projects exported', `${state.projects.length} project(s) saved to one JSON file.`);
}

function exportCurrentProject() {
  const project = getCurrentProject();
  if (!project) return;
  const exportedProject = {
    ...project,
    name: project.name,
    description: project.description,
    nodes: state.nodes,
    connections: state.connections,
    customBlocks: state.customBlocks,
    zoom: state.zoom,
    lastModified: Date.now(),
  };
  const data = {
    format: 'logic-builder-projects',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: [exportedProject],
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = (exportedProject.name || 'project')
    .trim()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'project';
  link.href = url;
  link.download = `logic-builder-project-${safeName}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Project exported', `${exportedProject.name} saved to one JSON file.`);
}
