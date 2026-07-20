// ============================================================
// Hierarchy & Drag (科目层级 + 拖拽排序 + 收展)
// Depends on: db.js, common.js, views.js, accounts.js
// ============================================================

// ========== MAIN LIST DRAG — PURE REORDER ONLY ==========
function dragStart(e, accId) {
  State.dragSrcId = accId;
  e.target.style.opacity = '0.4';
  e.dataTransfer.effectAllowed = 'move';
}

function dragEnd(e) {
  e.target.style.opacity = '1';
  document.querySelectorAll('.acc-row.drag-over').forEach(function(el) {
    el.classList.remove('drag-over');
  });
}

function dragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  var row = e.target.closest('.acc-row');
  if (!row) return;
  // Always show reorder indicator — never hierarchy
  row.classList.add('drag-over');
}

function dragLeave(e) {
  var row = e.target.closest('.acc-row');
  if (row) row.classList.remove('drag-over');
}

async function dragDrop(e, targetId) {
  e.preventDefault();
  document.querySelectorAll('.acc-row.drag-over').forEach(function(el) {
    el.classList.remove('drag-over');
  });
  if (!State.dragSrcId || State.dragSrcId === targetId) return;

  var srcId = State.dragSrcId;
  var all = await getAccounts();
  var srcIdx = all.findIndex(function(a) { return a.id === srcId; });
  var tgtIdx = all.findIndex(function(a) { return a.id === targetId; });
  if (srcIdx < 0 || tgtIdx < 0) return;

  // Pure reorder: move before target
  var moved = all.splice(srcIdx, 1)[0];
  all.splice(srcIdx < tgtIdx ? tgtIdx - 1 : tgtIdx, 0, moved);

  for (var i = 0; i < all.length; i++) {
    all[i].order = i + 1;
    await dbPut('accounts', all[i]);
  }
  await loadAccountsCache();
  await renderAccountsList();
  State.dragSrcId = null;
}

// ============================================================
// Hierarchy Editor (层级架构) — drag + button driven
// ============================================================

async function openHierarchyEditor() {
  document.getElementById('hierarchyOverlay').style.display = 'flex';
  document.getElementById('hierStatus').textContent = '';
  await renderHierarchyTree();
}

function closeHierarchyEditor() {
  document.getElementById('hierarchyOverlay').style.display = 'none';
  renderAccountsList();
}

async function renderHierarchyTree() {
  var accounts = await getAccounts();
  var tree = document.getElementById('hierarchyTree');
  if (!tree) return;

  var cats = ['资产', '负债', '所有者权益', '收入', '费用'];
  var html = '';

  cats.forEach(function(cat) {
    var catAccounts = accounts.filter(function(a) { return a.category === cat; });
    if (catAccounts.length === 0) return;
    html += '<div style="margin-bottom:10px;">'
      + '<strong style="font-size:0.85rem;color:var(--cyan-deep);">' + cat + '</strong>';

    var mains = catAccounts.filter(function(a) { return !a.parentId && !isContraAccount(a); });
    mains.forEach(function(a) {
      html += renderHierarchyItem(a, accounts, 0);
      var children = catAccounts.filter(function(c) { return c.parentId === a.id && !isContraAccount(c); });
      children.forEach(function(ch) {
        html += '<div class="hierarchy-child">' + renderHierarchyItem(ch, accounts, 1) + '</div>';
      });
      var contras = catAccounts.filter(function(c) { return c.parentId === a.id && isContraAccount(c); });
      contras.forEach(function(c) {
        html += '<div>' + renderHierarchyItem(c, accounts, 0) + '</div>';
      });
    });

    html += '</div>';
  });

  tree.innerHTML = html || '<p style="color:var(--text-light);">暂无科目。</p>';
}

