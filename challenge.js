// ============================================================
// Challenge Start
// ============================================================
async function renderChallengeStart() {
  const modules = await dbGetAll('modules');
  const spaces = await dbGetAllSpacesSafe();
  const spaceMap = {}; spaces.forEach(s => { spaceMap[s.id] = s; });

  // Recursively collect all hidden IDs
  var hidden = collectHiddenItems(spaces);

  const visibleSpaces = spaces.filter(s => !hidden.hiddenSpaces.has(s.id));
  const independent = modules.filter(m => !hidden.hiddenModules.has(m.id));
  const totalIndep = independent.length;

  // Mode 1 info
  document.getElementById('mode1Info').textContent = '（库内共 ' + totalIndep + ' 道）';
  document.getElementById('mode1Count').max = totalIndep;

  // Mode 2: recursive rendering
  function renderSpaceNode(s, indent) {
    const level = s.level || 2;
    const pad = 'padding-left:' + (indent * 20) + 'px;';
    const icon = level === 3 ? '📁' : '📂';
    const label = level === 3 ? '三级空间' : '二级空间';
    let childIds, childLabel;
    if (level === 3) {
      childIds = s.spaceIds || [];
      childLabel = '空间';
    } else {
      childIds = s.moduleIds || [];
      childLabel = '模块';
    }
    const count = childIds.length;
    // Check if all leaf modules are checked
    const leafIds = level === 3
      ? (s.spaceIds || []).flatMap(sid => (spaceMap[sid] || {}).moduleIds || [])
      : childIds;
    const allChecked = leafIds.length > 0 && leafIds.every(mid => State.mode2Checked.has(mid));

    let h = `<div style="margin-bottom:2px;">
      <label class="checklist-item" style="font-weight:600;${pad}">
        <input type="checkbox" ${allChecked ? 'checked' : ''} onchange="toggleSpaceCheckRecursive('${s.id}', this.checked)">
        <span>${icon} ${escapeHTML(s.name)}（${count}个${childLabel}）</span>
        <button class="btn btn-ghost btn-sm" style="font-size:0.7rem;margin-left:auto;" onclick="event.preventDefault();toggleSpaceExpand(this)">展开 ▾</button>
      </label>
      <div class="space-expand" style="display:none;${pad}">`;
    if (level === 3) {
      (s.spaceIds || []).forEach(sid => {
        if (spaceMap[sid]) h += renderSpaceNode(spaceMap[sid], indent + 1);
      });
    } else {
      (s.moduleIds || []).forEach(mid => {
        const m = modules.find(mm => mm.id === mid);
        if (m) h += `<label class="checklist-item" style="${pad}">
          <input type="checkbox" ${State.mode2Checked.has(mid) ? 'checked' : ''} onchange="toggleModuleCheck('${mid}', this.checked)">
          <span class="cl-name">📄 ${escapeHTML(m.name)}</span>
          <span class="cl-preview">— ${escapeHTML((m.examPoints||'').substring(0,40))}</span>
        </label>`;
      });
    }
    h += '</div></div>';
    return h;
  }

  let html = '';
  visibleSpaces.forEach(s => { html += renderSpaceNode(s, 0); });
  independent.forEach(m => {
    html += `<label class="checklist-item">
      <input type="checkbox" ${State.mode2Checked.has(m.id) ? 'checked' : ''} onchange="toggleModuleCheck('${m.id}', this.checked)">
      <span class="cl-name">📄 ${escapeHTML(m.name)}</span>
      <span class="cl-preview">— ${escapeHTML((m.examPoints||'').substring(0,60))}</span>
    </label>`;
  });

  document.getElementById('mode2Checklist').innerHTML = html || '<p style="color:var(--text-light);">暂无模块。</p>';
  updateMode2Count();
}

async function toggleSpaceCheckRecursive(spaceId, checked) {
  // Collect all leaf module IDs recursively
  async function collectLeafModuleIds(sid) {
    const s = await dbGet('spaces', sid);
    if (!s) return [];
    if ((s.level || 2) === 3) {
      const ids = [];
      for (const csid of (s.spaceIds || [])) {
        ids.push(...(await collectLeafModuleIds(csid)));
      }
      return ids;
    }
    return s.moduleIds || [];
  }
  const leafIds = await collectLeafModuleIds(spaceId);
  leafIds.forEach(mid => {
    if (checked) State.mode2Checked.add(mid); else State.mode2Checked.delete(mid);
  });
  renderChallengeStart();
}

