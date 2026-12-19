/* ============================================================ RENDERING */
function el(tag, className, attrs, children) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (attrs) for (const k in attrs) {
    if (k === 'style' && typeof attrs[k] === 'object') Object.assign(e.style, attrs[k]);
    else if (k.startsWith('on') && typeof attrs[k] === 'function') e.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
    else if (k === 'html') e.innerHTML = attrs[k];
    else e.setAttribute(k, attrs[k]);
  }
  if (children) {
    if (typeof children === 'string') e.textContent = children;
    else if (Array.isArray(children)) children.forEach(c => { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    else e.appendChild(children);
  }
  return e;
}

function renderMenu() {
  const app = document.getElementById('app');
  const menuRoot = document.getElementById('menuRoot');
  const editorVisible = state.view === 'sandbox' || state.view === 'puzzle' || state.view === 'project'
    || state.view === 'puzzle-rush-game';
  app.classList.toggle('hidden', !editorVisible);
  menuRoot.classList.toggle('hidden', editorVisible);
  if (editorVisible) {
    menuRoot.innerHTML = '';
    return;
  }

  if (state.view === 'puzzles') {
    let packsHtml = '';

    if (state.puzzlePackLoadStatus === 'loading') {
      packsHtml = '<div class="puzzle-empty">Loading puzzles...</div>';
    } else if (state.puzzlePacks.length === 0) {
      packsHtml = '<div class="puzzle-empty">No Puzzles</div>';
    } else {
      packsHtml = state.puzzlePacks.map(pack => {
        if (Object.keys(pack.sections).length === 0) {
          return `
            <div class="puzzle-pack">
              <div class="puzzle-empty">No Puzzles</div>
            </div>
          `;
        }
        const sections = Object.entries(pack.sections).map(([sectionName, puzzles]) => {
          const solvedCount = puzzles.reduce((count, puzzle, index) => {
            const puzzleId = getPuzzleId(pack, sectionName, index, puzzle);
            return count + (state.puzzleProgress[puzzleId] ? 1 : 0);
          }, 0);
          const progress = puzzles.length ? Math.round((solvedCount / puzzles.length) * 100) : 0;
          const cards = puzzles.length > 0
            ? puzzles.map((puzzle, index) => {
              const puzzleId = getPuzzleId(pack, sectionName, index, puzzle);
              const solved = Boolean(state.puzzleProgress[puzzleId]);
              return `
                <button class="puzzle-card${solved ? ' puzzle-solved' : ''}" type="button" data-puzzle-id="${escapeHtml(puzzleId)}" title="${escapeHtml(puzzle.title)}">
                  <span class="puzzle-number">${index + 1}</span>
                  <strong>${escapeHtml(puzzle.title)}</strong>
                  ${solved ? '<span class="puzzle-solved-label">Solved</span>' : ''}
                </button>
              `;
            }).join('')
            : '<div class="puzzle-empty">No Puzzles</div>';

          return `
            <section class="puzzle-section">
              <div class="puzzle-section-heading">
                <h3>${escapeHtml(sectionName)}</h3>
                <div class="puzzle-section-progress">
                  <span>${solvedCount}/${puzzles.length} solved</span>
                  <div class="puzzle-progress-track" role="progressbar" aria-label="${escapeHtml(sectionName)} progress" aria-valuemin="0" aria-valuemax="${Math.max(puzzles.length, 1)}" aria-valuenow="${solvedCount}">
                    <span style="width:${progress}%"></span>
                  </div>
                </div>
              </div>
              <div class="puzzle-grid">${cards}</div>
            </section>
          `;
        }).join('');

        return `
          <div class="puzzle-pack">
            ${sections}
          </div>
        `;
      }).join('');
    }

    menuRoot.innerHTML = `
      <div class="mode-screen">
        <div class="mode-heading">
          <div>
            <div class="mode-eyebrow">Challenge Mode</div>
            <h2>Puzzles</h2>
          </div>
          <div class="puzzle-heading-actions">
            <button class="btn" id="puzzleSettingsBtn" type="button">Settings</button>
            <button class="btn mode-back" id="puzzleBackBtn" type="button">Back to main Menu</button>
          </div>
        </div>
        <div class="puzzle-packs">${packsHtml}</div>
      </div>
    `;
    document.getElementById('puzzleBackBtn').onclick = showMainMenu;
    document.getElementById('puzzleSettingsBtn').onclick = showPuzzleSettingsDialog;
    menuRoot.querySelectorAll('.puzzle-card').forEach(btn => {
      btn.onclick = () => openPuzzle(btn.dataset.puzzleId);
    });
    return;
  }

  if (state.view === 'projects') {
    const projectCards = state.projects.length
      ? state.projects.map(project => `
        <button class="project-card" type="button" data-project-id="${escapeHtml(project.id)}">
          <strong>${escapeHtml(project.name)}</strong>
          <span>${escapeHtml(project.description || 'No description')}</span>
          <small>Last modified ${escapeHtml(formatProjectLastModified(project.lastModified))}</small>
        </button>
      `).join('')
      : '<div class="project-empty">No projects yet. Create one to start building.</div>';
    menuRoot.innerHTML = `
      <div class="mode-screen">
        <div class="mode-heading">
          <div>
            <div class="mode-eyebrow">Sandbox mode</div>
            <h2>Projects</h2>
          </div>
          <div class="puzzle-heading-actions">
            <button class="btn btn-primary" id="newProjectBtn" type="button">New project</button>
            <button class="btn" id="projectSettingsBtn" type="button">Settings</button>
            <button class="btn mode-back" id="projectBackBtn" type="button">Back to main Menu</button>
          </div>
        </div>
        <div class="project-list">${projectCards}</div>
      </div>
    `;
    document.getElementById('newProjectBtn').onclick = showCreateProjectDialog;
    document.getElementById('projectSettingsBtn').onclick = showProjectListSettingsDialog;
    document.getElementById('projectBackBtn').onclick = showMainMenu;
    menuRoot.querySelectorAll('.project-card').forEach(button => {
      button.onclick = () => openProject(button.dataset.projectId);
    });
    return;
  }

  if (state.view === 'multiplayer') {
    const serverCards = state.multiplayerServers.length
      ? state.multiplayerServers.map(server => `
        <div class="project-card server-card">
          <button class="server-card-main project-card-main" type="button" data-server-join="${escapeHtml(server.id)}">
            <strong>${escapeHtml(server.name)}</strong>
            <span class="server-card-meta">
              <span class="server-status ${server.online ? 'server-status-online' : 'server-status-offline'}">${server.online
                ? `Online - ${Number(server.players) || 0}/${Number(server.maxPlayers) > 0 ? server.maxPlayers : '∞'}`
                : server.connecting ? 'Connecting...' : 'Offline'}</span>
              <span class="server-description">${escapeHtml(server.description || 'LB Server')}</span>
            </span>
          </button>
          <span class="server-card-actions">
            <button class="server-icon-button" type="button" data-server-info="${escapeHtml(server.id)}" aria-label="Server info" title="Server info">${ICONS.info}</button>
            <button class="server-icon-button server-delete-button" type="button" data-server-delete="${escapeHtml(server.id)}" aria-label="Delete server" title="Delete server">${ICONS.trash}</button>
          </span>
        </div>
      `).join('')
      : '<div class="project-empty">No servers yet. Add one to get started.</div>';
    menuRoot.innerHTML = `
      <div class="mode-screen">
        <div class="mode-heading">
          <div>
            <div class="mode-eyebrow">Online mode</div>
            <h2>Servers</h2>
          </div>
          <div class="puzzle-heading-actions">
            <button class="btn btn-primary" id="addServerBtn" type="button">Add server</button>
            <button class="btn" id="serverListSettingsBtn" type="button">Settings</button>
            <button class="btn mode-back" id="multiplayerBackBtn" type="button">Back to main Menu</button>
          </div>
        </div>
        <div class="project-list">${serverCards}</div>
      </div>
    `;
    document.getElementById('addServerBtn').onclick = showAddServerDialog;
    document.getElementById('serverListSettingsBtn').onclick = showServerListSettingsDialog;
    document.getElementById('multiplayerBackBtn').onclick = showMainMenu;
    menuRoot.querySelectorAll('[data-server-join]').forEach(button => {
      button.onclick = () => connectToMultiplayerServer(button.dataset.serverJoin);
    });
    menuRoot.querySelectorAll('[data-server-info]').forEach(button => {
      button.onclick = () => showServerInfoDialog(button.dataset.serverInfo);
    });
    menuRoot.querySelectorAll('[data-server-delete]').forEach(button => {
      button.onclick = () => {
        state.multiplayerServers = state.multiplayerServers.filter(server => server.id !== button.dataset.serverDelete);
        persistMultiplayerServers();
        notify();
      };
    });
    return;
  }

  if (state.view === 'puzzle-rush') {
    menuRoot.innerHTML = `
      <div class="mode-screen">
        <div class="mode-heading">
          <div>
            <div class="mode-eyebrow">Timed Mode</div>
            <h2>Puzzle Rush</h2>
          </div>
          <div class="puzzle-heading-actions">
            <button class="btn btn-primary" id="puzzleRushNewRunBtn" type="button">New Run</button>
            <button class="btn" id="puzzleRushSettingsBtn" type="button">Settings</button>
            <button class="btn mode-back" id="puzzleRushBackBtn" type="button">Back to main Menu</button>
          </div>
        </div>
        ${renderPuzzleRushRunHistory()}
      </div>
    `;
    document.getElementById('puzzleRushNewRunBtn').onclick = showPuzzleRushRunDialog;
    document.getElementById('puzzleRushSettingsBtn').onclick = showPuzzleRushSettingsDialog;
    document.getElementById('puzzleRushBackBtn').onclick = showMainMenu;
    menuRoot.querySelectorAll('.puzzle-rush-run-heading').forEach(button => {
      button.onclick = () => setPuzzleRushRunSort(button.dataset.sortKey);
    });
    return;
  }

  menuRoot.innerHTML = `
    <div class="menu-screen">
      <main class="menu-content">
        <div class="menu-brand">
          <h1>Logic Builder</h1>
          <div class="menu-cpu" aria-hidden="true">${ICONS.cpu}</div>
        </div>
        <p class="menu-narrow-message">Your screen is too narrow to play this game. Please use a wider screen.</p>
        <div class="mode-list">
          <button class="mode-card" id="sandboxModeBtn" type="button">
            <span class="mode-card-label">Play</span>
            <strong>Sandbox Mode</strong>
            <span>Build circuits out of primitive gates and make new blocks out of them</span>
          </button>
          <button class="mode-card" id="puzzleModeBtn" type="button">
            <span class="mode-card-label">Challenge</span>
            <strong>Puzzle Mode</strong>
            <span>Complete challenges with limited inventory</span>
          </button>
          <button class="mode-card" id="puzzleRushModeBtn" type="button">
            <span class="mode-card-label">Timed</span>
            <strong>Puzzle Rush</strong>
            <span>Reverse-engineer truth tables within a time limit</span>
          </button>
          <button class="mode-card" id="multiplayerModeBtn" type="button">
            <span class="mode-card-label">Online</span>
            <strong>Multiplayer</strong>
            <span>Connect to a server and build together</span>
          </button>
        </div>
      </main>
      <div class="menu-preview" aria-hidden="true">
        <img src="{{base64:res/screen.png}}" alt="" draggable="false">
      </div>
      <div class="menu-utility" aria-label="Menu tools">
        <button class="menu-utility-button" id="menuInfoBtn" type="button" aria-label="About" title="About">${ICONS.info}</button>
        <button class="menu-utility-button" id="menuSettingsBtn" type="button" aria-label="Settings" title="Settings">${ICONS.settings}</button>
        <button class="menu-utility-button" type="button" aria-label="Documentation" title="Documentation">${ICONS.book}</button>
      </div>
    </div>
  `;
  document.getElementById('sandboxModeBtn').onclick = showSandbox;
  document.getElementById('puzzleModeBtn').onclick = showPuzzleMenu;
  document.getElementById('puzzleRushModeBtn').onclick = showPuzzleRush;
  document.getElementById('multiplayerModeBtn').onclick = showMultiplayer;
  document.getElementById('menuInfoBtn').onclick = showMainMenuInfoDialog;
  document.getElementById('menuSettingsBtn').onclick = showMainMenuSettingsDialog;
}

function renderHeader() {
  const headerBrand = document.getElementById('headerBrand');
  if (headerBrand) {
    headerBrand.classList.add('menu-link');
    headerBrand.onclick = state.currentPuzzleRush
      ? confirmCancelPuzzleRush
      : state.currentServerId
        ? leaveMultiplayerServer
      : state.currentProjectId
        ? showProjectsMenu
        : state.currentPuzzle
          ? showPuzzleMenu
          : showMainMenu;
  }
  const headerRight = document.getElementById('headerRight');
  const isEditing = state.editingBlockId !== null;
  const editingBlock = state.customBlocks.find(b => b.id === state.editingBlockId);
  headerRight.innerHTML = '';
  if (isEditing && !state.currentPuzzle) {
    const indicator = el('div', 'editing-indicator');
    indicator.innerHTML = '<span class="editing-dot"></span> editing ' + escapeHtml(editingBlock ? editingBlock.name : 'block') + ' · drag & rewire, then hit Done';
    headerRight.appendChild(indicator);
  } else {
    const legend = el('div', 'legend');
    legend.innerHTML = '<span class="legend-item"><span class="legend-swatch legend-powered"></span>powered</span><span class="legend-item"><span class="legend-swatch legend-idle"></span>idle</span>';
    headerRight.appendChild(legend);
  }
  const settingsBtn = el('button', 'icon-btn', { title: 'Settings', 'aria-label': 'Settings', onclick: showSettings });
  settingsBtn.innerHTML = ICONS.settings;
  headerRight.appendChild(settingsBtn);

  const sidebarHeader = document.getElementById('sidebarHeaderIcon');
  sidebarHeader.innerHTML = ICONS.boxes + '<h2>Blocks</h2>';
  sidebarHeader.classList.remove('secret-ready');
  sidebarHeader.style.cursor = '';
  sidebarHeader.title = 'Blocks';
  sidebarHeader.onclick = null;

  const searchContainer = document.getElementById('sidebarSearchContainer');
  if (searchContainer) {
    searchContainer.innerHTML = '';
    const searchInput = el('input', 'sidebar-search-input', {
      type: 'search',
      placeholder: 'Search blocks',
      'aria-label': 'Search blocks',
      value: state.sidebarSearch,
    });
    searchInput.addEventListener('input', () => {
      state.sidebarSearch = searchInput.value.trim().toLowerCase();
      renderSidebar();
      const nextInput = document.querySelector('.sidebar-search-input');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
      }
    });
    searchContainer.appendChild(searchInput);
  }
}

