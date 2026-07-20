// ============================================================
// History
// ============================================================
async function renderHistory() {
  const records = await dbGetAll('records');
  records.sort((a, b) => new Date(b.date) - new Date(a.date));
  const list = document.getElementById('historyList');
  if (!list) return;

  if (records.length === 0) {
    list.innerHTML = '<div class="empty-state"><div class="icon">📭</div><p>暂无挑战记录。</p></div>';
    return;
  }

  list.innerHTML = records.map((r, i) => {
    const d = new Date(r.date);
    const ds = d.toLocaleDateString('zh-CN', { month:'short', day:'numeric' }) + ' ' +
               d.toLocaleTimeString('zh-CN', { hour:'2-digit', minute:'2-digit' });
    return `<div class="card history-card" onclick="toggleHistoryDetail(this, '${r.id}')">
      <div class="history-header">
        <span><strong>${ds}</strong></span>
        <span class="history-score">${r.correctCount}/${r.totalCount}</span>
        <span class="history-time">${formatTime(r.totalTime)}</span>
        <span class="history-expand">展开 ▾</span>
      </div>
      <div class="history-detail">
        ${(r.perQuestion||[]).map((q, j) => `
          <div class="result-row ${q.correct ? 'correct' : 'missed'} history-result-row">
            <span>${j+1}.</span>
            <span>${q.givenUp ? '(放弃)' : (q.correct ? '✅' : '❌')}</span>
            <span>${q.time != null ? q.time + 's' : ''}</span>
          </div>
        `).join('')}
      </div>
    </div>`;
  }).join('');
}

function toggleHistoryDetail(el, recordId) {
  const detail = el.querySelector('.history-detail');
  const showing = detail.style.display !== 'none';
  detail.style.display = showing ? 'none' : 'block';
  el.querySelector('span:last-child').textContent = showing ? '展开 ▾' : '收起 ▴';
}

// ============================================================
// Space Management
// ============================================================
// currentSpaceId, editingSpaceId initialized in State (common.js)
var _spaceIdStack = []; // tracks parent spaces for back navigation