// mode2Checked initialized in State (common.js)

function toggleSpaceCheck(spaceId, checked) {
  dbGet('spaces', spaceId).then(space => {
    if (!space) return;
    (space.moduleIds || []).forEach(mid => {
      if (checked) State.mode2Checked.add(mid); else State.mode2Checked.delete(mid);
    });
    renderChallengeStart();
  });
}

function toggleModuleCheck(modId, checked) {
  if (checked) State.mode2Checked.add(modId); else State.mode2Checked.delete(modId);
  updateMode2Count();
}

function toggleSpaceExpand(btn) {
  const expandDiv = btn.closest('div').nextElementSibling;
  if (!expandDiv) return;
  const showing = expandDiv.style.display !== 'none';
  expandDiv.style.display = showing ? 'none' : 'block';
  btn.textContent = showing ? '展开 ▾' : '收起 ▴';
}

function updateMode2Count() {
  document.getElementById('mode2Count').textContent = '已选 ' + State.mode2Checked.size + ' 个模块';
  document.getElementById('btnMode2Start').disabled = State.mode2Checked.size === 0;
}

async function startMode1() {
  const n = parseInt(document.getElementById('mode1Count').value) || 0;
  const modules = await dbGetAll('modules');
  // Only use independent modules (not inside any space at any level)
  const spaces = await dbGetAllSpacesSafe();
  var hiddenModules = collectHiddenItems(spaces).hiddenModules;
  const independent = modules.filter(m => !hiddenModules.has(m.id));
  if (n > independent.length) { toast('题目数量超过独立模块总数（' + independent.length + '），请重新输入。'); return; }
  if (n <= 0) { toast('请输入有效的题目数量。'); return; }
  const selected = [...independent].sort(() => Math.random() - 0.5).slice(0, n);
  startChallenge(selected);
}

async function startMode2() {
  if (State.mode2Checked.size === 0) { toast('请至少选择一个模块。'); return; }
  const modules = await dbGetAll('modules');
  const selected = modules.filter(m => State.mode2Checked.has(m.id));
  startChallenge(selected);
}

// ============================================================
// Challenge Run — Multi-Entry-Group Support
// ============================================================
// challengeQueue/Index/Results/StartTime/questionStartTime initialized in State (common.js)

// --- Challenge container ID helper ---
function getChallengeContainerId(side, groupIdx) {
  var base = side === 'debit' ? 'challengeDebitRows' : 'challengeCreditRows';
  return groupIdx === 0 ? base : base + '-' + groupIdx;
}

// --- Render challenge entry groups ---
function renderChallengeEntryGroups(entryGroups) {
  var container = document.getElementById('challengeEntryGroups');
  if (!container) return;
  var html = '';
  for (var i = 0; i < entryGroups.length; i++) {
    var debitId = getChallengeContainerId('debit', i);
    var creditId = getChallengeContainerId('credit', i);
    html += '<div class="entry-group" data-group="' + i + '">'
      + '<div class="entry-group-header">'
      + '<span class="entry-group-label">' + escapeHTML(entryGroups[i].label || ('借贷组合 ' + (i + 1))) + '</span>'
      + '</div>'
      + '<div class="section-heading">借方科目</div>'
      + '<div id="' + debitId + '">' + makeEntryRow() + '</div>'
      + '<button class="btn btn-ghost btn-sm btn-ghost-accent" onclick="addChallengeRowToGroup(' + i + ',\'debit\')">+ 添加借方行</button>'
      + '<div class="section-heading">贷方科目</div>'
      + '<div id="' + creditId + '">' + makeEntryRow() + '</div>'
      + '<button class="btn btn-ghost btn-sm btn-ghost-accent" onclick="addChallengeRowToGroup(' + i + ',\'credit\')">+ 添加贷方行</button>'
      + '<div class="group-balance" id="challengeGroupBalance-' + i + '"></div>'
      + '</div>';
  }
  container.innerHTML = html;
}

function addChallengeRowToGroup(idx, side) {
  var containerId = getChallengeContainerId(side, idx);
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
  updateChallengeBalance();
}

