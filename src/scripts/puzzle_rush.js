/* ============================================================ PUZZLE RUSH */
const PUZZLE_RUSH_SETTINGS_STORAGE_KEY = 'logicBuilderPuzzleRushSettings';
const PUZZLE_RUSH_RUNS_STORAGE_KEY = 'logicBuilderPuzzleRushRuns';

const PUZZLE_RUSH_PROFILES = {
  easy: { gateRange: [2, 3], inputCount: 2, outputCount: 1, multiplier: 100 },
  medium: { gateRange: [4, 5], inputCount: 3, outputCount: 1, multiplier: 200 },
  hard: { gateRange: [6, 9], inputCount: 4, outputCount: 2, multiplier: 300 },
  extreme: { gateRange: [10, 19], inputCount: 5, outputCount: 3, multiplier: 400 },
};

const PUZZLE_RUSH_DIFFICULTIES = Object.keys(PUZZLE_RUSH_PROFILES);
const PUZZLE_RUSH_GATE_KINDS = ['AND', 'NOT', 'NAND', 'NOR', 'OR', 'XOR', 'XNOR'];
const PUZZLE_RUSH_RUN_SORT_DEFAULTS = {
  finishedAt: 'desc',
  durationMs: 'desc',
  difficulty: 'asc',
  totalPoints: 'desc',
};

function isPuzzleRushDifficulty(value) {
  return Object.prototype.hasOwnProperty.call(PUZZLE_RUSH_PROFILES, value);
}

function hasPuzzleRushRunId(run) {
  return typeof run.id === 'string' && run.id.trim().length > 0;
}

function isPuzzleRushRunRecord(run) {
  return run
    && typeof run === 'object'
    && !Array.isArray(run)
    && (run.id === undefined || run.id === null || typeof run.id === 'string')
    && Number.isFinite(run.finishedAt)
    && Number.isFinite(run.durationMs)
    && run.durationMs >= 0
    && isPuzzleRushDifficulty(run.difficulty)
    && Number.isFinite(run.totalPoints)
    && run.totalPoints >= 0;
}

function loadPuzzleRushRuns() {
  if (state.puzzleRushRunsLoaded) return;
  state.puzzleRushRunsLoaded = true;

  let serialized;
  try {
    serialized = localStorage.getItem(PUZZLE_RUSH_RUNS_STORAGE_KEY);
  } catch (error) {
    showToast('Runs unavailable', 'Saved Puzzle Rush runs could not be read from local storage.', 'toast-error');
    return;
  }
  if (!serialized) return;

  let savedRuns;
  try {
    savedRuns = JSON.parse(serialized);
  } catch (error) {
    showToast('Saved runs invalid', 'Saved Puzzle Rush runs could not be read.', 'toast-error');
    return;
  }
  if (!Array.isArray(savedRuns)) {
    showToast('Saved runs invalid', 'Saved Puzzle Rush runs were ignored.', 'toast-error');
    return;
  }

  const validRuns = savedRuns.filter(isPuzzleRushRunRecord);
  state.puzzleRushRuns = validRuns.map(run => ({
    ...(hasPuzzleRushRunId(run) ? { id: run.id } : {}),
    finishedAt: run.finishedAt,
    durationMs: run.durationMs,
    difficulty: run.difficulty,
    totalPoints: run.totalPoints,
  }));
  if (validRuns.length !== savedRuns.length) {
    showToast('Saved runs invalid', 'Some invalid Puzzle Rush runs were ignored.', 'toast-error');
  }
}

function persistPuzzleRushRuns() {
  try {
    localStorage.setItem(PUZZLE_RUSH_RUNS_STORAGE_KEY, JSON.stringify(state.puzzleRushRuns));
    return true;
  } catch (error) {
    showToast('Run save failed', 'Puzzle Rush run history could not be saved to local storage.', 'toast-error');
    return false;
  }
}

function saveCompletedPuzzleRushRun(run) {
  if (run.temporary || run.saved) return;
  loadPuzzleRushRuns();
  state.puzzleRushRuns.unshift({
    id: uid('puzzle-rush-run'),
    finishedAt: Date.now(),
    durationMs: run.durationMs === null
      ? Math.max(0, run.timeLimitMs - run.timeRemainingMs)
      : run.durationMs,
    difficulty: run.difficulty,
    totalPoints: run.totalPoints,
  });
  run.saved = true;
  persistPuzzleRushRuns();
}

function setPuzzleRushRunSort(key) {
  if (state.puzzleRushRunSortKey === key) {
    const defaultDirection = PUZZLE_RUSH_RUN_SORT_DEFAULTS[key];
    if (state.puzzleRushRunSortDirection === defaultDirection) {
      state.puzzleRushRunSortDirection = defaultDirection === 'asc' ? 'desc' : 'asc';
    } else {
      state.puzzleRushRunSortKey = null;
      state.puzzleRushRunSortDirection = null;
    }
  } else {
    state.puzzleRushRunSortKey = key;
    state.puzzleRushRunSortDirection = PUZZLE_RUSH_RUN_SORT_DEFAULTS[key];
  }
  notify();
}

