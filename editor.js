// ============================================================
// Module Editor — Multi-Entry-Group Support
// Depends on: db.js, common.js, views.js
// Drag system → see drag.js
// ============================================================
// editingModuleId initialized in State (common.js)

// --- Container ID helper ---
function getContainerId(side, groupIdx) {
  var base = side === 'debit' ? 'debitRows' : 'creditRows';
  return groupIdx === 0 ? base : base + '-' + groupIdx;
}

// --- Migrate old-format modules ---
function normalizeModule(mod) {
  if (!mod) return mod;
  if (!mod.entryGroups) {
    mod.entryGroups = [{ debitLines: mod.debitLines || [], creditLines: mod.creditLines || [] }];
  }
  return mod;
}

function countEntryGroups() {
  var container = document.getElementById('entryGroupsContainer');
  return container ? container.querySelectorAll('.entry-group').length : 0;
}

// --- Render a single entry group (HTML string) ---
function renderEntryGroup(idx) {
  var debitId = getContainerId('debit', idx);
  var creditId = getContainerId('credit', idx);
  var deleteBtn = idx > 0
    ? '<button class="btn-delete-group" onclick="deleteEntryGroup(' + idx + ')" title="删除此借贷组合">&times;</button>'
    : '';

  var reorderBtns = '<span class="group-reorder">'
    + '<button class="btn-group-move" onclick="moveGroupUp(' + idx + ')" title="上移">▲</button>'
    + '<button class="btn-group-move" onclick="moveGroupDown(' + idx + ')" title="下移">▼</button>'
    + '</span>';

  return '<div class="entry-group" data-group="' + idx + '">'
    + '<div class="entry-group-header">'
    + '<input class="entry-group-name-input" id="groupLabel-' + idx + '"'
    + ' placeholder="借贷组合 ' + (idx + 1) + '" oninput="onGroupLabelChange(' + idx + ')"'
    + ' title="给这个借贷组合命名，如：成本结转">'
    + reorderBtns
    + deleteBtn
    + '</div>'
    + '<div class="section-heading">借方科目</div>'
    + '<div id="' + debitId + '">' + makeEntryRow() + '</div>'
    + '<button class="btn btn-ghost btn-sm btn-ghost-accent" onclick="addEntryRowToGroup(' + idx + ',\'debit\')">+ 添加借方行</button>'
    + '<div class="section-heading">贷方科目</div>'
    + '<div id="' + creditId + '">' + makeEntryRow() + '</div>'
    + '<button class="btn btn-ghost btn-sm btn-ghost-accent" onclick="addEntryRowToGroup(' + idx + ',\'credit\')">+ 添加贷方行</button>'
    + '<div class="group-balance" id="groupBalance-' + idx + '"></div>'
    + '</div>';
}

function onGroupLabelChange(idx) {
  // Placeholder — label is read on save via readAllEntryGroups()
}

// --- Fill rows for a specific group ---
function fillGroupRows(idx, debitLines, creditLines, label) {
  var labelEl = document.getElementById('groupLabel-' + idx);
  if (labelEl && label) { labelEl.value = label; }

  function fill(containerId, lines) {
    var container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = (lines && lines.length > 0)
      ? lines.map(function(l) {
          return '<div class="entry-row">'
            + '<span class="drag-handle" draggable="true">⋮⋮</span>'
            + '<div class="combo-wrap"><input class="combo-input" value="' + escapeHTML(l.account) + '" oninput="showGhost(this)"><span class="combo-ghost"></span></div>'
            + '<input type="number" value="' + l.amount + '" step="0.01" oninput="onEntryInput(this)">'
            + '</div>';
        }).join('')
      : makeEntryRow();
  }
  fill(getContainerId('debit', idx), debitLines);
  fill(getContainerId('credit', idx), creditLines);
}

