const $ = id => document.getElementById(id);
const KEY = 'tiengtrung.words';
const HEAD = ['Tiếng Trung','Pinyin','Tiếng Việt','Ví dụ'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const han = s => [...s].filter(c => /\p{Script=Han}/u.test(c));

let words;
try { words = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (!words) words = [
  ['你好','nǐ hǎo','Xin chào','你好，很高兴认识你。'],
  ['谢谢','xièxie','Cảm ơn','谢谢你！'],
  ['再见','zàijiàn','Tạm biệt','明天再见。']
].map(([hz,py,vi,ex]) => ({id:'s-'+hz, u:0, topic:'Chủ đề 1', hz, py, vi, ex}));

function persist(){
  if (window.changed) changed();
  try { localStorage.setItem(KEY, JSON.stringify(words)); }
  catch { alert('Trình duyệt không lưu được dữ liệu. Hãy tắt chế độ ẩn danh.'); }
}

function render(){
  const groups = new Map();
  for (const w of words){
    const topic = String(w.topic ?? '');
    if (!groups.has(topic)) groups.set(topic, []);
    groups.get(topic).push(w);
  }
  const topicQuery = $('search').value.trim().toLowerCase();
  const topics = [...groups.keys()].sort((a,b) => a.localeCompare(b, 'vi', {numeric:true, sensitivity:'base'}));
  const visibleTopics = topics.filter(topic =>
    topic.toLowerCase().includes(topicQuery) ||
    groups.get(topic).some(w => `${w.hz} ${w.py} ${w.vi}`.toLowerCase().includes(topicQuery))
  );
  $('topicCards').innerHTML = visibleTopics.map(topic => {
    const group = groups.get(topic);
    const learned = group.filter(w => (Number(w.ok) || 0) + (Number(w.bad) || 0) > 0).length;
    const due = group.filter(w => (w.due || 0) <= Date.now()).length;
    const title = topic || 'Chủ đề chưa đặt tên';
    return `<article class="topic-card">
      <h2>${esc(title)}</h2>
      <p class="topic-card-stats">${group.length} từ · ${learned} đã học · ${due} đến hạn</p>
      <div class="topic-card-actions">
        <button class="primary" data-topic-action="learn" data-topic="${esc(topic)}">Học bài này</button>
        <button data-topic-action="view" data-topic="${esc(topic)}">Xem từ vựng</button>
      </div>
    </article>`;
  }).join('');
  const homeEmpty = $('topicHomeEmpty');
  homeEmpty.hidden = false;
  if (!words.length) homeEmpty.textContent = 'Chưa có chủ đề nào. Hãy dùng “＋ Thêm từ” hoặc “Nhập Excel” để bắt đầu.';
  else if (!visibleTopics.length) homeEmpty.textContent = 'Không tìm thấy chủ đề hoặc từ vựng phù hợp.';
  else homeEmpty.hidden = true;

  const detail = $('topicDetail');
  if (detail.hidden) return;
  const topic = detail.dataset.topic ?? '';
  const group = groups.get(topic);
  if (!group){
    detail.hidden = true;
    detail.dataset.topic = '';
    $('topicHome').hidden = false;
    return;
  }
  $('topicTitle').textContent = topic || 'Chủ đề chưa đặt tên';
  $('topicCount').textContent = `${group.length} từ`;
  const wordQuery = $('detailSearch').value.trim().toLowerCase();
  const list = group.filter(w => `${w.hz} ${w.py} ${w.vi}`.toLowerCase().includes(wordQuery));
  $('words').innerHTML = list.map(w => `<li data-id="${esc(w.id)}"><span class="hz" lang="zh-CN">${esc(w.hz)}</span>
    <span class="info">${esc(w.vi)}${w.py ? `<br><small class="py">${esc(w.py)}</small>` : ''}<br><small>${esc(w.topic)}</small></span>
    <button data-a="say" aria-label="Nghe từ">🔊</button><button data-a="view">Xem</button><button data-a="edit">Sửa</button><button data-a="del" class="danger">Xóa</button></li>`).join('');
  $('detailEmpty').hidden = !!list.length;
  $('detailEmpty').textContent = wordQuery ? 'Không tìm thấy từ vựng phù hợp trong chủ đề này.' : 'Chủ đề này hiện chưa có từ vựng.';
}

const F = $('form').elements;
let editing = null;
function openForm(w, readonly, defaultTopic = ''){
  editing = w?.id || null;
  $('form').reset();
  F.topic.value = w ? w.topic : defaultTopic;
  $('formTopicToggle').dataset.topic = F.topic.value;
  $('formTopicToggle').textContent = F.topic.value || 'Chọn chủ đề…';
  $('formTopicToggle').disabled = !!readonly;
  $('formTopicMenu').hidden = true;
  $('formTopicToggle').setAttribute('aria-expanded', 'false');
  $('formTopicSearch').value = '';
  $('formTopicStatus').textContent = '';
  for (const k of ['hz','py','vi','ex']){
    F[k].value = w ? w[k] : '';
    F[k].readOnly = !!readonly;
  }
  $('save').hidden = !!readonly;
  $('dtitle').textContent = readonly ? 'Chi tiết từ' : w ? 'Sửa từ' : 'Thêm từ mới';
  $('dlg').returnValue = '';
  $('dlg').showModal();
}
$('dlg').onclose = () => {
  if ($('dlg').returnValue !== 'ok' || $('save').hidden) return;
  const w = {...words.find(x => x.id === editing), id: editing || uid(), u: Date.now()};
  for (const k of ['topic','hz','py','vi','ex']) w[k] = F[k].value.trim();
  if (!w.topic || !w.vi || !han(w.hz).length) return alert('Cần có chủ đề, nghĩa tiếng Việt và ít nhất một chữ Hán.');
  const i = words.findIndex(x => x.id === w.id);
  i < 0 ? words.push(w) : words[i] = w;
  persist(); render(); refresh();
};
$('words').onclick = e => {
  const a = e.target.dataset.a; if (!a) return;
  const w = words.find(x => x.id === e.target.closest('li').dataset.id);
  if (a === 'say') speak(w.hz);
  else if (a === 'del'){
    if (confirm(`Xóa từ “${w.hz}”?`)){ dead[w.id] = Date.now(); words = words.filter(x => x !== w); persist(); render(); refresh(); }
  } else openForm(w, a === 'view');
};
$('add').onclick = () => openForm(null, false, $('topicDetail').hidden ? '' : $('topicDetail').dataset.topic);
$('search').oninput = () => render();
$('search').addEventListener('input', () => { $('searchClear').hidden = !$('search').value; });
$('searchClear').onclick = () => {
  $('search').value = '';
  $('searchClear').hidden = true;
  $('search').dispatchEvent(new Event('input', {bubbles:true}));
  $('search').focus();
};
$('detailSearch').oninput = () => render();
$('topicCards').onclick = e => {
  const action = e.target.closest('button[data-topic-action]');
  if (!action) return;
  const topic = action.dataset.topic;
  const detail = $('topicDetail');
  detail.dataset.topic = topic;
  $('detailSearch').value = '';
  $('topicHome').hidden = true;
  detail.hidden = false;
  render();
  if (action.dataset.topicAction === 'learn') run(words.filter(w => w.topic === topic));
};
$('topicBack').onclick = () => {
  $('topicDetail').hidden = true;
  $('topicDetail').dataset.topic = '';
  $('topicHome').hidden = false;
  render();
};
$('topicDetailAdd').onclick = () => openForm(null, false, $('topicDetail').dataset.topic);

(() => {
  const dialog = $('dlg');
  const topicValue = $('formTopicValue');
  const topicToggle = $('formTopicToggle');
  const topicMenu = $('formTopicMenu');
  const topicSearch = $('formTopicSearch');
  const topicOptions = $('formTopicOptions');
  const topicAdd = $('formTopicAdd');

  function renderFormTopics(){
    const query = topicSearch.value.trim().toLocaleLowerCase();
    const topics = [...new Set(words.map(w => w.topic).filter(t => typeof t === 'string' && t.trim()))];
    const matches = topics.filter(t => t.toLocaleLowerCase().includes(query));
    while (topicOptions.firstChild) topicOptions.removeChild(topicOptions.firstChild);
    if (matches.length){
      for (const topic of matches){
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'excel-import-topic-option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(topic === topicValue.value));
        option.dataset.topic = topic;
        option.textContent = topic;
        topicOptions.append(option);
      }
    } else {
      const empty = document.createElement('p');
      empty.className = 'excel-import-topic-empty';
      empty.textContent = 'Không tìm thấy chủ đề phù hợp.';
      topicOptions.append(empty);
    }
    const exists = topics.some(t => t.toLocaleLowerCase() === query);
    topicAdd.hidden = !query || exists;
    topicAdd.textContent = query && !exists ? `＋ Thêm chủ đề "${topicSearch.value.trim()}"` : '';
  }

  function chooseFormTopic(topic){
    const selected = words.map(w => w.topic).find(t =>
      typeof t === 'string' && t.toLocaleLowerCase() === topic.trim().toLocaleLowerCase()
    ) || topic.trim();
    if (!selected) return;
    topicValue.value = selected;
    topicToggle.dataset.topic = selected;
    topicToggle.textContent = selected;
    topicMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    $('formTopicStatus').textContent = '';
  }

  topicToggle.onclick = () => {
    topicMenu.hidden = !topicMenu.hidden;
    topicToggle.setAttribute('aria-expanded', String(!topicMenu.hidden));
    if (!topicMenu.hidden){
      renderFormTopics();
      topicSearch.focus();
    }
  };
  topicSearch.oninput = renderFormTopics;
  topicOptions.onclick = e => {
    const option = e.target.closest('button[data-topic]');
    if (option) chooseFormTopic(option.dataset.topic);
  };
  topicAdd.onclick = () => chooseFormTopic(topicSearch.value);
  dialog.addEventListener('close', () => {
    topicMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    topicSearch.value = '';
  });
})();

(() => {
  const dialog = $('excelImportDialog');
  const topicToggle = $('excelImportTopicToggle');
  const topicMenu = $('excelImportTopicMenu');
  const topicSearch = $('excelImportTopicSearch');
  const topicOptions = $('excelImportTopicOptions');
  const topicAdd = $('excelImportTopicAdd');
  const fileInput = $('excelImportFile');

  function renderExcelImportTopics(){
    const query = topicSearch.value.trim().toLocaleLowerCase();
    const topics = [...new Set(words.map(w => w.topic).filter(t => typeof t === 'string' && t.trim()))];
    const matches = topics.filter(t => t.toLocaleLowerCase().includes(query));
    while (topicOptions.firstChild) topicOptions.removeChild(topicOptions.firstChild);
    if (matches.length){
      for (const topic of matches){
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'excel-import-topic-option';
        option.setAttribute('role', 'option');
        option.dataset.topic = topic;
        option.textContent = topic;
        topicOptions.append(option);
      }
    } else {
      const empty = document.createElement('p');
      empty.className = 'excel-import-topic-empty';
      empty.textContent = 'Không tìm thấy chủ đề phù hợp.';
      topicOptions.append(empty);
    }
    const exists = topics.some(t => t.toLocaleLowerCase() === query);
    topicAdd.hidden = !query || exists;
    topicAdd.textContent = query && !exists ? `＋ Thêm chủ đề "${topicSearch.value.trim()}"` : '';
  }

  function chooseExcelImportTopic(topic){
    const selected = words.map(w => w.topic).find(t =>
      typeof t === 'string' && t.toLocaleLowerCase() === topic.trim().toLocaleLowerCase()
    ) || topic.trim();
    if (!selected) return;
    topicToggle.dataset.topic = selected;
    topicToggle.textContent = selected;
    topicMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    $('excelImportTopicStatus').textContent = '';
  }

  function downloadExcelImportTemplate(){
    if (!window.XLSX) return alert('Chưa tải được thư viện Excel. Kiểm tra mạng rồi tải lại trang.');
    const ws = XLSX.utils.aoa_to_sheet([HEAD, ['你好','nǐ hǎo','Xin chào','你好，老师！']]);
    ws['!cols'] = [{wch:16},{wch:18},{wch:24},{wch:36}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Từ vựng');
    XLSX.writeFile(wb, 'mau-tu-vung.xlsx');
  }

  function openExcelImportDialog(preselectedTopic = ''){
    topicToggle.dataset.topic = preselectedTopic;
    topicToggle.textContent = preselectedTopic || 'Chọn chủ đề…';
    topicSearch.value = '';
    $('excelImportTopicStatus').textContent = '';
    topicMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    renderExcelImportTopics();
    dialog.showModal();
  }
  $('imp').onclick = () => openExcelImportDialog();
  $('topicDetailImport').onclick = () => openExcelImportDialog($('topicDetail').dataset.topic);
  $('excelImportClose').onclick = () => dialog.close();
  topicToggle.onclick = () => {
    topicMenu.hidden = !topicMenu.hidden;
    topicToggle.setAttribute('aria-expanded', String(!topicMenu.hidden));
    if (!topicMenu.hidden){
      renderExcelImportTopics();
      topicSearch.focus();
    }
  };
  topicSearch.oninput = renderExcelImportTopics;
  topicOptions.onclick = e => {
    const option = e.target.closest('button[data-topic]');
    if (option) chooseExcelImportTopic(option.dataset.topic);
  };
  topicAdd.onclick = () => chooseExcelImportTopic(topicSearch.value);
  $('excelImportTemplate').onclick = downloadExcelImportTemplate;
  $('excelImportChoose').onclick = () => {
    if (!topicToggle.dataset.topic){
      $('excelImportTopicStatus').textContent = 'Hãy chọn hoặc thêm chủ đề trước khi chọn file.';
      topicToggle.focus();
      return;
    }
    $('excelImportTopicStatus').textContent = '';
    fileInput.click();
  };
  fileInput.onchange = async e => {
    const f = e.target.files[0];
    if (!f) { e.target.value = ''; return; }
    const topic = topicToggle.dataset.topic;
    try {
      const data = await f.arrayBuffer();
      const wb = /\.csv$/i.test(f.name) ? XLSX.read(new TextDecoder().decode(data), {type:'string'}) : XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, defval:''});
      const norm = s => String(s).normalize('NFC').trim().toLowerCase();
      const col = HEAD.map(h => (rows[0] || []).map(norm).indexOf(norm(h)));
      if (col.includes(-1)) return alert('Dòng đầu phải có đủ 4 cột: ' + HEAD.join(', '));
      let added = 0, skipped = 0;
      for (const r of rows.slice(1)){
        const [hz,py,vi,ex] = col.map(i => String(r[i] ?? '').trim());
        if (!hz && !vi) continue;
        if (!han(hz).length || !vi || words.some(w => w.topic === topic && w.hz === hz)) { skipped++; continue; }
        words.push({id:uid(), u:Date.now(), topic, hz, py, vi, ex}); added++;
      }
      persist(); render(); refresh();
      dialog.close();
      alert(`Đã thêm ${added} từ, bỏ qua ${skipped} dòng (trùng hoặc thiếu dữ liệu).`);
    } catch { alert('Không đọc được file. Hãy dùng file mẫu .xlsx.'); }
    finally { e.target.value = ''; }
  };
})();

/* Học viết */
let listen = false, graded = -1, queue = [], pos = 0, ci = 0, writer = null, stroke = 0, errors = 0, helped = false, weak = [], token = 0;
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; };