async function renderSpaceContent(spaceId) {
  if (!spaceId) return;
  const space = await dbGet('spaces', spaceId);
  if (!space) return;
  const level = space.level || 2;
  document.getElementById('spaceViewTitle').textContent = (level === 3 ? '📁 ' : '📂 ') + (space.name || 'Untitled');
  // Show description if available
  var descEl = document.getElementById('spaceViewDesc');
  if (space.description) {
    descEl.textContent = space.description;
    descEl.style.display = 'block';
  } else {
    descEl.style.display = 'none';
  }

  const grid = document.getElementById('spaceModuleGrid');
  const empty = document.getElementById('spaceEmptyState');
  let html = '';

  if (level === 3) {
    // Level 3: show child spaces (level 2)
    const childSpaces = [];
    for (const sid of (space.spaceIds || [])) {
      const sp = await dbGet('spaces', sid);
      if (sp) childSpaces.push(sp);
    }
    if (childSpaces.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    html = childSpaces.map(s => {
      const date = new Date(s.createdAt).toLocaleDateString('zh-CN', { month:'short', day:'numeric' });
      return `<div class="card space-card" data-space-id="${s.id}">
        <span class="card-drag-handle" draggable="true">⋮⋮</span>
        <div class="card-body-flex" onclick="event.stopPropagation();openSpaceView('${s.id}')">
        <div class="space-header"><span class="accent-icon">📂</span><span class="space-badge">二级空间</span></div>
        <h3>${escapeHTML(s.name)}</h3>
        <div class="preview">${s.description ? escapeHTML(s.description.substring(0, 80)) : ((s.moduleIds||[]).length + ' 个模块')}</div>
        <div class="meta"><span>${date}</span></div>
        <div class="card-actions">
          <button class="btn btn-outline btn-sm" onclick="event.stopPropagation();openSpaceEditPanel('${s.id}')">编辑</button>
          <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();deleteSpaceFromParent('${s.id}')">删除</button>
        </div>
        </div>
      </div>`;
    }).join('');
  } else {
    // Level 2: show modules
    const modules = [];
    for (const mid of (space.moduleIds || [])) {
      const mod = await dbGet('modules', mid);
      if (mod) modules.push(mod);
    }
    if (modules.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    html = modules.map(m => {
      const preview = (m.examPoints || '').substring(0, 120).replace(/\n/g, ' ') + '...';
      return `<div class="card" data-id="${m.id}">
        <span class="card-drag-handle" draggable="true">⋮⋮</span>
        <div class="card-body-flex" onclick="openDetail('${m.id}')">
        <h3>${escapeHTML(m.name || 'Untitled')}</h3>
        <div class="preview">${escapeHTML(preview)}</div>
        <div class="card-actions">
          <button class="btn btn-outline btn-sm" onclick="event.stopPropagation();openEditorForModule('${m.id}')">编辑</button>
          <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();deleteModuleFromSpace('${m.id}')">删除</button>
        </div>
        </div>
      </div>`;
    }).join('');
  }
  grid.innerHTML = html;
}

async function deleteModuleFromSpace(moduleId) {
  if (!confirm('从空间中删除此模块？模块本身不会被删除，仅移出此空间。')) return;

  var space = await dbGet('spaces', State.currentSpaceId);
  if (!space) return;
  space.moduleIds = (space.moduleIds || []).filter(function(mid) { return mid !== moduleId; });
  await dbPut('spaces', space);
  toast('模块已移出空间。');
  await renderSpaceContent(State.currentSpaceId);
  await renderMainList();
}

async function openSpaceView(spaceId) {
  // Push current space onto stack so we can return to it
  if (State.currentSpaceId && State.currentSpaceId !== spaceId) {
    _spaceIdStack.push(State.currentSpaceId);
    State.viewStack.push('space');
  }
  State.currentSpaceId = spaceId;
  await renderSpaceContent(spaceId);
  showView('space');
}

async function deleteSpaceFromParent(spaceId) {
  var s = await dbGet('spaces', spaceId);
  if (!s) return;
  var name = s.name || '未命名';
  if (!confirm('删除二级空间「' + name + '」？此操作不可撤销，空间内的模块不会被删除。')) return;

  // Remove from parent level-3 space
  var parent = await dbGet('spaces', State.currentSpaceId);
  if (parent) {
    parent.spaceIds = (parent.spaceIds || []).filter(function(sid) { return sid !== spaceId; });
    await dbPut('spaces', parent);
  }
  await dbDelete('spaces', spaceId);
  toast('空间已删除。');
  await renderSpaceContent(State.currentSpaceId);
  await renderMainList();
}

function goBackFromSpace() {
  if (_spaceIdStack.length > 0) {
    // Return to parent space
    var prevId = _spaceIdStack.pop();
    State.currentSpaceId = prevId;
    State.viewStack.pop(); // discard the 'space' we pushed
    renderSpaceContent(prevId);
  } else {
    // Return to main list
    State.currentSpaceId = null;
    _spaceIdStack = [];
    goBack();
  }
}

async function openSpaceEditPanel(spaceId) {
  State.editingSpaceId = spaceId;
  document.getElementById('spaceEditTitle').textContent = spaceId ? '编辑空间' : '新建空间';
  document.getElementById('spaceNameInput').value = '';
  document.getElementById('spaceDescInput').value = '';

  let level = 2;
  let preselected = [];
  if (spaceId) {
    const space = await dbGet('spaces', spaceId);
    if (space) {
      document.getElementById('spaceNameInput').value = space.name || '';
      document.getElementById('spaceDescInput').value = space.description || '';
      level = space.level || 2;
      preselected = (space.level === 3 ? space.spaceIds : space.moduleIds) || [];
    }
  }
  document.getElementById('spaceLevel').value = level;
  await populateSpaceItems(level, preselected);
  document.getElementById('spaceEditOverlay').style.display = 'flex';
}

async function onSpaceLevelChange() {
  await populateSpaceItems(parseInt(document.getElementById('spaceLevel').value), []);
}

async function populateSpaceItems(level, preselected) {
  const label = document.getElementById('spaceSelectLabel');
  const selDiv = document.getElementById('spaceItemSelection');

  if (level === 2) {
    label.textContent = '选择模块';
    const modules = await dbGetAll('modules');
    const spaces = await dbGetAllSpacesSafe();

    // Collect module IDs already used in OTHER spaces (exclude current editing space)
    var usedModuleIds = new Set();
    spaces.forEach(function(s) {
      if (s.id === State.editingSpaceId) return; // skip self
      (s.moduleIds || []).forEach(function(mid) { usedModuleIds.add(mid); });
    });

    selDiv.innerHTML = modules.map(m => {
      // Skip modules already in another space, unless preselected (belongs to current space)
      if (usedModuleIds.has(m.id) && !preselected.includes(m.id)) return '';
      const checked = preselected.includes(m.id) ? ' checked' : '';
      const preview = (m.examPoints || '').substring(0, 60).replace(/\n/g, ' ');
      return `<label class="checklist-item">
        <input type="checkbox" value="${m.id}" data-type="module"${checked}>
        <span class="cl-name">📄 ${escapeHTML(m.name)}</span>
        <span class="cl-preview">— ${escapeHTML(preview)}</span>
      </label>`;
    }).join('');
  } else {
    label.textContent = '选择二级空间';
    const spaces = await dbGetAllSpacesSafe();
    // Collect space IDs already used in OTHER level-3 spaces
    var usedSpaceIds = new Set();
    spaces.forEach(function(s) {
      if (s.id === State.editingSpaceId) return; // skip self
      if ((s.level || 2) === 3) {
        (s.spaceIds || []).forEach(function(sid) { usedSpaceIds.add(sid); });
      }
    });

    const l2spaces = spaces.filter(s => (s.level || 2) === 2);
    selDiv.innerHTML = l2spaces.map(s => {
      // Skip level-2 spaces already in another level-3 space, unless preselected
      if (usedSpaceIds.has(s.id) && !preselected.includes(s.id)) return '';
      const checked = preselected.includes(s.id) ? ' checked' : '';
      return `<label class="checklist-item">
        <input type="checkbox" value="${s.id}" data-type="space"${checked}>
        <span class="cl-name">📂 ${escapeHTML(s.name)}</span>
        <span class="cl-preview">— ${(s.moduleIds||[]).length} 个模块</span>
      </label>`;
    }).join('');
  }
}

async function saveSpace() {
  const name = document.getElementById('spaceNameInput').value.trim();
  const description = document.getElementById('spaceDescInput').value.trim();
  if (!name) { toast('请输入空间名称。'); return; }
  const level = parseInt(document.getElementById('spaceLevel').value) || 2;
  const checked = Array.from(document.querySelectorAll('#spaceItemSelection input[type="checkbox"]:checked'));
  const ids = checked.map(cb => cb.value);
  if (ids.length === 0) { toast('请至少选择一项。'); return; }

  // Compute order for new spaces
  var newOrder;
  if (State.editingSpaceId) {
    var existingSpace = await dbGet('spaces', State.editingSpaceId);
    newOrder = (existingSpace && existingSpace.order) ? existingSpace.order : 0;
  } else {
    newOrder = await computeNextOrder();
  }

  const space = {
    id: State.editingSpaceId || crypto.randomUUID(),
    name, description, level,
    moduleIds: level === 2 ? ids : [],
    spaceIds: level === 3 ? ids : [],
    order: newOrder,
    createdAt: State.editingSpaceId ? ((await dbGet('spaces', State.editingSpaceId)) || {}).createdAt || new Date().toISOString() : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await dbPut('spaces', space);
  toast('空间已保存！');
  closeSpaceEditPanel();
  await renderMainList();
  // Refresh space view if currently inside this space
  if (State.currentSpaceId === space.id) {
    await renderSpaceContent(space.id);
  }
}

function closeSpaceEditPanel() {
  document.getElementById('spaceEditOverlay').style.display = 'none';
  // Refresh space view on close (in case modules were changed but not saved — no-op if nothing changed)
  if (State.currentSpaceId) {
    renderSpaceContent(State.currentSpaceId);
  }
  State.editingSpaceId = null;
}

// ============================================================
// Overlay close on background click
// ============================================================
document.getElementById('giveUpOverlay').addEventListener('click', function(e) {
  if (e.target === this) continueAfterGiveUp();
});
document.getElementById('spaceEditOverlay').addEventListener('click', function(e) {
  if (e.target === this) closeSpaceEditPanel();
});

// Reset Mode 2 checked set when entering challenge start
var _origRenderChallengeStart = renderChallengeStart;
renderChallengeStart = function() {
  State.mode2Checked = new Set();
  return _origRenderChallengeStart();
};

// ============================================================
// Init
// ============================================================
(async function init() {
  try {
    await openDB();
    await loadAccountsCache();
    await renderMainList();
  } catch (e) {
    console.error('Init failed:', e);
    document.getElementById('cardGrid').innerHTML = '<div class="empty-state"><div class="icon">⚠️</div><p>加载失败，请刷新页面重试。<br><small>' + e.message + '</small></p></div>';
  }
})();