function renderHierarchyItem(acc, allAccounts, depth) {
  var isContra = isContraAccount(acc);
  var isChild = acc.parentId && !isContra;

  var badgeHtml = '';
  if (isContra) {
    badgeHtml = '<span class="hier-badge contra-badge">备抵</span>';
  } else if (isChild) {
    badgeHtml = '<span class="hier-badge child-badge">子科目</span>';
  }

  var actionsHtml = '';
  if (!isContra) {
    if (isChild) {
      actionsHtml = '<button class="danger-action" onclick="event.stopPropagation();removeHierarchyChild(\'' + acc.id + '\')">取消层级</button>';
    } else {
      actionsHtml = '<button onclick="event.stopPropagation();pickHierarchyParent(\'' + acc.id + '\')">设为子科目</button>';
    }
  }

  return '<div class="hierarchy-item" data-hier-id="' + acc.id + '" draggable="true"'
    + ' ondragstart="hierDragStart(event,\'' + acc.id + '\')" ondragend="hierDragEnd(event)"'
    + ' ondragover="hierDragOver(event)" ondragleave="hierDragLeave(event)" ondrop="hierDrop(event,\'' + acc.id + '\')">'
    + '<span style="cursor:grab;color:#ccc;font-size:0.8rem;" draggable="false">⋮⋮</span>'
    + '<span class="hier-name">' + (isChild ? '└ ' : '') + escapeHTML(acc.name) + '</span>'
    + '<span class="hier-cat" draggable="false">' + acc.category + '</span>'
    + badgeHtml
    + (actionsHtml ? '<div class="hierarchy-actions" draggable="false">' + actionsHtml + '</div>' : '')
    + '</div>';
}

// --- Button-driven: pick parent via prompt ---
function pickHierarchyParent(childId) {
  dbGet('accounts', childId).then(function(child) {
    if (!child) return;
    getAccounts().then(function(allAccounts) {
      var candidates = allAccounts.filter(function(a) {
        return a.id !== childId && a.category === child.category && !isContraAccount(a) && !a.parentId;
      });
      if (candidates.length === 0) {
        var statusEl = document.getElementById('hierStatus');
        if (statusEl) { statusEl.textContent = '同类别下没有可用的父科目。'; setTimeout(function() { statusEl.textContent = ''; }, 2000); }
        return;
      }

      var msg = '选择「' + child.name + '」的父科目：\n\n';
      candidates.forEach(function(c, i) {
        msg += (i + 1) + '. ' + c.name + '\n';
      });
      msg += '\n输入序号（1-' + candidates.length + '），或输入 0 取消：';
      var answer = prompt(msg, '');
      if (!answer) return;
      var idx = parseInt(answer) - 1;
      if (idx >= 0 && idx < candidates.length) {
        setHierarchyParent(childId, candidates[idx].id);
      }
    });
  });
}

async function setHierarchyParent(childId, parentId) {
  var child = await dbGet('accounts', childId);
  if (!child) return;
  child.parentId = parentId;
  child.isContra = false;
  await dbPut('accounts', child);
  await loadAccountsCache();
  await renderHierarchyTree();
  var statusEl = document.getElementById('hierStatus');
  statusEl.textContent = '层级已更新。';
  setTimeout(function() { statusEl.textContent = ''; }, 1500);
}

async function removeHierarchyChild(childId) {
  var child = await dbGet('accounts', childId);
  if (!child) return;
  child.parentId = null;
  child.isContra = false;
  await dbPut('accounts', child);
  await loadAccountsCache();
  await renderHierarchyTree();
  var statusEl = document.getElementById('hierStatus');
  statusEl.textContent = '已取消层级。';
  setTimeout(function() { statusEl.textContent = ''; }, 1500);
}

// ========== HIERARCHY DRAG & DROP ==========
var _hierDragId = null;

function hierDragStart(e, accId) {
  // Prevent drag from firing on non-draggable children (buttons, badges)
  if (e.target.closest && e.target.closest('[draggable="false"]')) {
    e.preventDefault();
    return;
  }
  _hierDragId = accId;
  var item = e.target.closest('.hierarchy-item');
  if (item) item.classList.add('drag-src');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', accId);
}

