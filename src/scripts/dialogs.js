/* ============================================================ DIALOGS */
function closeAllDialogs() {
  document.getElementById('dialogRoot').innerHTML = '';
}

function showDialog({ title, body, maxWidth, dismissible = true }) {
  const root = document.getElementById('dialogRoot');
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  const panel = document.createElement('div');
  panel.className = 'dialog-panel' + (maxWidth === 'small' ? ' small' : maxWidth === 'medium' ? ' medium' : '');
  panel.innerHTML = `
    <div class="dialog-header">
      <h2>${escapeHtml(title)}</h2>
      ${dismissible ? `<button class="dialog-close" type="button" aria-label="Close dialog">${ICONS.x}</button>` : ''}
    </div>
    <div class="dialog-body"></div>
  `;
  overlay.appendChild(panel);
  root.appendChild(overlay);
  const bodyEl = panel.querySelector('.dialog-body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof HTMLElement) bodyEl.appendChild(body);
  const closeBtn = panel.querySelector('.dialog-close');
  let escHandler = null;
  const close = () => {
    overlay.remove();
    if (escHandler) document.removeEventListener('keydown', escHandler);
  };
  if (dismissible) {
    closeBtn.onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    escHandler = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', escHandler);
  }
  return { close, bodyEl, panel };
}

function showConfirmDialog({ title, message, confirmLabel, cancelLabel, destructive, onConfirm, onCancel }) {
  const body = document.createElement('div');
  body.innerHTML = `<p>${escapeHtml(message)}</p><div class="dialog-actions"></div>`;
  const actions = body.querySelector('.dialog-actions');
  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'btn btn-sm';
  cancelBtn.textContent = cancelLabel || 'Cancel';
  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'btn btn-sm ' + (destructive ? 'btn-destructive' : 'btn-primary');
  confirmBtn.textContent = confirmLabel || 'Confirm';
  actions.appendChild(cancelBtn);
  actions.appendChild(confirmBtn);
  const dlg = showDialog({ title, body, maxWidth: 'small' });
  cancelBtn.onclick = () => { dlg.close(); if (onCancel) onCancel(); };
  confirmBtn.onclick = () => { dlg.close(); if (onConfirm) onConfirm(); };
  return dlg;
}

function showMainMenuInfoDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category">
      <h3>Version</h3>
      <p><strong>Logic Builder 3.0</strong></p>
      <p>The third major version of Logic Builder. It features a new online multiplayer game mode, servers and a brand new main menu.</p>
    </section>
    <section class="puzzle-settings-category">
      <h3>Game</h3>
      <p>Download a standalone copy of Logic Builder as an HTML file.</p>
      <button class="btn btn-sm" id="downloadGameHtmlBtn" type="button">Download game</button>
    </section>
  `;
  const dialog = showDialog({ title: 'About Logic Builder', body, maxWidth: 'medium' });
  body.querySelector('#downloadGameHtmlBtn').onclick = downloadGameHtml;
}

function showMainMenuSettingsDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category">
      <h3>Game save</h3>
      <p>Export or restore all saved Logic Builder game data, including projects, servers, puzzles, and progress.</p>
      <div class="puzzle-settings-actions">
        <button class="btn btn-sm" id="exportGameDataBtn" type="button">Export all game data</button>
        <button class="btn btn-sm" id="importGameDataBtn" type="button">Import game data</button>
      </div>
    </section>
    <section class="puzzle-settings-category dangerous">
      <h3>Dangerous</h3>
      <p>Remove all saved game data from this browser. This cannot be undone.</p>
      <button class="btn btn-sm btn-destructive" id="resetGameDataBtn" type="button">Reset game</button>
    </section>
    <section class="puzzle-settings-category">
      <h3>Mods</h3>
      <p>Upload a JavaScript mod file to run it in this game.</p>
      <button class="btn btn-sm" id="uploadModBtn" type="button">Upload mod (.js)</button>
    </section>
  `;
  const dialog = showDialog({ title: 'Settings', body, maxWidth: 'medium' });
  body.querySelector('#exportGameDataBtn').onclick = exportAllGameData;
  body.querySelector('#importGameDataBtn').onclick = () => {
    dialog.close();
    chooseGameDataImportFile();
  };
  body.querySelector('#resetGameDataBtn').onclick = () => {
    dialog.close();
    showConfirmDialog({
      title: 'Reset game data?',
      message: 'This permanently removes all saved Logic Builder data from this browser, including projects, custom blocks, puzzle progress, and Puzzle Rush runs. This cannot be undone.',
      confirmLabel: 'Reset game',
      destructive: true,
      onConfirm: resetAllGameData,
    });
  };
  body.querySelector('#uploadModBtn').onclick = () => {
    dialog.close();
    chooseModFile();
  };
}

function chooseModFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.js,text/javascript,application/javascript';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    if (!/\.js$/i.test(file.name)) {
      showToast('Unsupported mod file', 'Choose a JavaScript (.js) file.', 'toast-error');
      return;
    }
    showConfirmDialog({
      title: 'Load an untrusted mod?',
      message: `The mod "${file.name}" will run unsandboxed with access to this page and the game. It may read or change saved data, access page contents, make network requests, or disrupt the game. Only load mods from sources you trust.`,
      confirmLabel: 'Load mod',
      destructive: true,
      onConfirm: () => loadModFile(file),
    });
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.appendChild(input);
  input.click();
}

function loadModFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const script = document.createElement('script');
    const safeFileName = file.name.replace(/[\r\n]/g, ' ');
    script.textContent = `${String(reader.result)}\n//# sourceURL=${safeFileName}`;
    document.head.appendChild(script);
    showToast('Mod loaded', `${file.name} is now running in this page.`);
  };
  reader.onerror = () => showToast('Mod load failed', 'The selected JavaScript file could not be read.', 'toast-error');
  reader.readAsText(file);
}

function showRemovePuzzlePacksDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <p>Remove all loaded expansion packs?</p>
    <label class="puzzle-save-option"><input id="deleteExpansionSaves" type="checkbox"> Also delete their saved canvases and solved status</label>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="removeExpansionsCancel">Cancel</button>
      <button class="btn btn-sm btn-destructive" id="removeExpansionsConfirm">Remove expansions</button>
    </div>
  `;
  const dlg = showDialog({ title: 'Remove expansions?', body, maxWidth: 'small' });
  body.querySelector('#removeExpansionsCancel').onclick = () => dlg.close();
  body.querySelector('#removeExpansionsConfirm').onclick = () => {
    const deleteSaves = body.querySelector('#deleteExpansionSaves').checked;
    dlg.close();
    removePuzzleExpansions(deleteSaves);
  };
}

function showPuzzleSettingsDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category">
      <h3>Expansions</h3>
      <p>Expansion packs are JSON collections of additional puzzles. Loaded packs stay saved in this browser and appear alongside the built-in puzzles.</p>
      <div class="puzzle-settings-actions">
        <button class="btn btn-sm" id="loadPuzzlePackBtn">Load expansion pack</button>
        <button class="btn btn-sm" id="removePuzzlePacksBtn">Remove expansion packs</button>
      </div>
    </section>
    <section class="puzzle-settings-category">
      <h3>Progress</h3>
      <p>Export solved statuses and saved puzzle canvases, or merge them from a JSON backup. Imported entries replace matching puzzle IDs; other local entries are kept.</p>
      <div class="puzzle-settings-actions">
        <button class="btn btn-sm" id="exportPuzzleProgressBtn">Export progress</button>
        <button class="btn btn-sm" id="importPuzzleProgressBtn">Import progress</button>
      </div>
    </section>
    <section class="puzzle-settings-category dangerous">
      <h3>Dangerous</h3>
      <p>Clear every puzzle's solved status and saved canvas. This cannot be undone.</p>
      <button class="btn btn-sm btn-destructive" id="resetPuzzleProgressBtn">Reset puzzle progress</button>
    </section>
  `;
  const dlg = showDialog({ title: 'Puzzle settings', body, maxWidth: 'medium' });
  body.querySelector('#loadPuzzlePackBtn').onclick = () => {
    dlg.close();
    chooseCustomPuzzlePack();
  };
  body.querySelector('#removePuzzlePacksBtn').onclick = () => {
    dlg.close();
    showRemovePuzzlePacksDialog();
  };
  body.querySelector('#exportPuzzleProgressBtn').onclick = exportPuzzleProgressToJson;
  body.querySelector('#importPuzzleProgressBtn').onclick = () => {
    dlg.close();
    choosePuzzleProgressImportFile();
  };
  body.querySelector('#resetPuzzleProgressBtn').onclick = () => {
    dlg.close();
    showConfirmDialog({
      title: 'Reset puzzle progress?',
      message: 'This clears all solved statuses and saved canvases for every puzzle. This cannot be undone.',
      confirmLabel: 'Reset progress',
      destructive: true,
      onConfirm: resetAllPuzzleProgress,
    });
  };
}

function showProjectListSettingsDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category">
      <h3>Projects</h3>
      <p>Export every project, including its canvas and custom blocks, to a single save file.</p>
      <div class="puzzle-settings-actions">
        <button class="btn btn-sm" id="exportAllProjectsBtn">Export all projects</button>
        <button class="btn btn-sm" id="importProjectsBtn">Import projects</button>
      </div>
    </section>
    <section class="puzzle-settings-category dangerous">
      <h3>Dangerous</h3>
      <p>Delete every saved project. This cannot be undone.</p>
      <button class="btn btn-sm btn-destructive" id="deleteAllProjectsBtn">Delete all projects</button>
    </section>
  `;
  const dlg = showDialog({ title: 'Project settings', body, maxWidth: 'medium' });
  body.querySelector('#exportAllProjectsBtn').onclick = exportAllProjects;
  body.querySelector('#importProjectsBtn').onclick = () => {
    dlg.close();
    chooseProjectImportFile();
  };
  body.querySelector('#deleteAllProjectsBtn').onclick = () => {
    dlg.close();
    showConfirmDialog({
      title: 'Delete all projects?',
      message: 'This permanently deletes every saved project and its canvas. This cannot be undone.',
      confirmLabel: 'Delete all',
      destructive: true,
      onConfirm: deleteAllProjects,
    });
  };
}

function showPuzzleRushRunDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category">
      <h3>Time</h3>
      <p>Choose how long you have to solve truth tables during this run.</p>
      <div class="form-group">
        <label class="form-label" for="puzzleRushTimePreset">Allowed time</label>
        <select class="form-input" id="puzzleRushTimePreset">
          <option value="1">1 min</option>
          <option value="2">2 min</option>
          <option value="3">3 min</option>
          <option value="5">5 min</option>
          <option value="10">10 min</option>
          <option value="custom">Custom</option>
        </select>
      </div>
      <div class="form-group hidden" id="puzzleRushCustomTimeGroup">
        <label class="form-label" for="puzzleRushCustomTime">Minutes</label>
        <input class="form-input" id="puzzleRushCustomTime" type="number" min="1" step="any" placeholder="Enter minutes">
      </div>
    </section>
    <section class="puzzle-settings-category">
      <h3>Difficulty</h3>
      <p>Choose how challenging the truth tables will be.</p>
      <div class="form-group">
        <label class="form-label" for="puzzleRushDifficultyPreset">Difficulty</label>
        <select class="form-input" id="puzzleRushDifficultyPreset">
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
          <option value="extreme">Extreme</option>
        </select>
      </div>
    </section>
    <section class="puzzle-settings-category">
      <h3>Settings</h3>
      <label class="puzzle-rush-toggle">
        <input id="puzzleRushTemporary" type="checkbox" role="switch">
        <span class="puzzle-rush-toggle-track" aria-hidden="true"></span>
        <span>Temporary</span>
      </label>
      <label class="puzzle-rush-toggle">
        <input id="puzzleRushSaveSettings" type="checkbox" role="switch">
        <span class="puzzle-rush-toggle-track" aria-hidden="true"></span>
        <span>Save settings</span>
      </label>
    </section>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="puzzleRushRunCancelBtn" type="button">Cancel</button>
      <button class="btn btn-primary" id="puzzleRushRunStartBtn" type="button">Start</button>
    </div>
  `;
  const dlg = showDialog({ title: 'New Run', body, maxWidth: 'medium' });
  const timePreset = body.querySelector('#puzzleRushTimePreset');
  const customTimeGroup = body.querySelector('#puzzleRushCustomTimeGroup');
  const customTimeInput = body.querySelector('#puzzleRushCustomTime');
  const difficultyPreset = body.querySelector('#puzzleRushDifficultyPreset');
  const savedSettings = loadPuzzleRushSettings();
  if (savedSettings) {
    const presetValue = ['1', '2', '3', '5', '10']
      .find(value => Number(value) === savedSettings.timeLimitMinutes);
    if (presetValue) {
      timePreset.value = presetValue;
    } else {
      timePreset.value = 'custom';
      customTimeGroup.classList.remove('hidden');
      customTimeInput.value = String(savedSettings.timeLimitMinutes);
    }
    difficultyPreset.value = savedSettings.difficulty;
  }
  timePreset.addEventListener('change', () => {
    customTimeGroup.classList.toggle('hidden', timePreset.value !== 'custom');
  });
  body.querySelector('#puzzleRushRunCancelBtn').onclick = () => dlg.close();
  body.querySelector('#puzzleRushRunStartBtn').onclick = () => {
    const minutes = Number(timePreset.value === 'custom'
      ? body.querySelector('#puzzleRushCustomTime').value
      : timePreset.value);
    const timeLimitMs = Math.round(minutes * 60000);
    if (!Number.isFinite(minutes) || minutes < 1 || !Number.isSafeInteger(timeLimitMs)) {
      showToast('Invalid time limit', 'Enter at least one minute.', 'toast-error');
      if (timePreset.value === 'custom') customTimeInput.focus();
      return;
    }
    const difficulty = difficultyPreset.value;
    const saveSettings = body.querySelector('#puzzleRushSaveSettings').checked;
    if (saveSettings) savePuzzleRushSettings({ timeLimitMinutes: minutes, difficulty });
    dlg.close();
    startPuzzleRushRun({
      difficulty,
      timeLimitMs,
      temporary: body.querySelector('#puzzleRushTemporary').checked,
      saveSettings,
    });
  };
}