function getSortedPuzzleRushRuns() {
  const runs = state.puzzleRushRuns.slice();
  const sortKey = state.puzzleRushRunSortKey;
  if (!sortKey) {
    return runs.sort((a, b) =>
      b.finishedAt - a.finishedAt || String(b.id || '').localeCompare(String(a.id || '')));
  }

  const direction = state.puzzleRushRunSortDirection === 'asc' ? 1 : -1;
  return runs.sort((a, b) => {
    const comparison = sortKey === 'difficulty'
      ? PUZZLE_RUSH_DIFFICULTIES.indexOf(a.difficulty) - PUZZLE_RUSH_DIFFICULTIES.indexOf(b.difficulty)
      : a[sortKey] - b[sortKey];
    if (comparison) return comparison * direction;
    if (sortKey !== 'finishedAt' && a.finishedAt !== b.finishedAt) return b.finishedAt - a.finishedAt;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

function renderPuzzleRushRunHistory() {
  const columns = [
    { key: 'finishedAt', label: 'FINISHED AT' },
    { key: 'durationMs', label: 'DURATION' },
    { key: 'difficulty', label: 'DIFFICULTY' },
    { key: 'totalPoints', label: 'TOTAL POINTS' },
  ];
  const headers = columns.map(column => {
    const sorted = state.puzzleRushRunSortKey === column.key;
    const arrow = sorted
      ? `<span class="puzzle-rush-sort-arrow" aria-hidden="true">${state.puzzleRushRunSortDirection === 'asc' ? '↑' : '↓'}</span>`
      : '';
    return `<button class="puzzle-rush-run-heading" type="button" data-sort-key="${column.key}" aria-pressed="${sorted}"><span>${column.label}</span>${arrow}</button>`;
  }).join('');
  const rows = getSortedPuzzleRushRuns().map(run => `
    <div class="puzzle-rush-run-row">
      <span>${new Date(run.finishedAt).toLocaleString()}</span>
      <span>${formatPuzzleRushTime(run.durationMs)}</span>
      <span>${run.difficulty.toUpperCase()}</span>
      <span>${formatPuzzleRushPoints(run.totalPoints)}</span>
    </div>
  `).join('');
  return `
    <section class="puzzle-rush-run-history">
      <div class="puzzle-rush-run-header">${headers}</div>
      ${rows || '<div class="puzzle-rush-runs-empty">No completed runs yet.</div>'}
    </section>
  `;
}

function getPuzzleRushPersonalBests() {
  const runs = state.puzzleRushRuns;
  return {
    totalPoints: runs.reduce((total, run) => total + run.totalPoints, 0),
    mostPointsInRun: runs.reduce((best, run) => Math.max(best, run.totalPoints), 0),
    mostPointsPerMinute: runs.reduce((best, run) => {
      if (run.durationMs <= 0) return best;
      const pointsPerMinute = run.totalPoints / (run.durationMs / 60000);
      return Number.isFinite(pointsPerMinute) ? Math.max(best, pointsPerMinute) : best;
    }, 0),
  };
}

function showPuzzleRushSettingsDialog() {
  loadPuzzleRushRuns();
  const personalBests = getPuzzleRushPersonalBests();
  const body = document.createElement('div');
  body.innerHTML = `
    <section class="puzzle-settings-category puzzle-rush-personal-bests">
      <h3>Personal best</h3>
      <div class="puzzle-rush-personal-best">
        <span class="puzzle-rush-personal-best-label">Total points</span>
        <strong class="puzzle-rush-personal-best-value">${formatPuzzleRushPoints(personalBests.totalPoints)}</strong>
      </div>
      <div class="puzzle-rush-personal-best">
        <span class="puzzle-rush-personal-best-label">Most points in a run</span>
        <strong class="puzzle-rush-personal-best-value">${formatPuzzleRushPoints(personalBests.mostPointsInRun)}</strong>
      </div>
      <div class="puzzle-rush-personal-best">
        <span class="puzzle-rush-personal-best-label">Most points per time</span>
        <strong class="puzzle-rush-personal-best-value">${formatPuzzleRushPoints(personalBests.mostPointsPerMinute)}</strong>
        <span class="puzzle-rush-personal-best-unit">pts/min</span>
      </div>
    </section>
    <section class="puzzle-settings-category">
      <h3>Runs</h3>
      <p>Export your completed runs or merge runs from a JSON backup.</p>
      <div class="puzzle-settings-actions">
        <button class="btn btn-sm" id="exportPuzzleRushRunsBtn" type="button">Export runs</button>
        <button class="btn btn-sm" id="importPuzzleRushRunsBtn" type="button">Import runs</button>
      </div>
    </section>
    <section class="puzzle-settings-category dangerous">
      <h3>Dangerous</h3>
      <p>Delete every saved Puzzle Rush run. This cannot be undone.</p>
      <button class="btn btn-sm btn-destructive" id="deletePuzzleRushRunsBtn" type="button">Delete all runs</button>
    </section>
  `;
  const dialog = showDialog({ title: 'Puzzle Rush settings', body, maxWidth: 'medium' });
  body.querySelector('#exportPuzzleRushRunsBtn').onclick = exportPuzzleRushRuns;
  body.querySelector('#importPuzzleRushRunsBtn').onclick = () => {
    dialog.close();
    choosePuzzleRushRunsImportFile();
  };
  body.querySelector('#deletePuzzleRushRunsBtn').onclick = () => {
    dialog.close();
    showConfirmDialog({
      title: 'Delete all Puzzle Rush runs?',
      message: 'This permanently deletes every saved run. This cannot be undone.',
      confirmLabel: 'Delete all runs',
      destructive: true,
      onConfirm: deleteAllPuzzleRushRuns,
    });
  };
}

function exportPuzzleRushRuns() {
  let url;
  try {
    const data = {
      format: 'logic-builder-puzzle-rush-runs',
      version: 1,
      exportedAt: new Date().toISOString(),
      runs: state.puzzleRushRuns,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `logic-builder-puzzle-rush-runs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Runs exported', `${state.puzzleRushRuns.length} run(s) saved to a JSON file.`);
  } catch (error) {
    showToast('Run export failed', 'Puzzle Rush runs could not be exported.', 'toast-error');
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

function choosePuzzleRushRunsImportFile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  input.addEventListener('change', () => {
    importPuzzleRushRunsFromJson(input.files && input.files[0]);
  });
  document.body.appendChild(input);
  input.click();
  input.remove();
}

function isPuzzleRushRunsBackup(data) {
  return data
    && typeof data === 'object'
    && !Array.isArray(data)
    && data.format === 'logic-builder-puzzle-rush-runs'
    && data.version === 1
    && Array.isArray(data.runs)
    && data.runs.every(isPuzzleRushRunRecord);
}

function importPuzzleRushRunsFromJson(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(String(reader.result));
    } catch (error) {
      showToast('Run import failed', 'Choose a valid Puzzle Rush runs JSON file.', 'toast-error');
      return;
    }
    if (!isPuzzleRushRunsBackup(data)) {
      showToast('Run import failed', 'The file does not contain valid Puzzle Rush runs.', 'toast-error');
      return;
    }
    applyPuzzleRushRunsImport(data.runs);
  };
  reader.onerror = () => {
    showToast('Run import failed', 'The selected runs file could not be read.', 'toast-error');
  };
  reader.readAsText(file);
}

function applyPuzzleRushRunsImport(importedRuns) {
  loadPuzzleRushRuns();
  const additions = [];
  let duplicates = 0;
  importedRuns.forEach(run => {
    const candidateHasId = hasPuzzleRushRunId(run);
    const existingRuns = [...state.puzzleRushRuns, ...additions];
    const duplicate = existingRuns.some(existing => {
      const existingHasId = hasPuzzleRushRunId(existing);
      return candidateHasId && existingHasId
        ? run.id === existing.id
        : run.finishedAt === existing.finishedAt;
    });
    if (duplicate) {
      duplicates += 1;
      return;
    }
    additions.push({
      ...(candidateHasId ? { id: run.id } : {}),
      finishedAt: run.finishedAt,
      durationMs: run.durationMs,
      difficulty: run.difficulty,
      totalPoints: run.totalPoints,
    });
  });

  state.puzzleRushRuns = [...additions, ...state.puzzleRushRuns];
  const saved = persistPuzzleRushRuns();
  notify();
  if (saved) {
    showToast('Runs imported', `${additions.length} run(s) imported; ${duplicates} duplicate(s) ignored.`);
  }
}

function deleteAllPuzzleRushRuns() {
  try {
    localStorage.removeItem(PUZZLE_RUSH_RUNS_STORAGE_KEY);
  } catch (error) {
    showToast('Run delete failed', 'Saved Puzzle Rush runs could not be deleted.', 'toast-error');
    return;
  }
  state.puzzleRushRuns = [];
  state.puzzleRushRunsLoaded = true;
  notify();
  showToast('Runs deleted', 'All saved Puzzle Rush runs were deleted.');
}

function loadPuzzleRushSettings() {
  let serialized;
  try {
    serialized = localStorage.getItem(PUZZLE_RUSH_SETTINGS_STORAGE_KEY);
  } catch (error) {
    showToast('Settings unavailable', 'Puzzle Rush settings could not be read from local storage.', 'toast-error');
    return null;
  }
  if (!serialized) return null;

  let settings;
  try {
    settings = JSON.parse(serialized);
  } catch (error) {
    showToast('Saved settings invalid', 'Saved Puzzle Rush settings could not be read.', 'toast-error');
    return null;
  }
  if (!settings || typeof settings !== 'object') {
    showToast('Saved settings invalid', 'Saved Puzzle Rush settings were ignored.', 'toast-error');
    return null;
  }

  const timeLimitMinutes = Number(settings.timeLimitMinutes);
  if (!Number.isFinite(timeLimitMinutes) || timeLimitMinutes < 1
    || !Number.isSafeInteger(Math.round(timeLimitMinutes * 60000))
    || !isPuzzleRushDifficulty(settings.difficulty)) {
    showToast('Saved settings invalid', 'Saved Puzzle Rush settings were ignored.', 'toast-error');
    return null;
  }
  return { timeLimitMinutes, difficulty: settings.difficulty };
}

function savePuzzleRushSettings(settings) {
  try {
    localStorage.setItem(PUZZLE_RUSH_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    showToast('Settings save failed', 'Puzzle Rush settings could not be saved to local storage.', 'toast-error');
  }
}

function randomPuzzleRushItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function generatePuzzleRushPuzzle(difficulty) {
  const profile = PUZZLE_RUSH_PROFILES[difficulty];
  if (!isPuzzleRushDifficulty(difficulty)) throw new Error(`Unknown Puzzle Rush difficulty: ${difficulty}`);

  const [minimumGates, maximumGates] = profile.gateRange;
  const gateCount = minimumGates + Math.floor(Math.random() * (maximumGates - minimumGates + 1));
  const rowCount = 2 ** profile.inputCount;

  for (let attempt = 0; attempt < 1000; attempt++) {
    const inputNodes = Array.from({ length: profile.inputCount }, (_, index) =>
      createNode('INPUT', { x: 0, y: 0 }, { name: String(index) }));
    const outputNodes = Array.from({ length: profile.outputCount }, (_, index) =>
      createNode('OUTPUT', { x: 0, y: 0 }, { name: String(index) }));

    const gateKinds = [];
    for (let index = 0; index < gateCount; index++) {
      let kind;
      do {
        kind = randomPuzzleRushItem(PUZZLE_RUSH_GATE_KINDS);
      } while (kind === 'NOT' && gateKinds[index - 1] === 'NOT');
      gateKinds.push(kind);
    }

    const gateNodes = gateKinds.map(kind => createNode(kind, { x: 0, y: 0 }));
    const solutionNodes = [...inputNodes, ...gateNodes, ...outputNodes];
    const solutionConnections = [];
    const usedInputIds = new Set();
    const gateSignals = [];

    gateNodes.forEach((gate, gateIndex) => {
      const inputSignals = inputNodes.map(node => ({ nodeId: node.id, pinId: 'out' }));
      const unusedInputSignals = inputSignals.filter(signal => !usedInputIds.has(signal.nodeId));

      if (gate.inputs.length === 1) {
        let source;
        if (unusedInputSignals.length && gateIndex % 2 === 0) {
          source = randomPuzzleRushItem(unusedInputSignals);
        } else if (gateSignals.length) {
          const recentSignals = gateSignals.slice(-Math.min(4, gateSignals.length));
          source = randomPuzzleRushItem(recentSignals);
        } else {
          source = randomPuzzleRushItem(inputSignals);
        }
        if (inputNodes.some(node => node.id === source.nodeId)) usedInputIds.add(source.nodeId);
        solutionConnections.push({
          id: uid('rush-solution'),
          fromNode: source.nodeId,
          fromPin: source.pinId,
          toNode: gate.id,
          toPin: gate.inputs[0].id,
        });
      } else {
        let firstSource;
        let secondSource;
        if (gateIndex === 0) {
          const shuffled = inputSignals.slice().sort(() => Math.random() - 0.5);
          firstSource = shuffled[0];
          secondSource = shuffled[1];
        } else {
          const recentSignals = gateSignals.slice(-Math.min(5, gateSignals.length));
          const branchSignals = recentSignals.length ? recentSignals : inputSignals;
          firstSource = randomPuzzleRushItem(branchSignals);
          if (unusedInputSignals.length) {
            secondSource = randomPuzzleRushItem(unusedInputSignals);
          } else {
            const alternatives = [...inputSignals, ...recentSignals]
              .filter(signal => signal.nodeId !== firstSource.nodeId);
            secondSource = alternatives.length
              ? randomPuzzleRushItem(alternatives)
              : randomPuzzleRushItem(inputSignals);
          }
          if (secondSource.nodeId === firstSource.nodeId) {
            const replacement = [...inputSignals, ...recentSignals]
              .find(signal => signal.nodeId !== firstSource.nodeId);
            if (replacement) secondSource = replacement;
          }
        }

        [firstSource, secondSource].forEach((source, pinIndex) => {
          if (inputNodes.some(node => node.id === source.nodeId)) usedInputIds.add(source.nodeId);
          solutionConnections.push({
            id: uid('rush-solution'),
            fromNode: source.nodeId,
            fromPin: source.pinId,
            toNode: gate.id,
            toPin: gate.inputs[pinIndex].id,
          });
        });
      }

      gateSignals.push({ nodeId: gate.id, pinId: gate.outputs[0].id });
    });

    inputNodes.forEach((inputNode, inputIndex) => {
      if (usedInputIds.has(inputNode.id)) return;
      const gate = gateNodes[(inputIndex + 1) % gateNodes.length];
      const replacement = solutionConnections.find(connection =>
        connection.toNode === gate.id && gate.inputs.some(pin => pin.id === connection.toPin));
      if (replacement) {
        replacement.fromNode = inputNode.id;
        replacement.fromPin = 'out';
      } else {
        solutionConnections.push({
          id: uid('rush-solution'),
          fromNode: inputNode.id,
          fromPin: 'out',
          toNode: gate.id,
          toPin: gate.inputs[0].id,
        });
      }
      usedInputIds.add(inputNode.id);
    });

    const inputRows = Array.from({ length: rowCount }, (_, rowIndex) =>
      Array.from({ length: profile.inputCount }, (_, inputIndex) =>
        Boolean((rowIndex >> (profile.inputCount - inputIndex - 1)) & 1)));

    const gateTruthTables = new Map(gateNodes.map(gate => [gate.id, []]));
    inputRows.forEach(inputs => {
      const overrides = new Map(inputNodes.map((node, index) => [node.id, inputs[index]]));
      const result = evaluateGraph([...inputNodes, ...gateNodes], solutionConnections, overrides, []);
      gateNodes.forEach(gate => {
        gateTruthTables.get(gate.id).push(
          Boolean(result.nodeOutputs[gate.id] && result.nodeOutputs[gate.id][gate.outputs[0].id])
        );
      });
    });

    const outputCandidates = [];
    const seenOutputFunctions = new Set();
    gateNodes.forEach(gate => {
      const values = gateTruthTables.get(gate.id);
      if (!values || values.every(value => value === values[0])) return;
      const signature = values.map(value => value ? '1' : '0').join('');
      if (seenOutputFunctions.has(signature)) return;
      seenOutputFunctions.add(signature);
      outputCandidates.push({ nodeId: gate.id, pinId: gate.outputs[0].id });
    });
    if (outputCandidates.length < profile.outputCount) continue;

    const selectedOutputSignals = [];
    while (selectedOutputSignals.length < profile.outputCount) {
      const candidateIndex = Math.floor(Math.random() * outputCandidates.length);
      selectedOutputSignals.push(outputCandidates.splice(candidateIndex, 1)[0]);
    }
    outputNodes.forEach((node, index) => {
      const source = selectedOutputSignals[index];
      solutionConnections.push({
        id: uid('rush-solution'),
        fromNode: source.nodeId,
        fromPin: source.pinId,
        toNode: node.id,
        toPin: 'in',
      });
    });

    gateNodes.forEach((gate, gateIndex) => {
      const hasOutgoing = solutionConnections.some(connection =>
        connection.fromNode === gate.id && connection.toNode !== gate.id);
      if (hasOutgoing) return;

      if (gateIndex + 1 < gateNodes.length) {
        const downstream = gateNodes[gateIndex + 1];
        const openPin = downstream.inputs.find(pin => !solutionConnections.some(connection =>
          connection.toNode === downstream.id && connection.toPin === pin.id));
        solutionConnections.push({
          id: uid('rush-solution'),
          fromNode: gate.id,
          fromPin: gate.outputs[0].id,
          toNode: downstream.id,
          toPin: openPin ? openPin.id : downstream.inputs[0].id,
        });
      } else {
        const output = outputNodes[gateIndex % outputNodes.length];
        solutionConnections.push({
          id: uid('rush-solution'),
          fromNode: gate.id,
          fromPin: gate.outputs[0].id,
          toNode: output.id,
          toPin: 'in',
        });
      }
    });

    const truthTable = inputRows.map(inputs => {
      const overrides = new Map(inputNodes.map((node, index) => [node.id, inputs[index]]));
      const result = evaluateGraph(solutionNodes, solutionConnections, overrides, []);
      const outputs = outputNodes.map(node =>
        Boolean(result.nodeInputs[node.id] && result.nodeInputs[node.id].in));
      return [...inputs, ...outputs];
    });

    return {
      title: 'Puzzle Rush',
      input_count: profile.inputCount,
      output_count: profile.outputCount,
      truth_table: truthTable,
      solutionNodes,
      solutionConnections,
      forfeited: false,
    };
  }

  throw new Error(`Could not generate a non-degenerate Puzzle Rush puzzle for ${difficulty}.`);
}

function startPuzzleRushRun(options) {
  if (!isPuzzleRushDifficulty(options.difficulty)
    || !Number.isSafeInteger(options.timeLimitMs) || options.timeLimitMs <= 0) {
    showToast('Invalid run settings', 'Choose a valid difficulty and a time limit greater than zero.', 'toast-error');
    return;
  }

  const returnSnapshot = {
    nodes: state.nodes,
    connections: state.connections,
    customBlocks: state.customBlocks,
    zoom: state.zoom,
  };
  state.currentPuzzle = null;
  state.currentPuzzleId = null;
  state.currentProjectId = null;
  state.currentPuzzleRush = {
    difficulty: options.difficulty,
    timeLimitMs: options.timeLimitMs,
    timeRemainingMs: options.timeLimitMs,
    durationMs: null,
    totalPoints: 0,
    temporary: Boolean(options.temporary),
    saved: false,
    puzzle: generatePuzzleRushPuzzle(options.difficulty),
    started: false,
    submitted: false,
    lastTimerTickAt: null,
    timerId: null,
    returnSnapshot,
  };
  state.nodes = [];
  state.connections = [];
  state.customBlocks = [];
  state.pendingFrom = null;
  state.editingBlockId = null;
  state.stashedNodes = [];
  state.stashedConnections = [];
  state.selectionMode = false;
  state.selectionRect = null;
  state.selectedNodeIds = new Set();
  state.zoom = 1;
  state.wireTransit = {};
  wireInternals.clear();
  state.graphOutputMemory.clear();
  state.view = 'puzzle-rush-game';
  closeAllDialogs();
  notify();
  showPuzzleTruthTableWindow();
  showPuzzleRushIntroDialog();
}

function isPuzzleRushLocked() {
  return Boolean(state.currentPuzzleRush && state.currentPuzzleRush.submitted);
}

function startPuzzleRushTimer() {
  const run = state.currentPuzzleRush;
  if (!run || run.started || run.submitted) return;
  run.started = true;
  run.lastTimerTickAt = performance.now();
  run.timerId = setInterval(tickPuzzleRushTimer, 16);
  updatePuzzleRushTimerDisplay();
}

function formatPuzzleRushTime(timeMs) {
  const milliseconds = Math.max(0, Math.ceil(timeMs));
  const minutes = Math.floor(milliseconds / 60000);
  const seconds = Math.floor(milliseconds / 1000) % 60;
  const remainder = milliseconds % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(remainder).padStart(3, '0')}`;
}

function formatPuzzleRushPoints(points) {
  return String(Number(points.toFixed(2)));
}

function updatePuzzleRushTimerDisplay() {
  const timer = document.getElementById('puzzleRushTimeRemaining');
  if (timer && state.currentPuzzleRush) {
    timer.textContent = formatPuzzleRushTime(state.currentPuzzleRush.timeRemainingMs);
  }
}

function puzzleRushTimerIsPaused() {
  const dialogRoot = document.getElementById('dialogRoot');
  const contextMenu = document.getElementById('editorContextMenu');
  return state.view !== 'puzzle-rush-game'
    || document.visibilityState === 'hidden'
    || Boolean(dialogRoot && dialogRoot.childElementCount)
    || Boolean(contextMenu && !contextMenu.classList.contains('hidden'));
}

function tickPuzzleRushTimer() {
  const run = state.currentPuzzleRush;
  if (!run || !run.started || run.submitted) return;
  const now = performance.now();
  const elapsed = now - run.lastTimerTickAt;
  run.lastTimerTickAt = now;
  if (puzzleRushTimerIsPaused()) return;

  run.timeRemainingMs = Math.max(0, run.timeRemainingMs - elapsed);
  updatePuzzleRushTimerDisplay();
  if (run.timeRemainingMs <= 0) submitPuzzleRushCircuit(true);
}

function showPuzzleRushIntroDialog() {
  const body = document.createElement('div');
  body.innerHTML = `
    <p>Edit to start the timer</p>
    <div class="dialog-actions">
      <button class="btn btn-primary" id="puzzleRushIntroOk" type="button">OK</button>
    </div>
  `;
  const dialog = showDialog({
    title: 'Puzzle Rush',
    body,
    maxWidth: 'small',
    dismissible: false,
  });
  body.querySelector('#puzzleRushIntroOk').onclick = () => dialog.close();
}

function confirmSubmitPuzzleRush() {
  const run = state.currentPuzzleRush;
  if (!run || run.submitted) return;
  const terminals = getPuzzleRushTerminals(run);
  if (!terminals.countsMatch) {
    showPuzzleRushTerminalCountError(run, terminals);
    return;
  }
  showConfirmDialog({
    title: 'Submit circuit?',
    message: 'You will not be able to edit this circuit anymore.',
    confirmLabel: 'Submit',
    onConfirm: () => submitPuzzleRushCircuit(false),
  });
}

function orderedPuzzleRushTerminals(nodes) {
  const sequential = nodes.every(node =>
    /^\d+$/.test(node.name || '')
    && node.name === String(Number(node.name))
    && Number.isSafeInteger(Number(node.name))
    && Number(node.name) < nodes.length
  ) && new Set(nodes.map(node => Number(node.name))).size === nodes.length;
  return sequential
    ? nodes.slice().sort((a, b) => Number(a.name) - Number(b.name))
    : nodes;
}

function getPuzzleRushTerminals(run) {
  const inputs = orderedPuzzleRushTerminals(state.nodes.filter(node => node.kind === 'INPUT'));
  const outputs = orderedPuzzleRushTerminals(state.nodes.filter(node => node.kind === 'OUTPUT'));
  return {
    inputs,
    outputs,
    countsMatch: inputs.length === run.puzzle.input_count && outputs.length === run.puzzle.output_count,
  };
}

function showPuzzleRushTerminalCountError(run, terminals) {
  showToast(
    'Incorrect input/output count',
    `This puzzle requires ${run.puzzle.input_count} input(s) and ${run.puzzle.output_count} output(s); your circuit has ${terminals.inputs.length} input(s) and ${terminals.outputs.length} output(s).`,
    'toast-error'
  );
}

function calculatePuzzleRushResult(run) {
  const puzzle = run.puzzle;
  const terminals = getPuzzleRushTerminals(run);
  const { inputs, outputs, countsMatch } = terminals;
  const multiplier = PUZZLE_RUSH_PROFILES[run.difficulty].multiplier;
  const pointsPerRow = multiplier / puzzle.truth_table.length;
  const rows = puzzle.truth_table.map(targetRow => {
    const inputValues = targetRow.slice(0, puzzle.input_count).map(Boolean);
    const overrides = new Map(inputs.map((node, index) => [node.id, Boolean(inputValues[index])]));
    const result = evaluateGraph(state.nodes, state.connections, overrides, state.customBlocks);
    const expectedOutputs = targetRow.slice(puzzle.input_count).map(Boolean);
    const actualOutputs = Array.from({ length: puzzle.output_count }, (_, index) => {
      const output = outputs[index];
      return output ? Boolean(result.nodeInputs[output.id] && result.nodeInputs[output.id].in) : null;
    });
    const correct = countsMatch && actualOutputs.every((value, index) =>
      value !== null && value === expectedOutputs[index]);
    return {
      inputs: inputValues,
      expectedOutputs,
      actualOutputs,
      correct,
      points: run.puzzle.forfeited ? 0 : (correct ? pointsPerRow : -pointsPerRow),
    };
  });
  const correctRows = rows.filter(row => row.correct).length;
  const incorrectRows = rows.length - correctRows;
  const points = run.puzzle.forfeited
    ? 0
    : Math.max(0, ((correctRows - incorrectRows) / rows.length) * multiplier);
  run.totalPoints += points;
  return {
    rows,
    correctRows,
    incorrectRows,
    points,
    totalPoints: run.totalPoints,
    countsMatch,
    actualInputCount: inputs.length,
    actualOutputCount: outputs.length,
  };
}

function renderPuzzleRushResultTable(puzzle, result) {
  const inputHeaders = Array.from({ length: puzzle.input_count }, (_, index) => `<th>I${index}</th>`);
  const outputHeaders = Array.from({ length: puzzle.output_count }, (_, index) =>
    `<th>O${index} expected</th><th>O${index} yours</th>`);
  const rows = result.rows.map(row => `
    <tr class="${row.correct ? 'truth-row-correct' : 'truth-row-incorrect'}">
      ${row.inputs.map(value => `<td>${value ? 1 : 0}</td>`).join('')}
      ${row.expectedOutputs.map((value, index) => `
        <td>${value ? 1 : 0}</td>
        <td>${row.actualOutputs[index] === null ? '—' : row.actualOutputs[index] ? 1 : 0}</td>
      `).join('')}
      <td>${row.correct ? 'Correct' : 'Incorrect'}</td>
      <td>${row.points > 0 ? '+' : ''}${formatPuzzleRushPoints(row.points)}</td>
    </tr>
  `).join('');
  return `
    <div class="truth-table-scroll">
      <table class="truth-table">
        <thead><tr>${inputHeaders.join('')}${outputHeaders.join('')}<th>Result</th><th>Points</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function submitPuzzleRushCircuit(timedOut) {
  const run = state.currentPuzzleRush;
  if (!run || run.submitted) return;
  if (!timedOut) {
    const terminals = getPuzzleRushTerminals(run);
    if (!terminals.countsMatch) {
      showPuzzleRushTerminalCountError(run, terminals);
      return;
    }
  }
  run.submitted = true;
  const result = calculatePuzzleRushResult(run);
  if (timedOut && run.timerId !== null) {
    clearInterval(run.timerId);
    run.timerId = null;
  }
  if (timedOut) saveCompletedPuzzleRushRun(run);
  notify();

  const body = document.createElement('div');
  body.innerHTML = `
    <p>This puzzle: ${result.correctRows} correct row(s), ${result.incorrectRows} incorrect row(s).</p>
    ${result.countsMatch ? '' : `<p>This puzzle requires ${run.puzzle.input_count} input(s) and ${run.puzzle.output_count} output(s); your circuit has ${result.actualInputCount} input(s) and ${result.actualOutputCount} output(s).</p>`}
    <p>Points this puzzle: <strong>${formatPuzzleRushPoints(result.points)}</strong> · Total points: <strong>${formatPuzzleRushPoints(result.totalPoints)}</strong></p>
    ${renderPuzzleRushResultTable(run.puzzle, result)}
    <div class="dialog-actions">
      <button class="btn btn-primary" id="${timedOut ? 'puzzleRushContinueBtn' : 'puzzleRushNextBtn'}" type="button">${timedOut ? 'Continue' : 'Next'}</button>
    </div>
  `;
  const dialog = showDialog({
    title: 'Puzzle result',
    body,
    maxWidth: 'medium',
    dismissible: false,
  });
  if (timedOut) {
    body.querySelector('#puzzleRushContinueBtn').onclick = () => {
      dialog.close();
      showPuzzleRushCompleteDialog(run.totalPoints);
    };
  } else {
    body.querySelector('#puzzleRushNextBtn').onclick = () => {
      dialog.close();
      startNextPuzzleRushPuzzle();
    };
  }
}

function showPuzzleRushCompleteDialog(totalPoints) {
  const body = document.createElement('div');
  body.innerHTML = `
    <p>Time is up.</p>
    <div class="puzzle-rush-completion-score">
      <span>Total points earned</span>
      <strong>${formatPuzzleRushPoints(totalPoints)}</strong>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-primary" id="puzzleRushFinishBtn" type="button">OK</button>
    </div>
  `;
  const dialog = showDialog({
    title: 'Puzzle Rush complete',
    body,
    maxWidth: 'small',
    dismissible: false,
  });
  body.querySelector('#puzzleRushFinishBtn').onclick = () => {
    dialog.close();
    finishPuzzleRushRun();
  };
}

function forceFinishPuzzleRushRun() {
  const run = state.currentPuzzleRush;
  if (!run || run.submitted) return;
  run.durationMs = run.started ? Math.max(0, run.timeLimitMs - run.timeRemainingMs) : 0;
  run.timeRemainingMs = 0;
  updatePuzzleRushTimerDisplay();
  submitPuzzleRushCircuit(true);
}

function startNextPuzzleRushPuzzle() {
  const run = state.currentPuzzleRush;
  if (!run) return;
  const truthWindow = document.getElementById('puzzleTruthTableWindow');
  if (truthWindow) truthWindow.remove();
  run.puzzle = generatePuzzleRushPuzzle(run.difficulty);
  run.submitted = false;
  run.lastTimerTickAt = performance.now();
  state.nodes = [];
  state.connections = [];
  state.customBlocks = [];
  state.pendingFrom = null;
  state.selectedNodeIds = new Set();
  state.zoom = 1;
  state.wireTransit = {};
  wireInternals.clear();
  state.graphOutputMemory.clear();
  notify();
  showPuzzleTruthTableWindow();
}

function confirmCancelPuzzleRush() {
  if (!state.currentPuzzleRush) {
    showMainMenu();
    return;
  }
  showConfirmDialog({
    title: 'Cancel Puzzle Rush?',
    message: 'Cancel this run? Its points and progress will be discarded.',
    confirmLabel: 'Cancel run',
    destructive: true,
    onConfirm: finishPuzzleRushRun,
  });
}

function finishPuzzleRushRun() {
  const run = state.currentPuzzleRush;
  if (!run) return;
  if (run.timerId !== null) clearInterval(run.timerId);
  const truthWindow = document.getElementById('puzzleTruthTableWindow');
  if (truthWindow) truthWindow.remove();
  closeAllDialogs();
  state.nodes = run.returnSnapshot.nodes;
  state.connections = run.returnSnapshot.connections;
  state.customBlocks = run.returnSnapshot.customBlocks;
  state.zoom = run.returnSnapshot.zoom;
  state.currentPuzzleRush = null;
  state.pendingFrom = null;
  state.editingBlockId = null;
  state.stashedNodes = [];
  state.stashedConnections = [];
  state.selectionMode = false;
  state.selectionRect = null;
  state.selectedNodeIds = new Set();
  state.wireTransit = {};
  wireInternals.clear();
  state.graphOutputMemory.clear();
  state.view = 'puzzle-rush';
  notify();
}

function spawnPuzzleRushSolution() {
  const run = state.currentPuzzleRush;
  if (!run || isPuzzleRushLocked() || !run.puzzle.solutionNodes || !run.puzzle.solutionConnections) return;

  const sourceNodes = run.puzzle.solutionNodes;
  const sourceConnections = run.puzzle.solutionConnections;
  const depthCache = new Map();
  const sourceById = new Map(sourceNodes.map(node => [node.id, node]));

  function getDepth(nodeId, visiting) {
    if (depthCache.has(nodeId)) return depthCache.get(nodeId);
    if (visiting.has(nodeId)) return 0;
    const node = sourceById.get(nodeId);
    if (!node) return 0;
    if (node.kind === 'INPUT') {
      depthCache.set(nodeId, 0);
      return 0;
    }
    if (node.kind === 'OUTPUT') {
      const inputs = sourceConnections.filter(connection => connection.toNode === nodeId);
      const depth = inputs.length
        ? 1 + Math.max(...inputs.map(connection => getDepth(connection.fromNode, new Set([...visiting, nodeId]))))
        : 0;
      depthCache.set(nodeId, depth);
      return depth;
    }
    visiting.add(nodeId);
    const inputs = sourceConnections.filter(connection => connection.toNode === nodeId);
    const depth = inputs.length
      ? 1 + Math.max(...inputs.map(connection => getDepth(connection.fromNode, visiting)))
      : 1;
    visiting.delete(nodeId);
    depthCache.set(nodeId, depth);
    return depth;
  }

  const depthGroups = new Map();
  sourceNodes.forEach(node => {
    const depth = getDepth(node.id, new Set());
    if (!depthGroups.has(depth)) depthGroups.set(depth, []);
    depthGroups.get(depth).push(node);
  });

  const nodes = sourceNodes.map(node => {
    const depth = getDepth(node.id, new Set());
    const group = depthGroups.get(depth);
    const index = group.indexOf(node);
    const y = 120 + index * 150;
    const clone = {
      ...node,
      position: { x: 120 + depth * 180, y },
      inputs: node.inputs.map(pin => ({ ...pin })),
      outputs: node.outputs.map(pin => ({ ...pin })),
    };
    if (clone.kind === 'INPUT') clone.state = false;
    return clone;
  });
  const connections = sourceConnections.map(connection => ({ ...connection }));

  state.nodes = nodes;
  state.connections = connections;
  state.customBlocks = [];
  state.pendingFrom = null;
  state.selectedNodeIds = new Set();
  state.selectionRect = null;
  state.zoom = 1;
  state.wireTransit = {};
  wireInternals.clear();
  state.graphOutputMemory.clear();
  startPuzzleRushTimer();
  notify();
  showToast('Solution spawned', 'The generated solution circuit has been placed on the canvas.');
}

function confirmForfeitPuzzleRush() {
  const run = state.currentPuzzleRush;
  if (!run || run.submitted || run.puzzle.forfeited) return;
  showConfirmDialog({
    title: 'Forfeit this puzzle?',
    message: 'This will place the generated solution on the canvas. This puzzle will award zero points regardless of the result.',
    confirmLabel: 'Forfeit',
    destructive: true,
    onConfirm: () => {
      run.puzzle.forfeited = true;
      spawnPuzzleRushSolution();
    },
  });
}
