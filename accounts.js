// ============================================================
// Account Management (Core CRUD + Contra + Edit)
// Depends on: db.js, common.js, views.js
// Drag/Hierarchy/Collapse → see hierarchy.js
// ============================================================

async function getAccounts() {
  const all = await dbGetAll('accounts');
  all.sort((a, b) => (a.order || 0) - (b.order || 0));
  return all;
}

async function addAccount() {
  const nameEl = document.getElementById('newAccountName');
  const catEl = document.getElementById('newAccountCat');
  const name = nameEl.value.trim();
  if (!name) { toast('请输入科目名称。'); return; }
  const all = await dbGetAll('accounts');
  const maxOrder = all.reduce((max, a) => Math.max(max, a.order || 0), 0);
  const acc = {
    id: crypto.randomUUID(),
    name: name,
    category: catEl.value,
    isContra: false,
    order: maxOrder + 1,
    createdAt: new Date().toISOString(),
  };
  await dbPut('accounts', acc);
  nameEl.value = '';
  await loadAccountsCache();
  toast('科目已添加！');
  await renderAccountsList();
}

async function deleteAccount(id) {
  var allAccounts = await dbGetAll('accounts');
  var children = allAccounts.filter(function(a) { return a.parentId === id; });
  if (children.length > 0) {
    var childNames = children.map(function(c) { return c.name; }).join('、');
    if (!confirm('删除「' + (allAccounts.find(function(a){return a.id===id;})||{}).name + '」将同时删除其下的：' + childNames + '。\n确定继续？')) return;
  }
  for (var i = 0; i < children.length; i++) {
    await dbDelete('accounts', children[i].id);
  }
  await dbDelete('accounts', id);
  await loadAccountsCache();
  await renderAccountsList();
  toast('科目已删除。');
}

// --- Determine if an account is a contra account (备抵科目) ---
function isContraAccount(acc) {
  if (acc.isContra === true) return true;
  if (acc.isContra === false) return false;
  // Legacy: any account with a parentId was created as contra before isContra field existed
  return !!acc.parentId;
}