// --- Rebuild all groups from data array ---
function rebuildEntryGroups(groupsData) {
  var container = document.getElementById('entryGroupsContainer');
  if (!container) return;
  container.innerHTML = '';
  for (var i = 0; i < groupsData.length; i++) {
    container.insertAdjacentHTML('beforeend', renderEntryGroup(i));
    if (groupsData[i]) {
      fillGroupRows(i, groupsData[i].debitLines, groupsData[i].creditLines, groupsData[i].label);
    }
  }
  updateAddGroupButton();
  updateBalance();
}

// --- Group CRUD ---
function addEntryGroup() {
  var total = countEntryGroups();
  if (total >= 5) { toast('最多支持 5 个借贷组合。'); return; }
  var groupsData = readAllEntryGroups();
  groupsData.push({ debitLines: [], creditLines: [] });
  rebuildEntryGroups(groupsData);
}

function deleteEntryGroup(idx) {
  var total = countEntryGroups();
  if (total <= 1) { toast('至少保留一个借贷组合。'); return; }
  var groupsData = readAllEntryGroups();
  groupsData.splice(idx, 1);
  rebuildEntryGroups(groupsData);
}

function moveGroupUp(idx) {
  if (idx <= 0) return;
  var groupsData = readAllEntryGroups();
  var tmp = groupsData[idx - 1];
  groupsData[idx - 1] = groupsData[idx];
  groupsData[idx] = tmp;
  rebuildEntryGroups(groupsData);
}

function moveGroupDown(idx) {
  var groupsData = readAllEntryGroups();
  if (idx >= groupsData.length - 1) return;
  var tmp = groupsData[idx + 1];
  groupsData[idx + 1] = groupsData[idx];
  groupsData[idx] = tmp;
  rebuildEntryGroups(groupsData);
}

function addEntryRowToGroup(idx, side) {
  var containerId = getContainerId(side, idx);
  var container = document.getElementById(containerId);
  if (!container) return;
  var newRow = document.createElement('div');
  newRow.className = 'entry-row';
  newRow.innerHTML = '<span class="drag-handle" draggable="true">⋮⋮</span>'
    + '<div class="combo-wrap"><input class="combo-input" placeholder="科目（中/英）" oninput="showGhost(this)"><span class="combo-ghost"></span></div>'
    + '<input type="number" placeholder="金额" step="0.01" oninput="onEntryInput(this)">';
  container.appendChild(newRow);
  var newCombo = newRow.querySelector('.combo-input');
  if (newCombo) newCombo.focus();
  updateBalance();
}

function updateAddGroupButton() {
  var btn = document.getElementById('btnAddGroup');
  if (btn) { btn.disabled = countEntryGroups() >= 5; }
}

// --- Read all entry groups from DOM ---
function readAllEntryGroups() {
  var groups = [];
  var container = document.getElementById('entryGroupsContainer');
  if (!container) return groups;
  var groupEls = container.querySelectorAll('.entry-group');
  groupEls.forEach(function(groupEl) {
    var idx = parseInt(groupEl.getAttribute('data-group'));
    var labelEl = document.getElementById('groupLabel-' + idx);
    groups.push({
      label: (labelEl && labelEl.value || '').trim(),
      debitLines: readEntryLinesFrom(getContainerId('debit', idx)),
      creditLines: readEntryLinesFrom(getContainerId('credit', idx))
    });
  });
  return groups;
}

// ============================================================
// Core editor functions
// ============================================================

function resetEditor() {
  State.editingModuleId = null;
  document.getElementById('modName').value = '';
  document.getElementById('modExamPoints').value = '';
  document.getElementById('modScenario').value = '';
  document.getElementById('modNote').value = '';
  document.getElementById('modCase').value = '';
  State.currentNoteImages = [];
  renderNoteImagePreview();
  document.getElementById('editModuleId').style.display = 'none';
  document.getElementById('editorMode').textContent = '新建模块';
  rebuildEntryGroups([{ debitLines: [], creditLines: [] }]);
}