function start(list){
  if (!window.HanziWriter) return alert('Chưa tải được thư viện viết chữ. Kiểm tra mạng rồi tải lại trang.');
  if (!list.length) return alert('Chủ đề này chưa có từ nào.');
  queue = [...list].sort(() => Math.random() - .5);
  pos = 0; weak = []; graded = -1;
  $('list').hidden = true; $('study').hidden = false;
  loadWord();
}
function loadWord(){
  token++; $('pad').innerHTML = ''; writer = null;
  const done = pos >= queue.length;
  for (const id of ['say','sayex','pad','eye','hanziEye','slots','hint','show','redo','next']) $(id).hidden = done;
  $('again').hidden = !(done && weak.length);
  $('pinyin').hidden = true; $('eye').textContent = '👁 Hiện pinyin';
  $('hanziReveal').hidden = true; $('hanziEye').textContent = '👁 Hiện chữ Hán';
  if (done){
    $('progress').textContent = '';
    $('meaning').textContent = 'Hoàn thành bài học 🎉';
    say(`Viết tốt ${queue.length - weak.length}/${queue.length} từ.`);
    return;
  }
  const w = queue[pos];
  ci = 0; helped = false; errors = 0;
  $('progress').textContent = `Từ ${pos+1}/${queue.length}`;
  $('meaning').textContent = listen ? 'Nghe rồi viết lại' : w.vi;
  if (listen) speak(w.hz);
  $('pinyin').textContent = w.py || '(chưa có pinyin)';
  $('next').textContent = 'Bỏ qua';
  loadChar();
}
function slots(){
  $('slots').textContent = han(queue[pos].hz).map((c,i) => i < ci ? c : '＿').join('');
}
function loadChar(){
  const t = ++token, chars = han(queue[pos].hz);
  slots(); say(`Viết chữ thứ ${ci+1}/${chars.length} theo đúng thứ tự nét.`);
  $('pad').innerHTML = '<svg viewBox="0 0 100 100"><path d="M0 0L100 100M100 0L0 100M50 0V100M0 50H100" stroke="#e8a9a2" stroke-width=".4" stroke-dasharray="2" fill="none"/></svg>';
  const size = $('pad').clientWidth;
  writer = HanziWriter.create($('pad'), chars[ci], {
    width:size, height:size, padding:16, showCharacter:false, showOutline:false,
    strokeColor:'#17302a', drawingColor:'#0f6b57', drawingWidth:24, highlightColor:'#e67e22',
    onLoadCharDataError: () => { if (t === token) say('Không tải được dữ liệu chữ này. Kiểm tra mạng hoặc bấm Bỏ qua.', true); }
  });
  quiz();
}
function quiz(){
  const t = token; stroke = 0;
  writer.quiz({
    showHintAfterMisses:false,
    onMistake: d => { if (t !== token) return; errors++; say(`✗ Nét ${d.strokeNum+1} chưa đúng, hãy viết lại.`, true); },
    onCorrectStroke: d => { if (t !== token) return; stroke = d.strokeNum + 1; say(`✓ Đúng. Còn ${d.strokesRemaining} nét.`); },
    onComplete: () => {
      if (t !== token) return;
      ci++; slots();
      if (ci < han(queue[pos].hz).length){
        say('✓ Đúng chữ này!');
        setTimeout(() => { if (t === token) loadChar(); }, 800);
      } else {
        const w = queue[pos];
        if (helped || errors > 2) markWeak(); else mark(true);
        say(`✓ Chính xác: ${w.hz}${w.ex ? ' · Ví dụ: ' + w.ex : ''}`);
        $('next').textContent = 'Từ tiếp theo';
      }
    }
  });
}
function mark(good){ if (graded !== pos){ graded = pos; grade(queue[pos], good); } }
function markWeak(){ mark(false); if (!weak.includes(queue[pos])) weak.push(queue[pos]); }
const active = () => writer && ci < han(queue[pos].hz).length;