async function renderAccountsList() {
  var accounts = await getAccounts();
  var list = document.getElementById('accountsList');
  if (!list) return;
  if (accounts.length === 0) {
    list.innerHTML = '<p style="color:var(--text-light);">暂无科目。用上方表单添加。</p>';
    return;
  }

  var mainAccounts = accounts.filter(function(a) { return !a.parentId && !isContraAccount(a); });
  var hierarchyChildren = accounts.filter(function(a) { return a.parentId && !isContraAccount(a); });
  var contraAccounts = accounts.filter(function(a) { return isContraAccount(a); });

  var cats = ['资产', '负债', '所有者权益', '收入', '费用'];
  list.innerHTML = cats.map(function(cat) {
    var items = mainAccounts.filter(function(a) { return a.category === cat; });
    if (items.length === 0) return '';
    var rowsHtml = '';

    items.forEach(function(a) {
      var allKids = accounts.filter(function(k) { return k.parentId === a.id; });
      var hasKids = allKids.length > 0;

      var toggleBtn = '';
      if (hasKids) {
        toggleBtn = '<button class="btn-toggle-kids" id="btnToggleKids-' + a.id + '"'
          + ' onclick="event.stopPropagation();toggleAccountChildren(\'' + a.id + '\')"'
          + ' title="展开/收起子科目">▼</button>';
      }

      rowsHtml += '<div class="acc-row" draggable="true" data-accid="' + a.id + '"'
        + ' ondragstart="dragStart(event,\'' + a.id + '\')" ondragend="dragEnd(event)" ondragover="dragOver(event)" ondragleave="dragLeave(event)" ondrop="dragDrop(event,\'' + a.id + '\')">'
        + '<span class="drag-handle">⋮⋮</span>'
        + toggleBtn
        + '<span class="acc-name">' + escapeHTML(a.name) + '</span>'
        + '<span style="font-size:0.7rem;color:var(--text-light);margin-right:4px;">' + (hasKids ? allKids.length + '个子项' : '') + '</span>'
        + '<button class="btn btn-ghost btn-sm btn-ghost-accent btn-xs" style="margin-right:4px;" onclick="event.stopPropagation();addContraAccount(\'' + a.id + '\')" title="添加备抵科目">+备抵</button>'
        + '<button class="btn btn-outline btn-sm btn-xs" style="margin-right:4px;" onclick="event.stopPropagation();editAccount(\'' + a.id + '\')">编辑</button>'
        + '<button class="btn btn-danger btn-sm btn-xs" onclick="event.stopPropagation();deleteAccount(\'' + a.id + '\')">删除</button>'
        + '<button class="btn-note' + (a.note ? ' has-note' : '') + '" id="btnNote-' + a.id + '"'
        + ' onclick="event.stopPropagation();openNoteEditor(\'' + a.id + '\')"'
        + ' title="' + (a.note ? escapeHTML(a.note).replace(/"/g, '&quot;') : '点击添加批注') + '">📝</button>'
        + '</div>';

      var children = hierarchyChildren.filter(function(c) { return c.parentId === a.id; });
      children.forEach(function(ch) {
        rowsHtml += '<div class="acc-row child-row" data-accid="' + ch.id + '" data-parent="' + a.id + '">'
          + '<span class="acc-name--muted">└ ' + escapeHTML(ch.name) + '</span>'
          + '<button class="btn btn-outline btn-sm btn-xs" style="margin-right:4px;" onclick="event.stopPropagation();editAccount(\'' + ch.id + '\')">编辑</button>'
          + '<button class="btn btn-danger btn-sm btn-xs" onclick="event.stopPropagation();deleteAccount(\'' + ch.id + '\')">删除</button>'
          + '<button class="btn-note' + (ch.note ? ' has-note' : '') + '" id="btnNote-' + ch.id + '"'
          + ' onclick="event.stopPropagation();openNoteEditor(\'' + ch.id + '\')"'
          + ' title="' + (ch.note ? escapeHTML(ch.note).replace(/"/g, '&quot;') : '点击添加批注') + '">📝</button>'
          + '</div>';
      });

      var contras = contraAccounts.filter(function(c) { return c.parentId === a.id; });
      contras.forEach(function(c) {
        rowsHtml += '<div class="acc-row contra-row" data-accid="' + c.id + '" data-parent="' + a.id + '">'
          + '<span class="acc-name--danger">' + escapeHTML(c.name) + '</span>'
          + '<button class="btn btn-outline btn-sm btn-xs" style="margin-right:4px;" onclick="event.stopPropagation();editAccount(\'' + c.id + '\')">编辑</button>'
          + '<button class="btn btn-danger btn-sm btn-xs" onclick="event.stopPropagation();deleteAccount(\'' + c.id + '\')">删除</button>'
          + '<button class="btn-note' + (c.note ? ' has-note' : '') + '" id="btnNote-' + c.id + '"'
          + ' onclick="event.stopPropagation();openNoteEditor(\'' + c.id + '\')"'
          + ' title="' + (c.note ? escapeHTML(c.note).replace(/"/g, '&quot;') : '点击添加批注') + '">📝</button>'
          + '</div>';
      });
    });

    return '<div class="acc-cat-group">'
      + '<strong class="acc-cat-label">' + cat + '</strong>'
      + rowsHtml
      + '</div>';
  }).join('');
}

// ========== ACCOUNT EDIT ==========
function cancelAllAccountEdits() {
  document.querySelectorAll('.acc-row[data-original-html]').forEach(row => {
    row.innerHTML = row.dataset.originalHTML;
    row.draggable = true;
    delete row.dataset.originalHTML;
  });
}

function editAccount(id) {
  cancelAllAccountEdits();
  cancelContraForms();

  const row = document.querySelector('.acc-row[data-accid="' + id + '"]');
  if (!row) return;

  row.dataset.originalHTML = row.innerHTML;

  dbGet('accounts', id).then(function(acc) {
    if (!acc) return;
    var cats = ['资产', '负债', '所有者权益', '收入', '费用'];
    var catOptions = cats.map(function(c) {
      return '<option value="' + c + '"' + (acc.category === c ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
    row.innerHTML = '<input type="text" id="editAccName_' + id + '" value="' + escapeHTML(acc.name) + '" '
      + 'class="acc-edit-input" '
      + 'onkeydown="if(event.key===\'Enter\')saveAccountEdit(\'' + id + '\')">'
      + '<select id="editAccCat_' + id + '" class="acc-edit-select">'
      + catOptions + '</select>'
      + '<button class="btn btn-xs-primary" onclick="event.stopPropagation();saveAccountEdit(\'' + id + '\')">保存</button>'
      + '<button class="btn btn-ghost btn-sm btn-xs-primary" style="background:#E8ECEB;color:var(--text);" onclick="event.stopPropagation();cancelAccountEdit(\'' + id + '\')">取消</button>';
    row.draggable = false;
    setTimeout(function() {
      var input = document.getElementById('editAccName_' + id);
      if (input) { input.focus(); input.select(); }
    }, 50);
  });
}

async function saveAccountEdit(id) {
  var nameEl = document.getElementById('editAccName_' + id);
  var catEl = document.getElementById('editAccCat_' + id);
  var name = (nameEl && nameEl.value || '').trim();
  if (!name) { toast('科目名称不能为空。'); return; }

  var acc = await dbGet('accounts', id);
  if (!acc) { await renderAccountsList(); return; }
  acc.name = name;
  acc.category = (catEl && catEl.value) || acc.category;
  await dbPut('accounts', acc);
  await loadAccountsCache();
  toast('科目已更新！');
  await renderAccountsList();
}

function cancelAccountEdit(id) {
  var row = document.querySelector('.acc-row[data-accid="' + id + '"]');
  if (row && row.dataset.originalHTML) {
    row.innerHTML = row.dataset.originalHTML;
    row.draggable = true;
    delete row.dataset.originalHTML;
  } else {
    renderAccountsList();
  }
}

// ========== CONTRA ACCOUNT ==========
function addContraAccount(parentId) {
  cancelAllAccountEdits();
  cancelContraForms();

  var parentRow = document.querySelector('.acc-row[data-accid="' + parentId + '"]');
  if (!parentRow) return;

  var formRow = document.createElement('div');
  formRow.className = 'acc-row contra-form-row';
  formRow.setAttribute('data-parent-id', parentId);

  var cats = ['资产', '负债', '所有者权益', '收入', '费用'];
  var catOptions = cats.map(function(c) { return '<option value="' + c + '">' + c + '</option>'; }).join('');
  formRow.innerHTML = '<span class="contra-prefix">└</span>'
    + '<input type="text" id="contraName_' + parentId + '" placeholder="备抵科目名称（如：减值准备）" class="contra-input"'
    + ' onkeydown="if(event.key===\'Enter\')saveContraAccount(\'' + parentId + '\')">'
    + '<select id="contraCat_' + parentId + '" class="acc-edit-select">' + catOptions + '</select>'
    + '<button class="btn btn-xs-primary" onclick="event.stopPropagation();saveContraAccount(\'' + parentId + '\')">保存</button>'
    + '<button class="btn btn-ghost btn-sm btn-xs-primary" style="background:#E8ECEB;color:var(--text);" onclick="event.stopPropagation();cancelContraForm(\'' + parentId + '\')">取消</button>';

  parentRow.parentElement.insertBefore(formRow, parentRow.nextSibling);
  setTimeout(function() {
    var input = document.getElementById('contraName_' + parentId);
    if (input) input.focus();
  }, 50);
}

async function saveContraAccount(parentId) {
  var nameEl = document.getElementById('contraName_' + parentId);
  var catEl = document.getElementById('contraCat_' + parentId);
  var name = (nameEl && nameEl.value || '').trim();
  if (!name) { toast('请输入备抵科目名称。'); return; }

  var all = await dbGetAll('accounts');
  var maxOrder = all.reduce(function(mx, a) { return Math.max(mx, a.order || 0); }, 0);

  var acc = {
    id: crypto.randomUUID(),
    name: name,
    category: (catEl && catEl.value) || '资产',
    parentId: parentId,
    isContra: true,
    order: maxOrder + 1,
    createdAt: new Date().toISOString(),
  };
  await dbPut('accounts', acc);
  await loadAccountsCache();
  toast('备抵科目已添加！');
  await renderAccountsList();
}

function cancelContraForm(parentId) {
  var formRow = document.querySelector('.contra-form-row[data-parent-id="' + parentId + '"]');
  if (formRow) formRow.remove();
}

function cancelContraForms() {
  document.querySelectorAll('.contra-form-row').forEach(function(row) { row.remove(); });
}

// ========== ACCOUNT NOTE (批注) ==========
function openNoteEditor(accId) {
  // Close any existing note editor first
  closeNoteEditor();
  // Also cancel any in-progress account edits
  cancelAllAccountEdits();
  cancelContraForms();

  var row = document.querySelector('.acc-row[data-accid="' + accId + '"]');
  if (!row) return;

  dbGet('accounts', accId).then(function(acc) {
    if (!acc) return;

    // Insert a note editor row right after the account row
    var editorRow = document.createElement('div');
    editorRow.className = 'note-editor-row';
    editorRow.id = 'noteEditor-' + accId;
    editorRow.innerHTML = '<textarea id="noteText-' + accId + '" placeholder="输入批注内容...">'
      + escapeHTML(acc.note || '') + '</textarea>'
      + '<button class="btn btn-xs-primary" onclick="event.stopPropagation();saveNote(\'' + accId + '\')">保存</button>'
      + '<button class="btn btn-ghost btn-sm btn-xs-primary" style="background:#E8ECEB;color:var(--text);" onclick="event.stopPropagation();closeNoteEditor()">取消</button>';

    row.parentElement.insertBefore(editorRow, row.nextSibling);
    setTimeout(function() {
      var textarea = document.getElementById('noteText-' + accId);
      if (textarea) { textarea.focus(); textarea.setSelectionRange(textarea.value.length, textarea.value.length); }
    }, 50);
  });
}

async function saveNote(accId) {
  var textEl = document.getElementById('noteText-' + accId);
  var note = (textEl && textEl.value || '').trim();

  var acc = await dbGet('accounts', accId);
  if (!acc) return;
  acc.note = note;
  await dbPut('accounts', acc);

  // Update the note button's title and class without full re-render
  var btn = document.getElementById('btnNote-' + accId);
  if (btn) {
    if (note) {
      btn.classList.add('has-note');
      btn.title = note;
    } else {
      btn.classList.remove('has-note');
      btn.title = '点击添加批注';
    }
  }

  closeNoteEditor();
  toast(note ? '批注已保存。' : '批注已清除。');
}

function closeNoteEditor() {
  document.querySelectorAll('.note-editor-row').forEach(function(row) { row.remove(); });
}
