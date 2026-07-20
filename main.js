// ============================================================
// Module Detail View
// ============================================================
// currentDetailModuleId initialized in State (common.js)

async function openDetail(id) {
  var mod = await dbGet('modules', id);
  if (!mod) return;
  mod = normalizeModule(mod);
  State.currentDetailModuleId = id;
  document.getElementById('detailTitle').textContent = mod.name || 'Untitled';
  document.getElementById('detailExamPoints').textContent = mod.examPoints || '';
  document.getElementById('detailScenario').textContent = mod.scenario || '';

  // Render each entry group as a complete block
  var groupsHtml = '';
  for (var g = 0; g < mod.entryGroups.length; g++) {
    var group = mod.entryGroups[g];
    if (mod.entryGroups.length > 1) {
      var label = group.label || ('借贷组合 ' + (g + 1));
      groupsHtml += '<div class="entry-group-label" style="margin-top:12px;">' + escapeHTML(label) + '</div>';
    }
    groupsHtml += '<div class="entry-lines--mb">'
      + group.debitLines.map(function(l) { return '借：' + escapeHTML(l.account) + ' <strong>' + l.amount.toFixed(2) + '</strong>'; }).join('<br>')
      + '<br>'
      + group.creditLines.map(function(l) { return '贷：' + escapeHTML(l.account) + ' <strong>' + l.amount.toFixed(2) + '</strong>'; }).join('<br>')
      + '</div>';
  }
  document.getElementById('detailEntryGroups').innerHTML = groupsHtml;
  document.getElementById('detailNote').textContent = mod.note || '（无批注）';
  renderDetailNoteImages(mod.noteImages || []);
  document.getElementById('detailCase').textContent = mod.case || '（无案例）';
  document.getElementById('detailAnswer').style.display = 'none';
  document.getElementById('btnToggleAnswer').textContent = '显示分录 ▾';
  showView('detail');
}

// Refresh detail view content without navigation (used after save from editor)
function refreshDetailContent(mod) {
  mod = normalizeModule(mod);
  document.getElementById('detailTitle').textContent = mod.name || 'Untitled';
  document.getElementById('detailExamPoints').textContent = mod.examPoints || '';
  document.getElementById('detailScenario').textContent = mod.scenario || '';

  var groupsHtml = '';
  for (var g = 0; g < mod.entryGroups.length; g++) {
    var group = mod.entryGroups[g];
    if (mod.entryGroups.length > 1) {
      var label = group.label || ('借贷组合 ' + (g + 1));
      groupsHtml += '<div class="entry-group-label" style="margin-top:12px;">' + escapeHTML(label) + '</div>';
    }
    groupsHtml += '<div class="entry-lines--mb">'
      + group.debitLines.map(function(l) { return '借：' + escapeHTML(l.account) + ' <strong>' + l.amount.toFixed(2) + '</strong>'; }).join('<br>')
      + '<br>'
      + group.creditLines.map(function(l) { return '贷：' + escapeHTML(l.account) + ' <strong>' + l.amount.toFixed(2) + '</strong>'; }).join('<br>')
      + '</div>';
  }
  document.getElementById('detailEntryGroups').innerHTML = groupsHtml;
  document.getElementById('detailNote').textContent = mod.note || '（无批注）';
  renderDetailNoteImages(mod.noteImages || []);
  document.getElementById('detailCase').textContent = mod.case || '（无案例）';
  document.getElementById('detailAnswer').style.display = 'none';
  document.getElementById('btnToggleAnswer').textContent = '显示分录 ▾';
}

function toggleAnswer() {
  const el = document.getElementById('detailAnswer');
  const btn = document.getElementById('btnToggleAnswer');
  const showing = el.style.display !== 'none';
  el.style.display = showing ? 'none' : 'block';
  btn.textContent = showing ? '显示分录 ▾' : '隐藏分录 ▴';
}

function editCurrentModule() {
  if (State.currentDetailModuleId) openEditorForModule(State.currentDetailModuleId);
}

