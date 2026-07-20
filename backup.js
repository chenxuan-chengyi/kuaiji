// ============================================================
// Data Backup — Import / Export
// ============================================================

async function exportAllData() {
  try {
    const [accounts, modules, spaces, records] = await Promise.all([
      dbGetAll('accounts'), dbGetAll('modules'), dbGetAll('spaces'), dbGetAll('records')
    ]);
    const data = { accounts, modules, spaces, records, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'accounting-trainer-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('数据已导出！共 ' + (accounts.length + modules.length + spaces.length + records.length) + ' 条记录。');
  } catch(e) {
    toast('导出失败：' + e.message);
    console.error(e);
  }
}

function triggerImport() {
  var input = document.getElementById('importFileInput');
  if (input) input.click();
}

async function importAllData(file) {
  try {
    var text = await file.text();
    var data = JSON.parse(text);

    if (!data.accounts && !data.modules && !data.spaces && !data.records) {
      toast('无效的备份文件格式。');
      return;
    }

    var count = 0;
    for (var _i = 0, _a = ['accounts', 'modules', 'spaces', 'records']; _i < _a.length; _i++) {
      var storeName = _a[_i];
      if (data[storeName] && data[storeName].length > 0) {
        for (var j = 0; j < data[storeName].length; j++) {
          await dbPut(storeName, data[storeName][j]);
          count++;
        }
      }
    }

    toast('导入成功！共导入 ' + count + ' 条记录。');
    await loadAccountsCache();
    await renderMainList();
  } catch(e) {
    toast('导入失败：' + e.message);
    console.error(e);
  }
}

// File input handler
document.addEventListener('DOMContentLoaded', function() {
  var fileInput = document.getElementById('importFileInput');
  if (fileInput) {
    fileInput.addEventListener('change', function() {
      if (this.files && this.files[0]) {
        importAllData(this.files[0]);
        this.value = '';
      }
    });
  }
});