$('hint').onclick = () => {
  if (!active()) return;
  helped = true; writer.highlightStroke(stroke);
  say(`Nét ${stroke+1} đang sáng lên, hãy viết theo.`);
};
$('show').onclick = async () => {
  if (!active()) return;
  helped = true; const t = ++token, w = writer;
  say('Quan sát thứ tự nét, sau đó tự viết lại.');
  w.cancelQuiz();
  await w.animateCharacter();
  setTimeout(() => { if (t !== token) return; w.hideCharacter(); quiz(); say('Đến lượt bạn viết.'); }, 900);
};
$('redo').onclick = () => { if (!writer) return; if (ci >= han(queue[pos].hz).length) ci--; $('next').textContent = 'Bỏ qua'; loadChar(); };
$('next').onclick = () => { if (ci < han(queue[pos].hz).length) markWeak(); pos++; loadWord(); };
$('eye').onclick = () => {
  const p = $('pinyin'); p.hidden = !p.hidden;
  $('eye').textContent = p.hidden ? '👁 Hiện pinyin' : '🙈 Ẩn pinyin';
};
$('hanziEye').onclick = () => {
  const reveal = $('hanziReveal'); reveal.hidden = !reveal.hidden;
  if (!reveal.hidden) reveal.textContent = queue[pos].hz;
  $('hanziEye').textContent = reveal.hidden ? '👁 Hiện chữ Hán' : '🙈 Ẩn chữ Hán';
};
$('say').onclick = () => speak(queue[pos].hz);
$('sayex').onclick = () => speak(queue[pos].ex || queue[pos].hz);
$('again').onclick = () => start(weak);
$('exit').onclick = () => { token++; writer?.cancelQuiz(); $('study').hidden = true; $('list').hidden = false; };

