// ============================================================
// View System
// ============================================================
// State.viewStack defined in common.js

function switchToView(viewName) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById('view-' + viewName);
  if (target) {
    target.classList.add('active');
    target.style.animation = 'none';
    target.offsetHeight;
    target.style.animation = '';
  }
  const fabContainer = document.getElementById('fabContainer');
  if (fabContainer) fabContainer.style.display = (viewName === 'list' || viewName === 'space') ? 'flex' : 'none';
}

function showView(viewName) {
  const cur = document.querySelector('.view.active');
  if (cur) {
    const curName = cur.id.replace('view-', '');
    if (curName !== viewName) {
      State.viewStack.push(curName);
    }
  }
  switchToView(viewName);
}

function goBack() {
  if (State.viewStack.length > 0) {
    switchToView(State.viewStack.pop());
  } else {
    switchToView('list');
  }
}

// ============================================================
// FAB Menu
// ============================================================
function toggleFabMenu() {
  const menu = document.getElementById('fabMenu');
  const btn = document.getElementById('fabBtn');
  const isOpen = menu.style.display !== 'none';
  menu.style.display = isOpen ? 'none' : 'flex';
  btn.classList.toggle('open', !isOpen);
  btn.textContent = isOpen ? '+' : '✕';
}
document.addEventListener('click', function(e) {
  const fabContainer = document.getElementById('fabContainer');
  if (!fabContainer || !fabContainer.contains(e.target)) {
    const menu = document.getElementById('fabMenu');
    const btn = document.getElementById('fabBtn');
    if (menu && menu.style.display !== 'none') {
      menu.style.display = 'none';
      btn.classList.remove('open');
      btn.textContent = '+';
    }
  }
});

// ============================================================
// Toast
// ============================================================
function toast(msg) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// ============================================================
// Ghost Autocomplete
// ============================================================
// accountsCache initialized in State (common.js)
async function loadAccountsCache() { State.accountsCache = await getAccounts(); }

function showGhost(input) {
  const wrap = input.parentElement;
  let ghost = wrap.querySelector('.combo-ghost');
  if (!ghost) { ghost = document.createElement('span'); ghost.className = 'combo-ghost'; wrap.appendChild(ghost); }
  const val = (input.value || '').toLowerCase();
  ghost.classList.remove('show');
  if (!val) return;
  // Find first account whose name starts with the typed prefix
  const match = State.accountsCache.find(a => a.name.toLowerCase().startsWith(val));
  if (match && match.name.toLowerCase() !== val) {
    ghost.textContent = match.name;
    ghost.classList.add('show');
  }
}

// Track which inputs were empty before each keypress
// wasEmptyBefore initialized in State (common.js)

document.addEventListener('keydown', function(e) {
  var el2 = e.target;
  if (el2.closest && el2.closest('.entry-row')) {
    // Remember empty state BEFORE this keydown
    State.wasEmptyBefore.set(el2, !el2.value);
  }
});