function showBuildDialog({ defaultName, defaultDescription, inputCount, outputCount, onBuild, onCancel }) {
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="build-info">This block will expose <span class="hl">${inputCount} input pin(s)</span> and <span class="hl">${outputCount} output pin(s)</span> from the toggles and lamps on the canvas.</div>
    <div class="form-group">
      <label class="form-label">Name</label>
      <input class="form-input" id="buildNameInput" value="${escapeHtml(defaultName)}" placeholder="${escapeHtml(defaultName)}">
    </div>
    <div class="form-group">
      <label class="form-label">Description</label>
      <input class="form-input mono" id="buildDescInput" value="${escapeHtml(defaultDescription)}" placeholder="${escapeHtml(defaultDescription)}">
      <div class="form-hint">Leave empty to fall back to default description.</div>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="buildCancelBtn">Cancel</button>
      <button class="btn btn-sm" id="buildSelectBtn">${ICONS.cursor} Select</button>
      <button class="btn btn-primary" id="buildConfirmBtn">${ICONS.hammer} Build</button>
    </div>
  `;
  const dlg = showDialog({ title: 'Build a new block', body, maxWidth: 'medium' });
  const nameInput = body.querySelector('#buildNameInput');
  const descInput = body.querySelector('#buildDescInput');
  const cancelBtn = body.querySelector('#buildCancelBtn');
  const selectBtn = body.querySelector('#buildSelectBtn');
  const confirmBtn = body.querySelector('#buildConfirmBtn');
  setTimeout(() => nameInput.focus(), 0);
  nameInput.select();
  const doBuild = () => {
    const name = nameInput.value.trim() || defaultName;
    const desc = descInput.value;
    dlg.close();
    onBuild(name, desc);
  };
  cancelBtn.onclick = () => { dlg.close(); if (onCancel) onCancel(); };
  selectBtn.onclick = () => {
    dlg.close();
    enterSelectionMode(nameInput.value.trim() || defaultName, descInput.value);
  };
  confirmBtn.onclick = doBuild;
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doBuild(); });
  descInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doBuild(); });
  return dlg;
}

function resetSecretSidebarTrigger() {
  state.settingsSecretReady = false;
  state.settingsSecretClickCount = 0;
  const sidebarHeader = document.getElementById('sidebarHeaderIcon');
  if (sidebarHeader) {
    sidebarHeader.classList.remove('secret-ready');
    sidebarHeader.style.cursor = '';
    sidebarHeader.title = 'Blocks';
    sidebarHeader.onclick = null;
  }
}

function revealSecretSidebar() {
  const sidebarHeader = document.getElementById('sidebarHeaderIcon');
  if (!sidebarHeader) return;
  state.settingsSecretReady = true;
  sidebarHeader.classList.add('secret-ready');
  sidebarHeader.style.cursor = 'pointer';
  sidebarHeader.title = 'Secret block vault';
  sidebarHeader.onclick = () => {
    if (!state.settingsSecretReady) return;
    state.settingsSecretClickCount += 1;
    const remaining = APP_CONFIG.secretUnlockClicks - state.settingsSecretClickCount;
    if (state.settingsSecretClickCount >= APP_CONFIG.secretUnlockClicks) {
      state.settingsSecretClickCount = 0;
      showSecretPasswordDialog();
      return;
    }
  };
}

function showSecretPasswordDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="form-group">
      <label class="form-label">Password</label>
      <input class="form-input mono" id="secretPasswordInput" type="password" placeholder="Enter password" autocomplete="off">
      <div class="form-hint">This hidden vault unlocks the reverse-wire block.</div>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-sm" id="secretCancelBtn">Cancel</button>
      <button class="btn btn-primary" id="secretUnlockBtn">Unlock</button>
    </div>
  `;
  const dlg = showDialog({ title: 'Secret vault', body, maxWidth: 'small' });
  const input = body.querySelector('#secretPasswordInput');
  const cancelBtn = body.querySelector('#secretCancelBtn');
  const unlockBtn = body.querySelector('#secretUnlockBtn');
  const submit = () => {
    const value = input.value.trim();
    if (value === APP_CONFIG.secretPassword) {
      state.secretWireUnlocked = true;
      dlg.close();
      renderSidebar();
      showToast('Unlocked', 'The reverse-wire block has been added to the sidebar.');
      return;
    }
    showToast('Incorrect password', 'The vault stays sealed.', 'toast-error');
    input.value = '';
    input.focus();
  };
  cancelBtn.onclick = () => dlg.close();
  unlockBtn.onclick = submit;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  setTimeout(() => input.focus(), 0);
}

