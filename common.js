// ============================================================
// Common Utilities — shared across all modules
// ============================================================

// --- Safe DB helpers ---
async function dbGetAllSpacesSafe() {
  try { return await dbGetAll('spaces'); } catch(e) { return []; }
}

// --- Recursively collect IDs hidden inside spaces ---
function collectHiddenItems(spaces) {
  var hiddenModules = new Set();
  var hiddenSpaces = new Set();
  var processed = new Set();
  function collect(list) {
    var nested = [];
    list.forEach(function(s) {
      if (processed.has(s.id)) return; // already handled — prevents infinite recursion
      processed.add(s.id);
      (s.moduleIds || []).forEach(function(mid) { hiddenModules.add(mid); });
      (s.spaceIds || []).forEach(function(sid) { hiddenSpaces.add(sid); });
    });
    // Only recurse into unprocessed spaces that are referenced by others
    spaces.forEach(function(s) {
      if (hiddenSpaces.has(s.id) && !processed.has(s.id)) {
        nested.push(s);
      }
    });
    if (nested.length > 0) collect(nested);
  }
  collect(spaces);
  return { hiddenModules: hiddenModules, hiddenSpaces: hiddenSpaces };
}

// --- Sum all amount inputs in a container ---
function sumEntryAmounts(containerId) {
  var total = 0;
  document.querySelectorAll('#' + containerId + ' input[type="number"]').forEach(function(el) {
    total += parseFloat(el.value) || 0;
  });
  return total;
}

// --- Read entry lines (account + amount) from a container ---
function readEntryLinesFrom(containerId) {
  var lines = [];
  document.querySelectorAll('#' + containerId + ' .entry-row').forEach(function(row) {
    var account = row.querySelector('.combo-input').value.trim();
    var amount = parseFloat(row.querySelector('input[type="number"]').value) || 0;
    if (account && amount > 0) lines.push({ account: account, amount: amount });
  });
  return lines;
}

// --- Compute next order value for a new item (module or space) ---
async function computeNextOrder() {
  var allModules = await dbGetAll('modules');
  var allSpaces = await dbGetAllSpacesSafe();
  var maxModOrder = allModules.reduce(function(mx, m) { return Math.max(mx, m.order || 0); }, 0);
  var maxSpaceOrder = allSpaces.reduce(function(mx, s) { return Math.max(mx, s.order || 0); }, 0);
  return Math.max(maxModOrder, maxSpaceOrder) + 1;
}

// ============================================================
// Centralised Application State
// All mutable state lives here instead of bare global variables.
// ============================================================
var State = {
  // --- View navigation ---
  viewStack: [],

  // --- Account autocomplete ---
  accountsCache: [],
  wasEmptyBefore: new WeakMap(),

  // --- Account drag & drop ---
  dragSrcId: null,

  // --- Entry row drag & drop ---
  entryDragSource: null,

  // --- Card drag & drop ---
  cardDragSource: null,

  // --- Module editor ---
  editingModuleId: null,

  // --- Module detail view ---
  currentDetailModuleId: null,

  // --- Challenge start ---
  mode2Checked: new Set(),

  // --- Challenge run ---
  challengeQueue: [],
  challengeIndex: 0,
  challengeResults: [],
  challengeStartTime: 0,
  questionStartTime: 0,

  // --- Space management ---
  currentSpaceId: null,
  editingSpaceId: null,

  // --- Note images ---
  currentNoteImages: []
};