function definitionUsesReverseWire(def, allDefs, visiting) {
  if (!def) return false;
  if (visiting.has(def.id)) return false;
  const nextVisiting = new Set(visiting);
  nextVisiting.add(def.id);
  return def.nodes.some(node => {
    if (node.kind === 'WIRE_REVERSE') return true;
    if (node.kind !== 'CUSTOM') return false;
    const nestedDef = allDefs.find(candidate => candidate.id === node.defId);
    return nestedDef ? definitionUsesReverseWire(nestedDef, allDefs, nextVisiting) : false;
  });
}

function renderSidebar() {
  const list = document.getElementById('sidebarList');
  list.innerHTML = '';
  const gateDefinitions = {
    NOT: { description: '¬a → b', inCount: 1 },
    AND: { description: 'a · b → c', inCount: 2 },
    NAND: { description: '¬(a · b) → c', inCount: 2 },
    NOR: { description: '¬(a ∨ b) → c', inCount: 2 },
    OR: { description: 'a ∨ b → c', inCount: 2 },
    XOR: { description: 'a ⊕ b → c', inCount: 2 },
    XNOR: { description: '¬(a ⊕ b) → c', inCount: 2 },
  };
  const puzzleBlocks = state.currentPuzzle ? Object.keys(state.currentPuzzle.blockInventory) : null;
  const project = getCurrentProject();
  const blockKinds = puzzleBlocks || (state.currentPuzzleRush
    ? PROJECT_GATE_KINDS
    : project ? project.availableGates : ['AND', 'NOT']);
  const builtins = blockKinds.map(kind => ({
    kind,
    label: kind,
    description: gateDefinitions[kind].description,
    inCount: gateDefinitions[kind].inCount,
    outCount: 1,
  }));
  const reverseWireUsed = state.nodes.some(node => node.kind === 'WIRE_REVERSE')
    || state.customBlocks.some(def => definitionUsesReverseWire(def, state.customBlocks, new Set()));
  const reverseWireVisible = !state.currentPuzzle && !state.currentPuzzleRush && (
    state.secretWireUnlocked || reverseWireUsed
  );
  const sidebarItems = reverseWireVisible
    ? [{
      kind: 'WIRE_REVERSE',
      label: 'R-Wire',
      description: 'right → left',
      inCount: 1,
      outCount: 1,
    }, ...builtins]
    : builtins;
  sidebarItems.forEach(item => {
    if (state.sidebarSearch
      && !`${item.label} ${item.description}`.toLowerCase().includes(state.sidebarSearch)) return;
    const remaining = state.currentPuzzle ? getPuzzleBlockRemaining(item.kind) : Infinity;
    list.appendChild(renderSidebarItem({
      label: item.label,
      description: item.description,
      inCount: item.inCount,
      outCount: item.outCount,
      inventoryCount: state.currentPuzzle ? remaining : undefined,
      disabled: remaining <= 0 || isPuzzleRushLocked(),
      onAdd: () => {
        if (remaining > 0 && !isPuzzleRushLocked()) {
          addNodeFromTemplate(item.kind, { x: WORLD_WIDTH / 2 - 70, y: WORLD_HEIGHT / 2 - 30 });
        }
      },
      onDragStart: (e) => {
        if (remaining <= 0) { e.preventDefault(); return; }
        e.dataTransfer.setData('application/json', JSON.stringify({ kind: item.kind }));
        e.dataTransfer.effectAllowed = 'copy';
      },
    }));
  });
  state.customBlocks.forEach(b => {
    if (state.sidebarSearch
      && !`${b.name} ${b.description || ''}`.toLowerCase().includes(state.sidebarSearch)) return;
    const isEditingThis = state.editingBlockId === b.id;
    const autoDesc = `${b.inputPins.length} in · ${b.outputPins.length} out`;
    list.appendChild(renderSidebarItem({
      label: b.name,
      description: b.description || autoDesc,
      inCount: b.inputPins.length,
      outCount: b.outputPins.length,
      icon: ICONS.cpu,
      isCustom: true,
      isBeingEdited: isEditingThis,
      onAdd: () => {
        addNodeFromTemplate('CUSTOM', { x: WORLD_WIDTH / 2 - 70, y: WORLD_HEIGHT / 2 - 30 }, b.id);
      },
      onDragStart: (e) => {
        if (isEditingThis) { e.preventDefault(); return; }
        e.dataTransfer.setData('application/json', JSON.stringify({ kind: 'CUSTOM', defId: b.id }));
        e.dataTransfer.effectAllowed = 'copy';
      },
      onRename: (newName) => { if (newName.trim()) renameCustomBlock(b.id, newName.trim()); },
      onEdit: () => editCustomBlock(b.id),
      onDelete: () => deleteCustomBlock(b.id),
      onDescriptionChange: (desc) => setCustomBlockDescription(b.id, desc),
    }));
  });
}