// --- Read all challenge entry groups ---
function readAllChallengeGroups() {
  var groups = [];
  var container = document.getElementById('challengeEntryGroups');
  if (!container) return groups;
  var groupEls = container.querySelectorAll('.entry-group');
  groupEls.forEach(function(groupEl) {
    var idx = parseInt(groupEl.getAttribute('data-group'));
    groups.push({
      debitLines: readEntryLinesFrom(getChallengeContainerId('debit', idx)),
      creditLines: readEntryLinesFrom(getChallengeContainerId('credit', idx))
    });
  });
  return groups;
}

// --- Old addChallengeRow kept for backward compat (redirects to group 0) ---
function addChallengeRow(containerId) {
  // Redirect: if called with old-style ID, find group 0
  if (containerId === 'challengeDebitRows') addChallengeRowToGroup(0, 'debit');
  else if (containerId === 'challengeCreditRows') addChallengeRowToGroup(0, 'credit');
}

function startChallenge(modules) {
  State.challengeQueue = modules.sort(function() { return Math.random() - 0.5; });
  State.challengeIndex = 0;
  State.challengeResults = [];
  State.challengeStartTime = Date.now();
  showView('challenge');
  renderChallengeQuestion();
}

function renderChallengeQuestion() {
  if (State.challengeIndex >= State.challengeQueue.length) {
    showResults();
    return;
  }
  var m = normalizeModule(State.challengeQueue[State.challengeIndex]);
  document.getElementById('challengeProgress').textContent = '第 ' + (State.challengeIndex + 1) + ' / ' + State.challengeQueue.length + ' 题';
  document.getElementById('challengeScenario').textContent = m.scenario || '';
  renderChallengeEntryGroups(m.entryGroups);
  document.getElementById('challengeBalance').innerHTML = '';
  document.getElementById('challengeEntryStartTime').value = Date.now();
  State.questionStartTime = Date.now();
  updateChallengeBalance();
  updateChallengeTimer();
}

function updateChallengeTimer() {
  var el = document.getElementById('challengeTimer');
  if (!el || State.challengeIndex >= State.challengeQueue.length) return;
  var sec = Math.floor((Date.now() - State.questionStartTime) / 1000);
  el.textContent = '⏱ ' + sec + 's';
  if (document.getElementById('view-challenge').classList.contains('active')) {
    setTimeout(updateChallengeTimer, 1000);
  }
}

function updateChallengeBalance() {
  var groups = readAllChallengeGroups();
  var totalDeb = 0, totalCre = 0;

  for (var i = 0; i < groups.length; i++) {
    var gDeb = groups[i].debitLines.reduce(function(s, l) { return s + l.amount; }, 0);
    var gCre = groups[i].creditLines.reduce(function(s, l) { return s + l.amount; }, 0);
    totalDeb += gDeb;
    totalCre += gCre;
    var display = document.getElementById('challengeGroupBalance-' + i);
    if (display) {
      var ok = Math.abs(gDeb - gCre) < 0.001;
      display.innerHTML = '组内：借方 <strong>' + gDeb.toFixed(2) + '</strong> = 贷方 <strong>' + gCre.toFixed(2) + '</strong> '
        + (ok ? '<span class="balance-ok">✅</span>' : '<span class="balance-bad">❌</span>');
    }
  }

  var overall = document.getElementById('challengeBalance');
  if (overall) {
    var allOk = Math.abs(totalDeb - totalCre) < 0.001;
    overall.innerHTML = '总计：借方 <strong>' + totalDeb.toFixed(2) + '</strong> = 贷方 <strong>' + totalCre.toFixed(2) + '</strong> '
      + (allOk ? '<span class="balance-ok">✅ 平衡</span>' : '<span class="balance-bad">❌ 借贷不平衡</span>');
  }
}

function readChallengeLines(containerId) {
  return readEntryLinesFrom(containerId);
}

function matchAccount(userInput, storedAccount) {
  return userInput.trim() === storedAccount.trim();
}

function compareEntryGroups(userGroups, storedGroups) {
  if (userGroups.length !== storedGroups.length) return false;
  for (var g = 0; g < storedGroups.length; g++) {
    var uDeb = userGroups[g].debitLines;
    var uCre = userGroups[g].creditLines;
    var sDeb = storedGroups[g].debitLines;
    var sCre = storedGroups[g].creditLines;
    if (uDeb.length !== sDeb.length || uCre.length !== sCre.length) return false;
    for (var i = 0; i < sDeb.length; i++) {
      if (!matchAccount(uDeb[i].account, sDeb[i].account) || Math.abs(uDeb[i].amount - sDeb[i].amount) > 0.01) return false;
    }
    for (var j = 0; j < sCre.length; j++) {
      if (!matchAccount(uCre[j].account, sCre[j].account) || Math.abs(uCre[j].amount - sCre[j].amount) > 0.01) return false;
    }
  }
  return true;
}