function makeEntryRow() {
  return `<div class="entry-row">
    <span class="drag-handle" draggable="true">⋮⋮</span>
    <div class="combo-wrap"><input class="combo-input" placeholder="科目（中/英）" oninput="showGhost(this)"><span class="combo-ghost"></span></div>
    <input type="number" placeholder="金额" step="0.01" oninput="onEntryInput(this)">
  </div>`;
}

function onEntryInput(el) {
  var challengeView = document.getElementById('view-challenge');
  if (challengeView && challengeView.classList.contains('active')) {
    if (typeof updateChallengeBalance === 'function') updateChallengeBalance();
  } else {
    updateBalance();
  }
}

function updateBalance() {
  var groups = readAllEntryGroups();
  var totalDeb = 0, totalCre = 0;

  for (var i = 0; i < groups.length; i++) {
    var gDeb = groups[i].debitLines.reduce(function(s, l) { return s + l.amount; }, 0);
    var gCre = groups[i].creditLines.reduce(function(s, l) { return s + l.amount; }, 0);
    totalDeb += gDeb;
    totalCre += gCre;
    var display = document.getElementById('groupBalance-' + i);
    if (display) {
      var ok = Math.abs(gDeb - gCre) < 0.001;
      display.innerHTML = '组内：借方 <strong>' + gDeb.toFixed(2) + '</strong> = 贷方 <strong>' + gCre.toFixed(2) + '</strong> '
        + (ok ? '<span class="balance-ok">✅</span>' : '<span class="balance-bad">❌</span>');
    }
  }

  var overall = document.getElementById('overallBalance');
  if (overall) {
    var allOk = Math.abs(totalDeb - totalCre) < 0.001;
    overall.innerHTML = '总计：借方 <strong>' + totalDeb.toFixed(2) + '</strong> = 贷方 <strong>' + totalCre.toFixed(2) + '</strong> '
      + (allOk ? '<span class="balance-ok">✅ 平衡</span>' : '<span class="balance-bad">❌ 借贷不平衡</span>');
  }

  return { debTotal: totalDeb, creTotal: totalCre };
}

function readEntryLines(containerId) {
  return readEntryLinesFrom(containerId);
}