function startSettingsSecretTimer() {
  const resetTimer = () => {
    clearTimeout(window.__lbSecretSettingsTimer);
    window.__lbSecretSettingsTimer = setTimeout(() => {
      revealSecretSidebar();
    }, APP_CONFIG.secretSettingsDelayMs);
  };
  const handlers = [
    ['pointerdown', resetTimer],
    ['keydown', resetTimer],
    ['mousemove', resetTimer],
    ['input', resetTimer],
  ];
  window.__lbSecretSettingsHandlers = handlers;
  handlers.forEach(([eventName, handler]) => document.body.addEventListener(eventName, handler));
  resetTimer();
}

function renderSettingsTruthTable(puzzle) {
  if (!Array.isArray(puzzle.truth_table)) return '<p class="settings-description">Truth table unavailable.</p>';
  return '<button class="btn btn-sm" id="showPuzzleTruthTableBtn" type="button">Open truth table</button>';
}

function renderTruthTableMarkup(puzzle) {
  if (!Array.isArray(puzzle.truth_table)) return '<p class="settings-description">Truth table unavailable.</p>';
  const headers = Array.from({ length: puzzle.input_count || 0 }, (_, i) => `I${i}`)
    .concat(Array.from({ length: puzzle.output_count || 0 }, (_, i) => `O${i}`));
  const rows = puzzle.truth_table.map(row => `<tr>${row.map(value => `<td>${value ? 1 : 0}</td>`).join('')}</tr>`).join('');
  return `<div class="truth-table-scroll"><table class="truth-table"><thead><tr>${headers.map(value => `<th>${value}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function showPuzzleTruthTableWindow() {
  const puzzle = state.currentPuzzle
    ? state.currentPuzzle.puzzle
    : state.currentPuzzleRush
      ? state.currentPuzzleRush.puzzle
      : null;
  if (!puzzle) return;
  if (document.getElementById('puzzleTruthTableWindow')) return;

  const panel = el('div', 'puzzle-truth-window', {
    id: 'puzzleTruthTableWindow',
    role: 'dialog',
    'aria-label': state.currentPuzzleRush ? 'Puzzle Rush truth table' : 'Puzzle truth table',
  });
  const header = el('div', 'puzzle-truth-window-header');
  const closeButton = el('button', 'puzzle-truth-window-close', {
    type: 'button',
    title: 'Close truth table',
    'aria-label': 'Close truth table',
    onclick: () => panel.remove(),
  });
  closeButton.innerHTML = ICONS.x;
  header.appendChild(closeButton);
  panel.appendChild(header);

  const table = el('div', 'puzzle-truth-window-body');
  table.innerHTML = renderTruthTableMarkup(puzzle);
  panel.appendChild(table);
  document.body.appendChild(panel);

  header.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    event.preventDefault();
    const rect = panel.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left;
    const startTop = rect.top;
    panel.style.left = `${startLeft}px`;
    panel.style.top = `${startTop}px`;
    panel.style.transform = 'none';
    header.setPointerCapture(event.pointerId);

    const onMove = (moveEvent) => {
      const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
      const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
      panel.style.left = `${Math.max(0, Math.min(maxLeft, startLeft + moveEvent.clientX - startX))}px`;
      panel.style.top = `${Math.max(0, Math.min(maxTop, startTop + moveEvent.clientY - startY))}px`;
    };
    const stopDragging = () => {
      header.removeEventListener('pointermove', onMove);
      header.removeEventListener('pointerup', stopDragging);
      header.removeEventListener('pointercancel', stopDragging);
    };
    header.addEventListener('pointermove', onMove);
    header.addEventListener('pointerup', stopDragging);
    header.addEventListener('pointercancel', stopDragging);
  });
}