// ============================================================
// Main List
// ============================================================
async function renderMainList() {
  const modules = await dbGetAll('modules');
  const spaces = await dbGetAllSpacesSafe();

  var hidden = collectHiddenItems(spaces);
  const visibleModules = modules.filter(m => !hidden.hiddenModules.has(m.id));
  const visibleSpaces = spaces.filter(s => !hidden.hiddenSpaces.has(s.id));

  const grid = document.getElementById('cardGrid');
  const empty = document.getElementById('emptyState');

  document.getElementById('statTotal').textContent = modules.length;

  if (visibleModules.length === 0 && visibleSpaces.length === 0) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  // Combine and sort by order for drag-to-reorder support
  var allVisibleItems = [];
  visibleSpaces.forEach(function(s) {
    allVisibleItems.push({ type: 'space', id: s.id, order: s.order || 0 });
  });
  visibleModules.forEach(function(m) {
    allVisibleItems.push({ type: 'module', id: m.id, order: m.order || 0 });
  });
  // Assign order to items that don't have one (migration for old data)
  var needsOrderFix = allVisibleItems.some(function(item) { return !item.order && item.order !== 0; });
  if (needsOrderFix) {
    allVisibleItems.forEach(function(item, i) {
      if (!item.order && item.order !== 0) {
        item.order = (i + 1) * 10;
        if (item.type === 'module') {
          var modToFix = modules.find(function(mm) { return mm.id === item.id; });
          if (modToFix) { modToFix.order = item.order; dbPut('modules', modToFix); }
        } else {
          var spToFix = spaces.find(function(ss) { return ss.id === item.id; });
          if (spToFix) { spToFix.order = item.order; dbPut('spaces', spToFix); }
        }
      }
    });
  }
  allVisibleItems.sort(function(a, b) { return (a.order || 0) - (b.order || 0); });

  const spaceCards = ''; // Merged into allVisibleItems below
  var renderedCards = allVisibleItems.map(function(item) {
    if (item.type === 'space') {
      var s = spaces.find(function(sp) { return sp.id === item.id; });
      if (!s) return '';
      var date = new Date(s.createdAt).toLocaleDateString('zh-CN', { month:'short', day:'numeric', year:'numeric' });
      return '<div class="card space-card" data-space-id="' + s.id + '">'
        + '<span class="card-drag-handle" draggable="true">⋮⋮</span>'
        + '<div class="card-body-flex" onclick="event.stopPropagation();openSpaceView(\'' + s.id + '\')">'
        + '<div class="space-header"><span class="accent-icon">' + ((s.level===3)?'📁':'📂') + '</span><span class="space-badge">' + ((s.level===3)?'三级':'二级') + '空间</span></div>'
        + '<h3>' + escapeHTML(s.name) + '</h3>'
        + '<div class="preview">' + (s.description ? escapeHTML(s.description.substring(0, 80)) : ((s.level===3) ? ((s.spaceIds||[]).length + ' 个空间') : ((s.moduleIds||[]).length + ' 个模块'))) + '</div>'
        + '<div class="meta"><span>' + date + '</span></div>'
        + '<div class="card-actions">'
        + '<button class="btn btn-outline btn-sm" onclick="event.stopPropagation();openSpaceEditPanel(\'' + s.id + '\')">编辑</button>'
        + '<button class="btn btn-danger btn-sm" onclick="event.stopPropagation();deleteSpaceCard(\'' + s.id + '\')">删除</button>'
        + '</div></div></div>';
    } else {
      var m = modules.find(function(mm) { return mm.id === item.id; });
      if (!m) return '';
      var preview = (m.examPoints || '').substring(0, 120).replace(/\n/g, ' ') + '...';
      var date = new Date(m.createdAt).toLocaleDateString('zh-CN', { month:'short', day:'numeric', year:'numeric' });
      return '<div class="card" data-id="' + m.id + '">'
        + '<span class="card-drag-handle" draggable="true">⋮⋮</span>'
        + '<div class="card-body-flex" onclick="openDetail(\'' + m.id + '\')">'
        + '<h3>' + escapeHTML(m.name || 'Untitled') + '</h3>'
        + '<div class="preview">' + escapeHTML(preview) + '</div>'
        + '<div class="meta"><span>' + date + '</span></div>'
        + '<div class="card-actions">'
        + '<button class="btn btn-outline btn-sm" onclick="event.stopPropagation();openEditorForModule(\'' + m.id + '\')">编辑</button>'
        + '<button class="btn btn-danger btn-sm" onclick="event.stopPropagation();deleteModuleCard(\'' + m.id + '\')">删除</button>'
        + '</div></div></div>';
    }
  }).join('');

  const newSpaceCard = `<div class="card new-space-card" onclick="openSpaceEditPanel(null)">
    <span class="accent-icon--xl">+</span>
    <span class="subtle-text">新建空间</span>
  </div>`;

  grid.innerHTML = renderedCards + newSpaceCard;

  // Update last challenge stat
  const records = await dbGetAll('records');
  if (records.length > 0) {
    records.sort((a,b) => new Date(b.date) - new Date(a.date));
    const last = records[0];
    document.getElementById('statLast').textContent = last.correctCount + '/' + last.totalCount + ' (' + Math.round(last.correctCount/last.totalCount*100) + '%)';
  }
}

async function deleteModuleCard(id) {
  if (!confirm('删除此模块？此操作不可撤销。')) return;
  await dbDelete('modules', id);
  await renderMainList();
  toast('模块已删除。');
}

async function deleteSpaceCard(id) {
  var s = await dbGet('spaces', id);
  if (!s) return;
  var name = s.name || '未命名';
  if (!confirm('删除空间「' + name + '」？此操作不可撤销，空间内的模块不会被删除。')) return;
  await dbDelete('spaces', id);
  await renderMainList();
  toast('空间已删除。');
}

// ============================================================
// Detail Note Images
// ============================================================
function renderDetailNoteImages(images) {
  var container = document.getElementById('detailNoteImages');
  if (!container) return;
  if (!images || images.length === 0) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = images.map(function(img) {
    return '<div style="position:relative;max-width:300px;border-radius:8px;overflow:hidden;border:1px solid #D5E8E4;">'
      + '<img src="' + img.data + '" style="width:100%;display:block;cursor:pointer;" onclick="this.style.maxWidth=this.style.maxWidth===\'100%\'?\'300px\':\'100%\'" title="点击放大/缩小">'
      + '</div>';
  }).join('');
}