async function saveModule() {
  var name = document.getElementById('modName').value.trim();
  var examPoints = document.getElementById('modExamPoints').value.trim();
  var scenario = document.getElementById('modScenario').value.trim();
  var note = document.getElementById('modNote').value.trim();
  var caseText = document.getElementById('modCase').value.trim();
  if (!name) { toast('请输入模块名称。'); return; }
  if (!scenario) { toast('请输入情景描述。'); return; }

  var entryGroups = readAllEntryGroups();
  // Allow empty groups (both debit and credit can be 0), but require at least one non-empty group
  var hasContent = entryGroups.some(function(g) {
    return g.debitLines.length > 0 || g.creditLines.length > 0;
  });
  if (!hasContent) {
    toast('至少填写一个借贷组合。'); return;
  }

  for (var i = 0; i < entryGroups.length; i++) {
    var gDeb = entryGroups[i].debitLines.reduce(function(s, l) { return s + l.amount; }, 0);
    var gCre = entryGroups[i].creditLines.reduce(function(s, l) { return s + l.amount; }, 0);
    // Skip validation for completely empty groups
    if (gDeb === 0 && gCre === 0) continue;
    if (Math.abs(gDeb - gCre) > 0.01) {
      toast('借贷组合 ' + (i + 1) + ' 借贷不平衡，请检查金额。'); return;
    }
  }

  var newOrder;
  if (State.editingModuleId) {
    var existingMod = await dbGet('modules', State.editingModuleId);
    newOrder = (existingMod && existingMod.order) ? existingMod.order : 0;
  } else {
    newOrder = await computeNextOrder();
  }

  var mod = {
    id: State.editingModuleId || crypto.randomUUID(),
    name: name, examPoints: examPoints, scenario: scenario, entryGroups: entryGroups, note: note, case: caseText,
    noteImages: State.currentNoteImages || [],
    order: newOrder,
    createdAt: State.editingModuleId ? (await dbGet('modules', State.editingModuleId)).createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await dbPut('modules', mod);
  if (!State.editingModuleId) {
    State.editingModuleId = mod.id;
    document.getElementById('editModuleId').style.display = 'inline';
    document.getElementById('editModuleId').textContent = mod.id;
  }
  toast('模块已保存！');
  await renderMainList();
  if (State.currentSpaceId && State.viewStack.length > 0 && State.viewStack[State.viewStack.length - 1] === 'space') {
    // Auto-add new module to current space if not already there
    var space = await dbGet('spaces', State.currentSpaceId);
    if (space && (space.level || 2) === 2) {
      var ids = space.moduleIds || [];
      if (ids.indexOf(mod.id) === -1) {
        ids.push(mod.id);
        space.moduleIds = ids;
        await dbPut('spaces', space);
      }
    }
    await renderSpaceContent(State.currentSpaceId);
  }
  // If going back to detail view of the same module, refresh after navigation
  var shouldRefreshDetail = (State.currentDetailModuleId === mod.id && State.viewStack.length > 0 && State.viewStack[State.viewStack.length - 1] === 'detail');
  goBack();
  if (shouldRefreshDetail) {
    refreshDetailContent(mod);
  }
}

async function openEditorForModule(id) {
  var mod = await dbGet('modules', id);
  if (!mod) return;
  mod = normalizeModule(mod);
  State.editingModuleId = id;
  document.getElementById('modName').value = mod.name || '';
  document.getElementById('modExamPoints').value = mod.examPoints || '';
  document.getElementById('modScenario').value = mod.scenario || '';
  document.getElementById('modNote').value = mod.note || '';
  document.getElementById('modCase').value = mod.case || '';
  State.currentNoteImages = mod.noteImages || [];
  renderNoteImagePreview();
  document.getElementById('editModuleId').style.display = 'inline';
  document.getElementById('editModuleId').textContent = id;
  document.getElementById('editorMode').textContent = '编辑模块';
  rebuildEntryGroups(mod.entryGroups);
  showView('editor');
}

// ============================================================
// Note Image Handling
// ============================================================
function handleNoteImages(event) {
  var files = event.target.files;
  if (!files || files.length === 0) return;
  for (var i = 0; i < files.length; i++) {
    (function(file) {
      if (!file.type.startsWith('image/')) { toast('请选择图片文件。'); return; }
      var reader = new FileReader();
      reader.onload = function(e) {
        var img = { id: crypto.randomUUID(), data: e.target.result, name: file.name };
        if (!State.currentNoteImages) State.currentNoteImages = [];
        State.currentNoteImages.push(img);
        renderNoteImagePreview();
      };
      reader.readAsDataURL(file);
    })(files[i]);
  }
  event.target.value = '';
}

function removeNoteImage(imgId) {
  if (!State.currentNoteImages) return;
  State.currentNoteImages = State.currentNoteImages.filter(function(img) { return img.id !== imgId; });
  renderNoteImagePreview();
}

function renderNoteImagePreview() {
  var container = document.getElementById('noteImagePreview');
  if (!container) return;
  var images = State.currentNoteImages || [];
  container.innerHTML = images.map(function(img) {
    return '<div style="position:relative;width:80px;height:80px;border-radius:8px;overflow:hidden;border:1px solid #D5E8E4;">'
      + '<img src="' + img.data + '" style="width:100%;height:100%;object-fit:cover;" title="' + escapeHTML(img.name) + '">'
      + '<button onclick="removeNoteImage(\'' + img.id + '\')" style="position:absolute;top:2px;right:2px;width:20px;height:20px;border-radius:50%;border:none;background:rgba(0,0,0,0.5);color:#fff;font-size:12px;cursor:pointer;line-height:1;">&times;</button>'
      + '</div>';
  }).join('') + (images.length > 0 ? '' : '<span style="font-size:0.78rem;color:var(--text-light);">暂无图片</span>');
}