function renderSidebarItem(opts) {
  const item = el('div', 'sidebar-item'
    + (opts.isBeingEdited ? ' being-edited' : '')
    + (opts.disabled ? ' inventory-empty' : ''));
  item.draggable = !state.selectionMode && !opts.disabled;
  item.addEventListener('dragstart', (e) => {
    if (state.selectionMode || opts.disabled) { e.preventDefault(); return; }
    opts.onDragStart(e);
  });

  const grip = el('div', 'grip');
  grip.innerHTML = ICONS.grip;
  item.appendChild(grip);

  if (opts.icon) {
    const icon = el('div', 'block-icon');
    icon.innerHTML = opts.icon;
    item.appendChild(icon);
  }

  const labelBtn = el('button', 'sidebar-item-label');
  labelBtn.onclick = () => {
    if (state.selectionMode) return;
    opts.onAdd();
  };
  const nameDiv = el('div', 'name');
  nameDiv.textContent = opts.label;
  if (opts.isBeingEdited) {
    const badge = el('span', 'editing-badge');
    badge.textContent = 'editing';
    nameDiv.appendChild(badge);
  }
  labelBtn.appendChild(nameDiv);
  const descDiv = el('div', 'desc' + (opts.isCustom ? ' editable' : ''));
  descDiv.textContent = opts.description;
  if (opts.isCustom) {
    descDiv.title = 'Double-click to edit description';
    descDiv.addEventListener('click', (e) => e.stopPropagation());
    descDiv.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startDescEdit(item, opts, descDiv);
    });
  }
  labelBtn.appendChild(descDiv);
  item.appendChild(labelBtn);
  if (opts.inventoryCount !== undefined) {
    const count = el('span', 'inventory-count', { title: `${opts.inventoryCount} remaining` });
    count.textContent = opts.inventoryCount === Infinity ? '∞' : String(opts.inventoryCount);
    item.appendChild(count);
  }

  const badges = el('div', 'pin-badges');
  badges.innerHTML = `<span class="pin-badge pin-badge-in">${opts.inCount} in</span><span class="pin-badge pin-badge-out">${opts.outCount} out</span>`;
  item.appendChild(badges);

  if (opts.isCustom) {
    const actions = el('div', 'sidebar-actions');
    const renameBtn = el('button', 'action-btn rename', { title: 'Rename' });
    renameBtn.innerHTML = ICONS.pencil;
    renameBtn.onclick = (e) => { e.stopPropagation(); startNameEdit(item, opts); };
    const editBtn = el('button', 'action-btn edit', { title: 'Edit block logic' });
    editBtn.innerHTML = ICONS.checkSm;
    editBtn.onclick = (e) => { e.stopPropagation(); opts.onEdit(); };
    const delBtn = el('button', 'action-btn delete', { title: 'Delete block' });
    delBtn.innerHTML = ICONS.trashSm;
    delBtn.onclick = (e) => {
      e.stopPropagation();
      showConfirmDialog({
        title: `Delete "${opts.label}"?`,
        message: `Any instances of "${opts.label}" on the canvas are also removed. This cannot be undone.`,
        confirmLabel: 'Delete',
        destructive: true,
        onConfirm: () => opts.onDelete(),
      });
    };
    actions.appendChild(renameBtn);
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    item.appendChild(actions);
  }

  return item;
}

