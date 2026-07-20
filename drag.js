// ============================================================
// Drag & Drop Systems (Entry Rows + Cards)
// Depends on: db.js, common.js, views.js
// ============================================================

// ========== ENTRY ROW DRAG (Editor & Challenge) ==========

function entryDragStart(e) {
  var handle = e.target.closest('.entry-row .drag-handle');
  if (!handle) return;
  var row = handle.closest('.entry-row');
  if (!row) return;
  var container = row.parentElement;
  State.entryDragSource = { row: row, containerId: container.id };
  row.classList.add('drag-src');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
}

function entryDragEnd(e) {
  document.querySelectorAll('.entry-row.drag-over, .entry-row.drag-src').forEach(function(el) {
    el.classList.remove('drag-over', 'drag-src');
  });
  State.entryDragSource = null;
}

function entryDragOver(e) {
  var row = e.target.closest('.entry-row');
  if (State.entryDragSource && row === State.entryDragSource.row) return;
  if (row) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    row.classList.add('drag-over');
  }
}

function entryDragLeave(e) {
  var row = e.target.closest('.entry-row');
  if (row) row.classList.remove('drag-over');
}

function entryDrop(e) {
  e.preventDefault();
  document.querySelectorAll('.entry-row.drag-over').forEach(function(el) { el.classList.remove('drag-over'); });
  if (!State.entryDragSource) return;
  var sourceRow = State.entryDragSource.row;
  var sourceContainerId = State.entryDragSource.containerId;

  var targetRow = e.target.closest('.entry-row');
  var targetContainer;
  if (targetRow) {
    targetContainer = targetRow.parentElement;
  } else {
    targetContainer = e.target.closest('[id^="debitRows"], [id^="creditRows"], [id^="challengeDebitRows"], [id^="challengeCreditRows"]');
  }

  if (!targetContainer || targetContainer === sourceRow) { _cleanupEntryDrag(); return; }

  if (sourceContainerId !== targetContainer.id) {
    var sourceContainer = document.getElementById(sourceContainerId);
    var sourceRows = sourceContainer ? sourceContainer.querySelectorAll('.entry-row') : [];
    if (sourceRows.length <= 1) {
      toast('每个区域至少保留一行。');
      _cleanupEntryDrag();
      return;
    }
  }

  if (targetRow && targetRow !== sourceRow) {
    targetContainer.insertBefore(sourceRow, targetRow.nextSibling);
  } else if (targetContainer !== sourceRow) {
    targetContainer.appendChild(sourceRow);
  }

  if (typeof updateBalance === 'function') updateBalance();
  if (typeof updateChallengeBalance === 'function') updateChallengeBalance();
  _cleanupEntryDrag();
}

function _cleanupEntryDrag() {
  document.querySelectorAll('.entry-row.drag-src').forEach(function(el) { el.classList.remove('drag-src'); });
  State.entryDragSource = null;
}

// Entry row event delegation
document.addEventListener('dragstart', function(e) {
  if (e.target.closest('.entry-row .drag-handle')) { entryDragStart(e); }
});
document.addEventListener('dragend', function(e) {
  document.querySelectorAll('.entry-row.drag-src, .entry-row.drag-over').forEach(function(el) {
    el.classList.remove('drag-src', 'drag-over');
  });
  if (State.entryDragSource) entryDragEnd(e);
});
document.addEventListener('dragover', function(e) {
  if (State.entryDragSource) {
    var targetEl = e.target.closest('.entry-row, [id^="debitRows"], [id^="creditRows"], [id^="challengeDebitRows"], [id^="challengeCreditRows"]');
    if (targetEl) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (targetEl.classList.contains('entry-row') && targetEl !== State.entryDragSource.row) {
        targetEl.classList.add('drag-over');
      }
    }
  }
});
document.addEventListener('dragleave', function(e) {
  if (State.entryDragSource && e.target.closest('.entry-row')) { entryDragLeave(e); }
});
document.addEventListener('drop', function(e) {
  if (State.entryDragSource && e.target.closest('.entry-row, [id^="debitRows"], [id^="creditRows"], [id^="challengeDebitRows"], [id^="challengeCreditRows"]')) {
    entryDrop(e);
  }
});