// ============================================================
// Keyboard Navigation: Enter to add row, Arrow keys to move
// ============================================================
document.addEventListener('keydown', function(e) {
  const el = e.target;
  const row = el.closest('.entry-row');
  if (!row) return;

  const container = row.parentElement;
  const containerId = container.id || '';

  // Determine paired containers (debit + credit) for cross-section navigation
  // Supports both base IDs and numbered groups: debitRows, debitRows-1, debitRows-2, etc.
  var pairedContainers = [container];
  var isChallenge = containerId.indexOf('challenge') === 0;
  var prefix = isChallenge ? 'challenge' : '';
  var suffix = '';

  if (containerId.indexOf('DebitRows') >= 0) {
    suffix = containerId.replace((isChallenge ? 'challengeDebitRows' : 'debitRows'), '');
    var creditId = prefix + 'CreditRows' + suffix;
    var creditEl = document.getElementById(creditId);
    if (creditEl) pairedContainers = [container, creditEl];
  } else if (containerId.indexOf('CreditRows') >= 0) {
    suffix = containerId.replace((isChallenge ? 'challengeCreditRows' : 'creditRows'), '');
    var debitId = prefix + 'DebitRows' + suffix;
    var debitEl = document.getElementById(debitId);
    if (debitEl) pairedContainers = [debitEl, container];
  }

  // Collect all rows & inputs from paired containers
  const allRows = [];
  const allInputs = [];
  pairedContainers.forEach(function(ct) {
    var rows = Array.from(ct.querySelectorAll('.entry-row'));
    rows.forEach(function(r) {
      allRows.push(r);
      r.querySelectorAll('input').forEach(function(inp) { allInputs.push(inp); });
    });
  });

  const inputIdx = allInputs.indexOf(el);
  // Rows only in current container (for backspace/enter)
  const currentContainerRows = Array.from(container.querySelectorAll('.entry-row'));

  // === TAB on combo-input: accept ghost ===
  if (e.key === 'Tab' && el.classList.contains('combo-input')) {
    const ghost = el.parentElement.querySelector('.combo-ghost');
    if (ghost && ghost.classList.contains('show')) {
      e.preventDefault();
      el.value = ghost.textContent;
      ghost.classList.remove('show');
      if (typeof updateBalance === 'function') updateBalance();
      if (typeof updateChallengeBalance === 'function') updateChallengeBalance();
      return;
    }
  }

  // === BACKSPACE on empty input: delete row (keep at least 1 per container) ===
  if (e.key === 'Backspace') {
    var wasEmpty = State.wasEmptyBefore.get(el);
    if (wasEmpty && currentContainerRows.length > 1) {
      e.preventDefault();
      var prevRow = row.previousElementSibling;
      var nextRow = row.nextElementSibling;
      var focusRow = prevRow || nextRow;
      row.remove();
      if (focusRow) {
        var fi = focusRow.querySelector('.combo-input');
        if (fi) { fi.focus(); fi.selectionStart = fi.value.length; }
      }
      if (typeof updateBalance === 'function') updateBalance();
      if (typeof updateChallengeBalance === 'function') updateChallengeBalance();
      return;
    }
  }

  // === ENTER: add new row after current row ===
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const newRow = document.createElement('div');
    newRow.className = 'entry-row';
    newRow.innerHTML = '<span class="drag-handle" draggable="true">⋮⋮</span><div class="combo-wrap"><input class="combo-input" placeholder="科目（中/英）" oninput="showGhost(this)"><span class="combo-ghost"></span></div>'
      + '<input type="number" placeholder="金额" step="0.01" oninput="onEntryInput(this)">';
    if (row.nextSibling) {
      container.insertBefore(newRow, row.nextSibling);
    } else {
      container.appendChild(newRow);
    }
    const newCombo = newRow.querySelector('.combo-input');
    if (newCombo) newCombo.focus();
    if (typeof updateBalance === 'function') updateBalance();
    if (typeof updateChallengeBalance === 'function') updateChallengeBalance();
    return;
  }

  // === ARROW KEYS: grid navigation ===
  // Build a 2D grid: sections (debit, credit) → rows → [combo, amount]
  var sections = [];
  pairedContainers.forEach(function(ct) {
    var secRows = [];
    ct.querySelectorAll('.entry-row').forEach(function(r) {
      var inputs = r.querySelectorAll('input');
      if (inputs.length >= 2) secRows.push([inputs[0], inputs[1]]); // [combo, amount]
    });
    if (secRows.length > 0) sections.push(secRows);
  });

  // Find current position in the grid: [secIdx, rowIdx, colIdx]
  var secIdx = -1, rowIdx = -1, colIdx = -1;
  for (var si = 0; si < sections.length; si++) {
    for (var ri = 0; ri < sections[si].length; ri++) {
      for (var ci = 0; ci < sections[si][ri].length; ci++) {
        if (sections[si][ri][ci] === el) { secIdx = si; rowIdx = ri; colIdx = ci; break; }
      }
      if (secIdx >= 0) break;
    }
    if (secIdx >= 0) break;
  }
  if (secIdx < 0) return;

  var sec = sections[secIdx];
  var maxCol = sec[0].length - 1; // 1 (0=combo, 1=amount)
  var totalSections = sections.length;

  // --- Left/Right: same row only ---
  if (e.key === 'ArrowRight') {
    if (colIdx < maxCol) { e.preventDefault(); sec[rowIdx][colIdx + 1].focus(); sec[rowIdx][colIdx + 1].setSelectionRange(9999, 9999); }
    // else: at rightmost — stay
  }
  if (e.key === 'ArrowLeft') {
    if (colIdx > 0) { e.preventDefault(); sec[rowIdx][colIdx - 1].focus(); sec[rowIdx][colIdx - 1].setSelectionRange(9999, 9999); }
    // else: at leftmost — stay
  }

  // --- Down: next row, same column ---
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (rowIdx < sec.length - 1) {
      // Next row in same section
      var nr = Math.min(rowIdx + 1, sec.length - 1);
      var nc = Math.min(colIdx, sec[nr].length - 1);
      sec[nr][nc].focus(); sec[nr][nc].setSelectionRange(9999, 9999);
    } else if (secIdx < totalSections - 1) {
      // First row of next section
      var ns = sections[secIdx + 1];
      var nc2 = Math.min(colIdx, ns[0].length - 1);
      ns[0][nc2].focus(); ns[0][nc2].setSelectionRange(9999, 9999);
    }
    // else: at very end — stay
  }

  // --- Up: previous row, same column ---
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (rowIdx > 0) {
      // Previous row in same section
      var pr = Math.max(rowIdx - 1, 0);
      var pc = Math.min(colIdx, sec[pr].length - 1);
      sec[pr][pc].focus(); sec[pr][pc].setSelectionRange(9999, 9999);
    } else if (secIdx > 0) {
      // Last row of previous section
      var ps = sections[secIdx - 1];
      var lastRow = ps.length - 1;
      var pc2 = Math.min(colIdx, ps[lastRow].length - 1);
      ps[lastRow][pc2].focus(); ps[lastRow][pc2].setSelectionRange(9999, 9999);
    }
    // else: at very beginning — stay
  }
});