function submitAnswer() {
  var m = normalizeModule(State.challengeQueue[State.challengeIndex]);
  var userGroups = readAllChallengeGroups();
  var elapsed = Math.round((Date.now() - State.questionStartTime) / 1000);

  var correct = compareEntryGroups(userGroups, m.entryGroups);

  State.challengeResults.push({
    moduleId: m.id,
    moduleName: m.name,
    correct: correct,
    givenUp: false,
    time: elapsed,
  });

  if (correct) {
    toast('✅ 正确！');
    State.challengeIndex++;
    setTimeout(renderChallengeQuestion, 400);
  } else {
    toast('❌ 答案不正确，请检查后重试。');
  }
}

function giveUpCurrent() {
  var m = normalizeModule(State.challengeQueue[State.challengeIndex]);
  State.challengeResults.push({
    moduleId: m.id,
    moduleName: m.name,
    correct: false,
    givenUp: true,
    time: null,
  });

  // Show answer overlay
  var body = document.getElementById('giveUpBody');
  var answerHtml = '';
  for (var g = 0; g < m.entryGroups.length; g++) {
    var group = m.entryGroups[g];
    if (m.entryGroups.length > 1) {
      var giveUpLabel = group.label || ('借贷组合 ' + (g + 1));
answerHtml += '<div style="margin-top:12px;"><strong>' + escapeHTML(giveUpLabel) + '：</strong></div>';
    }
    answerHtml += '<div class="entry-lines">'
      + group.debitLines.map(function(l) { return '借：' + escapeHTML(l.account) + ' <strong>' + l.amount.toFixed(2) + '</strong>'; }).join('<br>')
      + '<br>'
      + group.creditLines.map(function(l) { return '贷：' + escapeHTML(l.account) + ' <strong>' + l.amount.toFixed(2) + '</strong>'; }).join('<br>')
      + '</div>';
  }
  body.innerHTML = '<div style="margin-bottom:12px;"><strong>正确答案：</strong></div>' + answerHtml
    + (m.note ? '<div style="margin-top:14px;padding:10px;background:var(--cyan-bg);border-radius:8px;"><strong>📝 批注：</strong>' + escapeHTML(m.note) + '</div>' : '');
  document.getElementById('giveUpOverlay').style.display = 'flex';
}

function closeGiveUpOverlay() {
  // Not directly closable — user must click Continue
}

function continueAfterGiveUp() {
  document.getElementById('giveUpOverlay').style.display = 'none';
  State.challengeIndex++;
  renderChallengeQuestion();
}

// ============================================================
// Results
// ============================================================
function showResults() {
  const totalCount = State.challengeResults.length;
  const correctCount = State.challengeResults.filter(r => r.correct).length;
  const givenUpCount = State.challengeResults.filter(r => r.givenUp).length;
  const totalTime = Math.round((Date.now() - State.challengeStartTime) / 1000);

  document.getElementById('resultScore').textContent = correctCount + ' / ' + totalCount;
  document.getElementById('resultDetail').innerHTML = '✅ 正确：' + correctCount + ' &nbsp; ❌ 放弃：' + givenUpCount + ' &nbsp; ⏱ 用时：' + formatTime(totalTime);

  document.getElementById('resultList').innerHTML = State.challengeResults.map((r, i) => `
    <div class="result-row ${r.givenUp ? 'missed' : (r.correct ? 'correct' : 'missed')}">
      <span>${i+1}. ${escapeHTML(r.moduleName)}</span>
      <span>${r.givenUp ? '放弃' : (r.correct ? '✅' : '❌')} ${r.time != null ? r.time + 's' : ''}</span>
    </div>
  `).join('');

  // Save record
  const record = {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    totalCount, correctCount, givenUpCount, totalTime,
    perQuestion: State.challengeResults.map(r => ({
      entryId: r.moduleId, correct: r.correct, givenUp: r.givenUp, time: r.time,
    })),
  };
  dbPut('records', record);

  showView('result');
}

function formatTime(sec) {
  if (sec < 60) return sec + ' 秒';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ' 分 ' + s + ' 秒';
}