// ========== CARD DRAG (Main List & Space Interior) ==========

function cardDragStart(e) {
  var handle = e.target.closest('.card .card-drag-handle');
  if (!handle) return;
  var card = handle.closest('.card');
  if (!card) return;
  if (card.matches('[style*="dashed"]') || !(card.dataset.id || card.dataset.spaceId)) return;
  card.classList.add('drag-src');
  var cardId = card.dataset.id || card.dataset.spaceId;
  var cardType = card.dataset.id ? 'module' : 'space';
  State.cardDragSource = { id: cardId, type: cardType, element: card };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
}

function cardDragEnd(e) {
  document.querySelectorAll('.card.drag-over, .card.drag-src').forEach(function(el) {
    el.classList.remove('drag-over', 'drag-src');
  });
  State.cardDragSource = null;
}

function cardDragOver(e) {
  var card = e.target.closest('.card');
  if (!card) return;
  if (State.cardDragSource && (card === State.cardDragSource.element || card.matches('[style*="dashed"]'))) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  card.classList.add('drag-over');
}

function cardDragLeave(e) {
  var card = e.target.closest('.card');
  if (card) card.classList.remove('drag-over');
}

async function cardDrop(e) {
  e.preventDefault();
  document.querySelectorAll('.card.drag-over').forEach(function(el) { el.classList.remove('drag-over'); });
  if (!State.cardDragSource) return;

  var targetCard = e.target.closest('.card');
  if (!targetCard || targetCard === State.cardDragSource.element) return;
  if (targetCard.matches('[style*="dashed"]')) return;

  var grid = targetCard.closest('#cardGrid, #spaceModuleGrid');
  if (!grid) return;

  var sourceElement = State.cardDragSource.element;
  grid.insertBefore(sourceElement, targetCard.nextSibling);

  if (grid.id === 'cardGrid') {
    await _persistMainListOrder(grid);
  } else if (grid.id === 'spaceModuleGrid') {
    await _persistSpaceModuleOrder(grid);
  }

  State.cardDragSource = null;
}

async function _persistMainListOrder(grid) {
  var cards = Array.from(grid.querySelectorAll('.card:not([style*="dashed"])'));
  var order = 1;
  for (var i = 0; i < cards.length; i++) {
    var card = cards[i];
    var id = card.dataset.id || card.dataset.spaceId;
    if (!id) continue;
    if (card.dataset.id) {
      var mod = await dbGet('modules', id);
      if (mod) { mod.order = order++; await dbPut('modules', mod); }
    } else if (card.dataset.spaceId) {
      var sp = await dbGet('spaces', id);
      if (sp) { sp.order = order++; await dbPut('spaces', sp); }
    }
  }
  toast('排序已保存。');
}

async function _persistSpaceModuleOrder(grid) {
  var cards = Array.from(grid.querySelectorAll('.card[data-id]'));
  var orderedIds = cards.map(function(c) { return c.dataset.id; }).filter(Boolean);
  var space = await dbGet('spaces', State.currentSpaceId);
  if (!space) return;
  space.moduleIds = orderedIds;
  await dbPut('spaces', space);
  toast('排序已保存。');
}

// Card event delegation
document.addEventListener('dragstart', function(e) {
  if (e.target.closest('.card .card-drag-handle')) { cardDragStart(e); }
});
document.addEventListener('dragend', function(e) {
  if (State.cardDragSource) cardDragEnd(e);
});
document.addEventListener('dragover', function(e) {
  if (State.cardDragSource && e.target.closest('.card:not([style*="dashed"])')) { cardDragOver(e); }
});
document.addEventListener('dragleave', function(e) {
  if (State.cardDragSource && e.target.closest('.card')) { cardDragLeave(e); }
});
document.addEventListener('drop', function(e) {
  if (State.cardDragSource && e.target.closest('#cardGrid, #spaceModuleGrid')) { cardDrop(e); }
});
