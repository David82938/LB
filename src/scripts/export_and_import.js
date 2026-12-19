/* ============================================================ EXPORT AND IMPORT */
function getExportData() {
  return {
    format: 'logic-builder',
    version: 1,
    exportedAt: new Date().toISOString(),
    nodes: state.nodes,
    connections: state.connections,
    customBlocks: state.customBlocks,
    wireDelay: state.wireDelay,
    zoom: state.zoom,
  };
}

function exportStateToJson() {
  const data = getExportData();
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `logic-builder-${date}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Project exported', 'The JSON file has been downloaded.');
}

function isValidImportedState(data) {
  return data
    && typeof data === 'object'
    && Array.isArray(data.nodes)
    && Array.isArray(data.connections)
    && Array.isArray(data.customBlocks);
}

function importStateFromJson(file) {
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!isValidImportedState(data)) {
        throw new Error('Invalid Logic Builder JSON');
      }

      wireInternals.clear();
      state.nodes = data.nodes;
      state.connections = data.connections;
      state.customBlocks = data.customBlocks;
      state.pendingFrom = null;
      state.editingBlockId = null;
      state.stashedNodes = [];
      state.stashedConnections = [];
      state.selectionMode = false;
      state.selectionRect = null;
      state.wireTransit = {};
      document.body.style.cursor = '';

      if (Number.isFinite(data.wireDelay)) {
        state.wireDelay = Math.max(0, Math.min(1000, Math.round(data.wireDelay)));
      }
      if (Number.isFinite(data.zoom)) {
        state.zoom = Math.max(0.25, Math.min(2.5, data.zoom));
      }
      notify();
      showToast('Project imported', `${data.nodes.length} blocks and ${data.connections.length} wires loaded.`);
    } catch (error) {
      showToast('Import failed', 'Choose a valid Logic Builder JSON file.', 'toast-error');
    }
  };
  reader.onerror = () => {
    showToast('Import failed', 'The selected file could not be read.', 'toast-error');
  };
  reader.readAsText(file);
}

function chooseImportJsonFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    importStateFromJson(input.files && input.files[0]);
  });
  document.body.appendChild(input);
  input.click();
  input.remove();
}

function downloadGameHtml() {
  const documentCopy = document.documentElement.cloneNode(true);
  const dialogRoot = documentCopy.querySelector('#dialogRoot');
  const toastRoot = documentCopy.querySelector('#toastRoot');
  if (dialogRoot) dialogRoot.innerHTML = '';
  if (toastRoot) toastRoot.innerHTML = '';
  const html = `<!DOCTYPE html>\n${documentCopy.outerHTML}`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'logic-builder-3.0.html';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Game downloaded', 'Logic Builder was saved as an HTML file.');
}

function getAllGameData() {
  if (state.currentProjectId) saveCurrentProject();
  if (state.currentPuzzleId && state.view === 'puzzle') savePuzzleCanvas();
  if (state.view === 'sandbox') saveStateToLocalStorage();
  persistMultiplayerServers();

  const storage = {};
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key && key.startsWith('logicBuilder')) storage[key] = localStorage.getItem(key);
  }
  return {
    format: 'logic-builder-game-data',
    version: 1,
    exportedAt: new Date().toISOString(),
    storage,
  };
}

function exportAllGameData() {
  try {
    const json = JSON.stringify(getAllGameData(), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `logic-builder-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Game data exported', 'All saved Logic Builder data was downloaded.');
  } catch (error) {
    showToast('Export failed', 'Game data could not be exported from local storage.', 'toast-error');
  }
}

function chooseGameDataImportFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (file) importAllGameData(file);
    input.remove();
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.appendChild(input);
  input.click();
}

function importAllGameData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(String(reader.result));
      if (!data || data.format !== 'logic-builder-game-data' || data.version !== 1
        || !data.storage || typeof data.storage !== 'object' || Array.isArray(data.storage)
        || Object.entries(data.storage).some(([key, value]) =>
          !key.startsWith('logicBuilder') || typeof value !== 'string')) {
        throw new Error('Invalid game data backup');
      }
    } catch (error) {
      showToast('Import failed', 'Choose a valid Logic Builder game-data backup.', 'toast-error');
      return;
    }

    showConfirmDialog({
      title: 'Import game data?',
      message: 'Importing this backup replaces all Logic Builder data currently saved in this browser.',
      confirmLabel: 'Import and replace',
      onConfirm: () => {
        const previous = {};
        try {
          for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (key && key.startsWith('logicBuilder')) previous[key] = localStorage.getItem(key);
          }
          Object.keys(previous).forEach(key => localStorage.removeItem(key));
          Object.entries(data.storage).forEach(([key, value]) => localStorage.setItem(key, value));
          location.reload();
        } catch (error) {
          try {
            for (let index = localStorage.length - 1; index >= 0; index--) {
              const key = localStorage.key(index);
              if (key && key.startsWith('logicBuilder')) localStorage.removeItem(key);
            }
            Object.entries(previous).forEach(([key, value]) => {
              if (value !== null) localStorage.setItem(key, value);
            });
          } catch (restoreError) {}
          showToast('Import failed', 'Game data could not be restored to local storage.', 'toast-error');
        }
      },
    });
  };
  reader.onerror = () => showToast('Import failed', 'The selected backup could not be read.', 'toast-error');
  reader.readAsText(file);
}

function resetAllGameData() {
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key && key.startsWith('logicBuilder')) keys.push(key);
    }
    keys.forEach(key => localStorage.removeItem(key));
    location.reload();
  } catch (error) {
    showToast('Reset failed', 'Saved game data could not be removed from local storage.', 'toast-error');
  }
}