function startNameEdit(item, opts) {
  const labelBtn = item.querySelector('.sidebar-item-label');
  const oldHTML = labelBtn.innerHTML;
  item.classList.add('editing');
  labelBtn.innerHTML = '';
  const input = el('input', 'sidebar-input name-input', { value: opts.label, placeholder: opts.label });
  input.addEventListener('click', (e) => e.stopPropagation());
  input.focus();
  input.select();
  labelBtn.appendChild(input);
  const commit = () => {
    const v = input.value.trim();
    item.classList.remove('editing');
    renderSidebar();
    opts.onRename(v || opts.label);
  };
  const cancel = () => { item.classList.remove('editing'); renderSidebar(); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') cancel(); });
  input.addEventListener('blur', commit);
}

function startDescEdit(item, opts, descDiv) {
  const labelBtn = item.querySelector('.sidebar-item-label');
  item.classList.add('editing');
  descDiv.innerHTML = '';
  const input = el('input', 'sidebar-input mono', { value: opts.description, placeholder: 'Enter description...' });
  descDiv.appendChild(input);
  input.focus();
  input.select();
  const commit = () => {
    item.classList.remove('editing');
    if (opts.onDescriptionChange) opts.onDescriptionChange(input.value);
  };
  const cancel = () => { item.classList.remove('editing'); renderSidebar(); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') cancel(); });
  input.addEventListener('blur', commit);
}

function renderBottomBar() {
  const stats = document.getElementById('bottomStats');
  const actions = document.getElementById('bottomActions');
  document.getElementById('bottomBar').classList.toggle('puzzle-rush-active', Boolean(state.currentPuzzleRush));
  const isEditing = state.editingBlockId !== null;
  const isSelecting = state.selectionMode;
  const editingBlock = state.customBlocks.find(b => b.id === state.editingBlockId);

  stats.innerHTML = '';
  if (state.currentPuzzleRush) {
    const run = state.currentPuzzleRush;
    const difficultyStat = el('span', 'stat puzzle-rush-stat');
    difficultyStat.textContent = `Difficulty: ${run.difficulty.toUpperCase()}`;
    stats.appendChild(difficultyStat);
    stats.appendChild(el('div', 'divider'));
    const pointsStat = el('span', 'stat puzzle-rush-stat');
    pointsStat.textContent = `Total points: ${formatPuzzleRushPoints(run.totalPoints)}`;
    stats.appendChild(pointsStat);
    stats.appendChild(el('div', 'divider'));
    const timeStat = el('span', 'stat puzzle-rush-stat');
    timeStat.textContent = 'Time remaining: ';
    timeStat.appendChild(el('span', 'num', { id: 'puzzleRushTimeRemaining' }, formatPuzzleRushTime(run.timeRemainingMs)));
    stats.appendChild(timeStat);
  } else {
    const blocksStat = el('span', 'stat');
    blocksStat.innerHTML = `<span class="num">${state.nodes.length}</span> blocks`;
    stats.appendChild(blocksStat);
    stats.appendChild(el('div', 'divider'));
    const wiresStat = el('span', 'stat');
    wiresStat.innerHTML = `<span class="num">${state.connections.length}</span> wires`;
    stats.appendChild(wiresStat);
    if (state.currentPuzzle) {
      stats.appendChild(el('div', 'divider'));
      const puzzleStat = el('span', 'stat puzzle-status-label');
      puzzleStat.textContent = `${state.currentPuzzle.puzzle.title} · ${state.puzzleProgress[state.currentPuzzleId] ? 'Solved' : 'Not solved'}`;
      stats.appendChild(puzzleStat);
    } else if (state.currentProjectId) {
      stats.appendChild(el('div', 'divider'));
      const projectStat = el('span', 'stat project-status-label');
      projectStat.textContent = getCurrentProject() ? getCurrentProject().name : '';
      stats.appendChild(projectStat);
    }
    if (!state.currentPuzzle && isEditing) {
      stats.appendChild(el('div', 'divider'));
      const editStat = el('span', 'stat editing-label');
      editStat.textContent = 'editing ' + (editingBlock ? editingBlock.name : 'block');
      stats.appendChild(editStat);
    } else if (!state.currentPuzzle && isSelecting) {
      stats.appendChild(el('div', 'divider'));
      const selectionStat = el('span', 'stat editing-label');
      selectionStat.textContent = 'selecting block';
      stats.appendChild(selectionStat);
    }
  }

  actions.innerHTML = '';
  if (isEditing) {
    const cancelBtn = el('button', 'btn', { title: 'Discard changes and exit edit mode' });
    cancelBtn.innerHTML = ICONS.xSm + ' Cancel';
    cancelBtn.onclick = () => cancelEdit();
    const doneBtn = el('button', 'btn btn-primary', { title: 'Save changes back to this block and return to the canvas' });
    doneBtn.innerHTML = ICONS.check + ' Done';
    doneBtn.onclick = () => {
      const toggles = state.nodes.filter(n => n.kind === 'INPUT');
      const lamps = state.nodes.filter(n => n.kind === 'OUTPUT');
      if (toggles.length === 0 && lamps.length === 0) {
        showToast('Cannot save', 'The block needs at least one toggle (input) or lamp (output).', 'toast-error');
        return;
      }
      saveEditedBlock();
    };
    actions.appendChild(cancelBtn);
    actions.appendChild(doneBtn);
  } else if (isSelecting) {
    const cancelBtn = el('button', 'btn', { title: 'Cancel selection mode' });
    cancelBtn.innerHTML = ICONS.xSm + ' Cancel';
    cancelBtn.onclick = () => cancelSelectionMode();
    const doneBtn = el('button', 'btn btn-primary', { title: 'Build a block from the selection' });
    doneBtn.innerHTML = ICONS.check + ' Done';
    doneBtn.onclick = () => {
      if (!state.selectionRect) {
        showToast('Nothing selected', 'Drag a rectangle to select the circuit you want to build.', 'toast-error');
        return;
      }
      const selectedIds = getNodesInSelectionRect(state.selectionRect);
      if (selectedIds.size === 0) {
        showToast('Nothing selected', 'Drag a rectangle to select the circuit you want to build.', 'toast-error');
        return;
      }
      const name = state.selectionBlockName || nextBlockName(state.customBlocks);
      const description = state.selectionBlockDescription !== null
        ? state.selectionBlockDescription
        : 'Custom Block';
      buildSelectedBlock(name, description);
    };
    actions.appendChild(cancelBtn);
    actions.appendChild(doneBtn);
  } else if (state.currentPuzzleRush) {
    if (!state.currentPuzzleRush.submitted) {
      const forfeitBtn = el('button', 'btn', { title: 'Forfeit this Puzzle Rush puzzle' });
      forfeitBtn.innerHTML = ICONS.xSm + ' Forfeit';
      forfeitBtn.onclick = confirmForfeitPuzzleRush;
      actions.appendChild(forfeitBtn);
      const clearBtn = el('button', 'btn', { title: 'Clear the current Puzzle Rush circuit' });
      clearBtn.innerHTML = ICONS.trashSm + ' Clear';
      clearBtn.onclick = () => {
        if (state.nodes.length === 0 && state.connections.length === 0) return;
        showConfirmDialog({
          title: 'Clear circuit?',
          message: 'This removes all gates, toggles, lamps, and wires from the current circuit.',
          confirmLabel: 'Clear',
          destructive: true,
          onConfirm: () => {
            state.nodes = [];
            state.connections = [];
            state.pendingFrom = null;
            state.selectedNodeIds = new Set();
            wireInternals.clear();
            state.wireTransit = {};
            notify();
          },
        });
      };
      const submitBtn = el('button', 'btn btn-primary', { title: 'Submit this circuit for points' });
      submitBtn.innerHTML = ICONS.check + ' Submit';
      submitBtn.onclick = confirmSubmitPuzzleRush;
      actions.appendChild(clearBtn);
      actions.appendChild(submitBtn);
    }
  } else if (state.currentPuzzle) {
    const clearBtn = el('button', 'btn', { title: 'Clear the puzzle canvas' });
    clearBtn.innerHTML = ICONS.trashSm + ' Clear';
    clearBtn.onclick = () => {
      if (state.nodes.length === 0 && state.connections.length === 0) return;
      showConfirmDialog({
        title: 'Clear canvas?',
        message: 'This removes all nodes and connections from this puzzle canvas.',
        confirmLabel: 'Clear',
        destructive: true,
        onConfirm: () => {
          state.nodes = [];
          state.connections = [];
          state.pendingFrom = null;
          wireInternals.clear();
          state.wireTransit = {};
          notify();
        },
      });
    };
    const verifyBtn = el('button', 'btn btn-primary', { title: 'Check the circuit against the puzzle truth table' });
    verifyBtn.innerHTML = ICONS.check + ' Verify';
    verifyBtn.onclick = verifyCurrentPuzzle;
    actions.appendChild(clearBtn);
    actions.appendChild(verifyBtn);
  } else {
    const clearBtn = el('button', 'btn', { title: 'Clear the canvas (custom blocks are kept in the sidebar)' });
    clearBtn.innerHTML = ICONS.trashSm + ' Clear';
    clearBtn.onclick = () => {
      if (state.nodes.length === 0 && state.connections.length === 0) return;
      showConfirmDialog({
        title: 'Clear canvas?',
        message: `This removes ${state.nodes.length} node(s) and ${state.connections.length} connection(s) from the canvas. Custom blocks already built are kept in the sidebar.`,
        confirmLabel: 'Clear',
        destructive: true,
        onConfirm: () => {
          state.nodes = [];
          state.connections = [];
          state.pendingFrom = null;
          wireInternals.clear();
          state.wireTransit = {};
          notify();
          showToast('Canvas cleared');
        },
      });
    };
    const buildBtn = el('button', 'btn btn-primary', { title: 'Turn the canvas into a reusable block (canvas is cleared after)' });
    buildBtn.innerHTML = ICONS.hammer + ' Build';
    buildBtn.onclick = () => {
      const toggles = state.nodes.filter(n => n.kind === 'INPUT');
      const lamps = state.nodes.filter(n => n.kind === 'OUTPUT');
      if (toggles.length === 0 && lamps.length === 0) {
        showToast('Nothing to build', 'Add at least one toggle (input) or lamp (output) to your circuit.', 'toast-error');
        return;
      }
      showBuildDialog({
        defaultName: nextBlockName(state.customBlocks),
        defaultDescription: 'Custom Block',
        inputCount: toggles.length,
        outputCount: lamps.length,
        onBuild: (name, description) => {
          const id = buildCustomBlock(name, description);
          if (id) {
            const def = state.customBlocks.find(b => b.id === id);
            showToast('Block created', `${def ? def.name : ''} · ${toggles.length} in, ${lamps.length} out`);
          }
        },
      });
    };
    actions.appendChild(clearBtn);
    actions.appendChild(buildBtn);
  }
}