function showSettings() {
  const body = document.createElement('div');
  const wireDelay = state.wireDelay;
  const rush = state.currentPuzzleRush;
  const puzzle = state.currentPuzzle
    ? state.currentPuzzle.puzzle
    : rush
      ? rush.puzzle
      : null;
  const project = state.currentProjectId ? getCurrentProject() : null;
  const multiplayerServer = state.currentServerId && state.multiplayerConnection;
  const playersOnline = state.multiplayerPlayers.length;
  const playerLimit = state.multiplayerMaxPlayers > 0 ? state.multiplayerMaxPlayers : 'Unlimited';
  const projectSettings = multiplayerServer
    ? `
      <div class="settings-section">
        <div class="settings-label"><span>Info</span></div>
        <p class="settings-description">${escapeHtml(state.multiplayerDescription || 'LB Server')}</p>
        <p class="settings-description">Players online: ${playersOnline}${state.multiplayerMaxPlayers > 0 ? `/${state.multiplayerMaxPlayers}` : ''}</p>
        ${state.multiplayerIsHost ? `
          <div class="settings-divider"></div>
          <div class="settings-label"><span>Server settings</span></div>
          <div class="form-group">
            <label class="form-label" for="multiplayerDescriptionInput">Description</label>
            <input class="form-input" id="multiplayerDescriptionInput" maxlength="240" value="${escapeHtml(state.multiplayerDescription || 'LB Server')}">
          </div>
          <div class="form-group">
            <label class="form-label" for="multiplayerMaxPlayersInput">Max players (0 = unlimited)</label>
            <input class="form-input" id="multiplayerMaxPlayersInput" type="number" min="0" max="1000" step="1" value="${state.multiplayerMaxPlayers}">
          </div>
          <div class="dialog-actions" style="justify-content:flex-start">
            <button class="btn btn-sm" id="saveMultiplayerSettingsBtn" type="button">Save server settings</button>
            <button class="btn btn-sm" id="closeMultiplayerServerBtn" type="button">Close server</button>
          </div>
        ` : ''}
        <div class="dialog-actions" style="justify-content:flex-start; margin-top:12px">
          <button class="btn btn-sm" id="leaveMultiplayerServerBtn" type="button">Leave server</button>
        </div>
      </div>
    `
    : puzzle
    ? `
      <div class="settings-section">
        <div class="settings-label"><span>${rush ? 'Puzzle Rush' : 'Puzzle'} truth table</span></div>
        <p class="settings-description">${puzzle.input_count} input(s) · ${puzzle.output_count} output(s)</p>
        ${renderSettingsTruthTable(puzzle)}
      </div>
    `
    : project
      ? `
      <div class="settings-section">
        <div class="settings-label"><span>Project</span></div>
        <div class="project-metadata-fields">
          <div class="form-group">
            <label class="form-label" for="projectEditorName">Name</label>
            <input class="form-input" id="projectEditorName" maxlength="80" value="${escapeHtml(project.name)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="projectEditorDescription">Description</label>
            <input class="form-input" id="projectEditorDescription" maxlength="500" value="${escapeHtml(project.description)}">
          </div>
          <p class="form-hint">Press Enter in either field to save.</p>
        </div>
        <div class="dialog-actions" style="justify-content:flex-start">
          <button class="btn btn-sm" id="exportProjectBtn">Export project</button>
          <button class="btn btn-sm btn-destructive" id="deleteProjectBtn">Delete project</button>
        </div>
      </div>
    `
      : `
      <div class="settings-section">
        <div class="settings-label"><span>Project file</span></div>
        <p class="settings-description">Export the current canvas and custom blocks to JSON, or import them from a saved project file.</p>
        <div class="dialog-actions" style="justify-content:flex-start">
          <button class="btn btn-sm" id="exportBtn">${ICONS.arrowDown || ''} Export JSON</button>
          <button class="btn btn-sm btn-primary" id="importBtn">${ICONS.arrowUp || ''} Import JSON</button>
        </div>
      </div>
    `;
  const resetSettings = rush
    ? `
      <div class="settings-section">
        <div class="settings-label"><span>Return to Puzzle Rush</span></div>
        <p class="settings-description">Cancel this run and discard its points.</p>
        <div class="dialog-actions" style="justify-content:flex-start">
          <button class="btn btn-sm" id="resetBtn">Cancel run</button>
          <button class="btn btn-sm" id="finishRunBtn">Finish run</button>
        </div>
      </div>
    `
    : puzzle
    ? `
      <div class="settings-section">
        <div class="settings-label"><span>Return to puzzles</span></div>
        <p class="settings-description">Return to the puzzle list. Your canvas is saved automatically.</p>
        <button class="btn btn-sm" id="resetBtn">${ICONS.check} Back to puzzles</button>
      </div>
    `
    : multiplayerServer || project ? '' : `
      <div class="settings-section">
        <div class="settings-label"><span>Reset game</span></div>
        <p class="settings-description">Clears the canvas, removes all custom blocks, and resets settings to defaults. Cannot be undone.</p>
        <button class="btn btn-sm btn-destructive" id="resetBtn" style="border:1px solid oklch(0.577 0.245 27.325 / 40%); background:oklch(0.577 0.245 27.325 / 10%); color:var(--destructive);">${ICONS.rotate} Reset everything</button>
      </div>
    `;
  body.innerHTML = multiplayerServer ? projectSettings : `
      <div class="settings-section">
        <div class="settings-label"><span>Wire delay</span><span class="settings-value" id="delayValue">${wireDelay}ms</span></div>
        <input type="range" id="delaySlider" min="0" max="1000" step="10" value="${wireDelay}">
        <div class="range-labels"><span>0ms (instant)</span><span> - </span><span>1000ms</span></div>
        <p class="settings-description">Artificial propagation delay added to every wire. At 0ms the circuit is instantaneous; raise the value to watch signals travel through the graph.</p>
      </div>
      <div class="settings-divider"></div>
      ${projectSettings}
      ${resetSettings ? `<div class="settings-divider"></div>${resetSettings}` : ''}
    `;
  const dlg = showDialog({ title: 'Settings', body });
  startSettingsSecretTimer();
  const slider = body.querySelector('#delaySlider');
  const delayValue = body.querySelector('#delayValue');
  if (slider) {
    slider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      setWireDelay(v);
      delayValue.textContent = `${v}ms`;
    });
  }
  if (rush) {
    body.querySelector('#showPuzzleTruthTableBtn').onclick = showPuzzleTruthTableWindow;
    body.querySelector('#resetBtn').onclick = () => {
      dlg.close();
      confirmCancelPuzzleRush();
    };
    body.querySelector('#finishRunBtn').onclick = () => {
      dlg.close();
      showConfirmDialog({
        title: 'Finish Puzzle Rush?',
        message: 'This will end your current run.',
        confirmLabel: 'Finish run',
        onConfirm: forceFinishPuzzleRushRun,
      });
    };
  } else if (multiplayerServer) {
    body.querySelector('#leaveMultiplayerServerBtn').onclick = () => leaveMultiplayerServer();
    if (state.multiplayerIsHost) {
      body.querySelector('#saveMultiplayerSettingsBtn').onclick = () => sendMultiplayerServerSettings(
        body.querySelector('#multiplayerDescriptionInput'),
        body.querySelector('#multiplayerMaxPlayersInput'),
      );
      body.querySelector('#closeMultiplayerServerBtn').onclick = confirmCloseMultiplayerServer;
    }
  } else if (!puzzle && !project) {
    body.querySelector('#exportBtn').onclick = exportStateToJson;
    body.querySelector('#importBtn').onclick = chooseImportJsonFile;
    body.querySelector('#resetBtn').onclick = () => {
      dlg.close();
      showConfirmDialog({
        title: 'Reset everything?',
        message: 'This clears the canvas, removes all custom blocks, and resets settings to defaults.\n\nThis cannot be undone.',
        confirmLabel: 'Reset',
        destructive: true,
        onConfirm: () => {
          resetGame();
          resetSecretSidebarTrigger();
          showToast('Game reset', 'Canvas, custom blocks, and settings cleared.');
        },
      });
    };
  } else if (puzzle) {
    body.querySelector('#showPuzzleTruthTableBtn').onclick = showPuzzleTruthTableWindow;
    body.querySelector('#resetBtn').onclick = () => {
      dlg.close();
      leavePuzzle();
    };
  } else {
    const projectName = body.querySelector('#projectEditorName');
    const projectDescription = body.querySelector('#projectEditorDescription');
    const saveDetails = () => saveCurrentProjectDetails(projectName, projectDescription);
    [projectName, projectDescription].forEach(input => {
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        saveDetails();
      });
    });
    body.querySelector('#exportProjectBtn').onclick = exportCurrentProject;
    body.querySelector('#deleteProjectBtn').onclick = () => {
      const currentProject = getCurrentProject();
      dlg.close();
      if (!currentProject) return;
      showConfirmDialog({
        title: `Delete "${currentProject.name}"?`,
        message: 'This permanently deletes this project and its canvas. This cannot be undone.',
        confirmLabel: 'Delete project',
        destructive: true,
        onConfirm: deleteCurrentProject,
      });
    };
  }
  const originalClose = dlg.close;
  dlg.close = () => {
    clearTimeout(window.__lbSecretSettingsTimer);
    if (window.__lbSecretSettingsHandlers) {
      window.__lbSecretSettingsHandlers.forEach(([eventName, handler]) => {
        document.body.removeEventListener(eventName, handler);
      });
      delete window.__lbSecretSettingsHandlers;
    }

    resetSecretSidebarTrigger();
    originalClose();
  };
}