function hierDragEnd(e) {
  document.querySelectorAll('.hierarchy-item.drag-src, .hierarchy-item.drag-over-hier').forEach(function(el) {
    el.classList.remove('drag-src', 'drag-over-hier');
  });
  _hierDragId = null;
}

function hierDragOver(e) {
  if (!_hierDragId) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  var item = e.target.closest('.hierarchy-item');
  // Clear all highlights first
  document.querySelectorAll('.hierarchy-item.drag-over-hier').forEach(function(el) {
    if (el !== item) el.classList.remove('drag-over-hier');
  });
  if (item && item.dataset.hierId !== _hierDragId) {
    item.classList.add('drag-over-hier');
  }
}

function hierDragLeave(e) {
  var item = e.target.closest('.hierarchy-item');
  // Only remove if we're actually leaving the item (not entering a child)
  var related = e.relatedTarget;
  if (item && (!related || !item.contains(related))) {
    item.classList.remove('drag-over-hier');
  }
}

function hierDrop(e, targetId) {
  e.preventDefault();
  document.querySelectorAll('.hierarchy-item.drag-over-hier').forEach(function(el) {
    el.classList.remove('drag-over-hier');
  });

  if (!_hierDragId || _hierDragId === targetId) { _hierDragId = null; return; }

  var srcId = _hierDragId;
  _hierDragId = null;

  Promise.all([dbGet('accounts', srcId), dbGet('accounts', targetId)]).then(function(results) {
    var child = results[0];
    var parent = results[1];
    if (!child || !parent) return;

    if (isContraAccount(child)) {
      var statusEl = document.getElementById('hierStatus');
      if (statusEl) { statusEl.textContent = '备抵科目不能设为子科目。'; setTimeout(function() { statusEl.textContent = ''; }, 2000); }
      return;
    }
    if (child.category !== parent.category) {
      var statusEl = document.getElementById('hierStatus');
      if (statusEl) { statusEl.textContent = '只能在同一类别下建立层级。'; setTimeout(function() { statusEl.textContent = ''; }, 2000); }
      return;
    }
    // Prevent circular hierarchy
    collectDescendantIds(srcId).then(function(descendantIds) {
      if (descendantIds.has(targetId)) {
        var statusEl = document.getElementById('hierStatus');
        if (statusEl) { statusEl.textContent = '不能将科目挂到自己的子科目下。'; setTimeout(function() { statusEl.textContent = ''; }, 2000); }
        return;
      }
      setHierarchyParent(srcId, targetId);
    });
  });
}

async function collectDescendantIds(accountId) {
  var ids = new Set();
  var all = await dbGetAll('accounts');
  var queue = [accountId];
  while (queue.length > 0) {
    var parentId = queue.shift();
    all.forEach(function(a) {
      if (a.parentId === parentId && !ids.has(a.id)) {
        ids.add(a.id);
        queue.push(a.id);
      }
    });
  }
  return ids;
}

// Close hierarchy overlay on background click
document.getElementById('hierarchyOverlay').addEventListener('click', function(e) {
  if (e.target === this) closeHierarchyEditor();
});

// ============================================================
// Collapse / Expand children in account list
// ============================================================
function toggleAccountChildren(parentId) {
  var btn = document.getElementById('btnToggleKids-' + parentId);
  if (!btn) return;
  var isCollapsed = btn.classList.contains('collapsed');

  // Only collapse hierarchy children, NOT contra accounts (备抵科目)
  var childRows = document.querySelectorAll('.acc-row.child-row[data-parent="' + parentId + '"]');
  childRows.forEach(function(row) {
    if (isCollapsed) {
      row.classList.remove('collapsed-kid');
    } else {
      row.classList.add('collapsed-kid');
    }
  });

  if (isCollapsed) {
    btn.classList.remove('collapsed');
    btn.textContent = '▼';
  } else {
    btn.classList.add('collapsed');
    btn.textContent = '▶';
  }
}
