const $ = id => document.getElementById(id);
const KEY = 'tiengtrung.words';
const HEAD = ['Tiếng Trung','Pinyin','Tiếng Việt','Bài học','Ví dụ (Tiếng Trung)','Ví dụ (Pinyin)','Ví dụ (Tiếng Việt)'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const han = s => [...s].filter(c => /\p{Script=Han}/u.test(c));
const COMMON_LESSON_LABEL = 'Từ vựng chung (Chưa phân bài)';
function parseExampleData(word){
  const parts = String(word?.ex ?? '').split(/\s*\|\s*/);
  return {
    hz: (parts[0] || '').trim(),
    py: String(word?.ex_py ?? parts[1] ?? '').trim(),
    vi: String(word?.ex_vi ?? parts[2] ?? '').trim()
  };
}

let words;
try { words = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (!words) words = [
  ['你好','nǐ hǎo','Xin chào','你好，很高兴认识你。'],
  ['谢谢','xièxie','Cảm ơn','谢谢你！'],
  ['再见','zàijiàn','Tạm biệt','明天再见。']
].map(([hz,py,vi,ex]) => ({id:'s-'+hz, u:0, topic:'Chủ đề 1', hz, py, vi, ex}));

let customTopics;
try {
  const savedTopics = JSON.parse(localStorage.getItem('tt.topics'));
  customTopics = Array.isArray(savedTopics) ? savedTopics.filter(topic => typeof topic === 'string' && topic.trim()) : [];
} catch { customTopics = []; }
function loadTopicMap(key){
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
let topicDeleted = loadTopicMap('tt.topicDeleted'), topicUpdated = loadTopicMap('tt.topicUpdated');
let lessonDeleted = loadTopicMap('tt.lessonDeleted'), lessonUpdated = loadTopicMap('tt.lessonUpdated');
let customLessons;
try {
  const savedLessons = JSON.parse(localStorage.getItem('tt.lessons'));
  customLessons = Array.isArray(savedLessons) ? savedLessons.filter(lesson =>
    lesson && typeof lesson.topic === 'string' && lesson.topic.trim()
      && typeof lesson.name === 'string' && lesson.name.trim()
  ) : [];
} catch { customLessons = []; }

function lessonKey(topic, name){
  return JSON.stringify([String(topic || ''), String(name || '')]);
}

function allLessonRecords(){
  const records = [...customLessons];
  const wordTimes = new Map();
  for (const word of words){
    if (typeof word.topic === 'string' && word.topic.trim()
      && typeof word.lesson === 'string' && word.lesson.trim()){
      records.push({topic:word.topic, name:word.lesson});
      const key = lessonKey(word.topic, word.lesson);
      wordTimes.set(key, Math.max(wordTimes.get(key) || 0, Number(word.u) || 0));
    }
  }
  const unique = new Map();
  for (const lesson of records){
    const topic = String(lesson.topic || '').trim(), name = String(lesson.name || '').trim();
    if (!topic || !name) continue;
    const key = lessonKey(topic, name);
    if (unique.has(key)) continue;
    const updatedAt = Number(lessonUpdated[key]) || wordTimes.get(key) || 1;
    if ((Number(lessonDeleted[key]) || 0) < updatedAt) unique.set(key, {topic, name});
  }
  return [...unique.values()];
}

function lessonsForTopic(topic){
  return allLessonRecords().filter(lesson => lesson.topic === topic)
    .map(lesson => lesson.name)
    .sort((left, right) => left.localeCompare(right, 'vi', {numeric:true, sensitivity:'base'}));
}

function saveLessonNames(){
  const active = new Set(allLessonRecords().map(lesson => lessonKey(lesson.topic, lesson.name)));
  customLessons = customLessons.filter(lesson => active.has(lessonKey(lesson.topic, lesson.name)));
  try {
    localStorage.setItem('tt.lessons', JSON.stringify(customLessons));
    localStorage.setItem('tt.lessonDeleted', JSON.stringify(lessonDeleted));
    localStorage.setItem('tt.lessonUpdated', JSON.stringify(lessonUpdated));
  } catch {
    alert('Trình duyệt không lưu được danh sách bài học. Hãy tắt chế độ ẩn danh.');
  }
}

function ensureLessonName(topic, name){
  const parent = String(topic || '').trim(), value = String(name || '').trim();
  if (!parent || !value) return '';
  const existing = lessonsForTopic(parent).find(item => item.toLocaleLowerCase() === value.toLocaleLowerCase());
  if (existing) return existing;
  const key = lessonKey(parent, value);
  lessonUpdated[key] = Math.max(Date.now(), (Number(lessonDeleted[key]) || 0) + 1);
  customLessons.push({topic:parent, name:value});
  return value;
}

function registerLessonName(topic, name){
  const selected = ensureLessonName(topic, name);
  if (!selected) return '';
  saveLessonNames();
  if (window.changed) changed();
  render();
  return selected;
}

function renameLessonsForTopic(oldTopic, newTopic, updatedAt){
  const names = new Set(allLessonRecords().filter(lesson => lesson.topic === oldTopic).map(lesson => lesson.name));
  customLessons = customLessons.filter(lesson => lesson.topic !== oldTopic);
  for (const name of names){
    const oldKey = lessonKey(oldTopic, name), newKey = lessonKey(newTopic, name);
    const changedAt = Math.max(updatedAt, (Number(lessonUpdated[oldKey]) || 0) + 1);
    lessonDeleted[oldKey] = Math.max(Number(lessonDeleted[oldKey]) || 0, changedAt);
    lessonUpdated[newKey] = Math.max(Number(lessonUpdated[newKey]) || 0, changedAt);
    if (!customLessons.some(lesson => lesson.topic === newTopic && lesson.name === name)){
      customLessons.push({topic:newTopic, name});
    }
  }
}

function removeLessonsForTopic(topic, deletedAt){
  for (const lesson of allLessonRecords().filter(item => item.topic === topic)){
    const key = lessonKey(topic, lesson.name);
    lessonDeleted[key] = Math.max(Number(lessonDeleted[key]) || 0, deletedAt,
      (Number(lessonUpdated[key]) || 0) + 1);
  }
  customLessons = customLessons.filter(lesson => lesson.topic !== topic);
  saveLessonNames();
}

function allTopicNames(){
  return [...new Set([...customTopics, ...words.map(word => word.topic)]
    .filter(topic => typeof topic === 'string' && topic.trim()
      && (Number(topicDeleted[topic]) || 0) < (Number(topicUpdated[topic]) || 1)))];
}

function saveTopicNames(){
  try {
    localStorage.setItem('tt.topics', JSON.stringify(allTopicNames()));
    localStorage.setItem('tt.topicDeleted', JSON.stringify(topicDeleted));
    localStorage.setItem('tt.topicUpdated', JSON.stringify(topicUpdated));
  }
  catch { alert('Trình duyệt không lưu được danh sách chủ đề. Hãy tắt chế độ ẩn danh.'); }
}

function registerTopicName(topic){
  const name = String(topic || '').trim();
  if (!name) return '';
  const existing = allTopicNames().find(item => item.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (existing) return existing;
  topicUpdated[name] = Math.max(Date.now(), (topicDeleted[name] || 0) + 1);
  customTopics.push(name);
  saveTopicNames();
  if (window.changed) changed();
  render();
  return name;
}

function persist(){
  if (window.changed) changed();
  try {
    localStorage.setItem(KEY, JSON.stringify(words));
    localStorage.setItem('tt.dead', JSON.stringify(dead));
  }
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
  const topics = allTopicNames().sort((a,b) => a.localeCompare(b, 'vi', {numeric:true, sensitivity:'base'}));
  const visibleTopics = topics.filter(topic =>
    topic.toLowerCase().includes(topicQuery) ||
    lessonsForTopic(topic).some(name => name.toLowerCase().includes(topicQuery)) ||
    (groups.get(topic) || []).some(w => `${w.hz} ${w.py} ${w.vi} ${w.lesson || ''}`.toLowerCase().includes(topicQuery))
  );
  $('topicCards').innerHTML = visibleTopics.map(topic => {
    const group = groups.get(topic) || [];
    const due = group.filter(w => (w.due || 0) <= Date.now()).length;
    const lessonCount = lessonsForTopic(topic).length + (group.some(w => !String(w.lesson || '').trim()) ? 1 : 0);
    const title = topic || 'Chủ đề chưa đặt tên';
    return `<article class="topic-card">
      <div class="topic-card-heading"><h2>${esc(title)}</h2>
        <div class="topic-manage-actions">
          <button type="button" data-topic-manage="edit" data-topic="${esc(topic)}" aria-label="Sửa chủ đề ${esc(title)}">✏️ Sửa</button>
          <button type="button" data-topic-manage="delete" data-topic="${esc(topic)}" class="danger" aria-label="Xóa chủ đề ${esc(title)}">🗑️ Xóa</button>
        </div>
      </div>
      <p class="topic-card-stats">${lessonCount} bài · ${group.length} từ · ${due} đến hạn</p>
      <div class="topic-card-actions">
        <button class="primary" data-topic-action="learn" data-topic="${esc(topic)}">Học chủ đề này</button>
        <button data-topic-action="view" data-topic="${esc(topic)}">Xem chi tiết</button>
      </div>
    </article>`;
  }).join('');
  const homeEmpty = $('topicHomeEmpty');
  homeEmpty.hidden = false;
  if (!topics.length) homeEmpty.textContent = 'Chưa có chủ đề nào. Hãy dùng “＋ Thêm chủ đề” để bắt đầu.';
  else if (!visibleTopics.length) homeEmpty.textContent = 'Không tìm thấy chủ đề hoặc từ vựng phù hợp.';
  else homeEmpty.hidden = true;

  const topicDetail = $('topicDetail'), lessonDetail = $('lessonDetail');
  const activeTopics = allTopicNames();
  if (!topicDetail.hidden){
    const topic = topicDetail.dataset.topic ?? '';
    const group = groups.get(topic) || [];
    if (!activeTopics.includes(topic)){
      topicDetail.hidden = true;
      topicDetail.dataset.topic = '';
      lessonDetail.hidden = true;
      lessonDetail.dataset.topic = '';
      $('topicHome').hidden = false;
      return;
    }
    $('topicTitle').textContent = topic || 'Chủ đề chưa đặt tên';
    const lessonNames = lessonsForTopic(topic);
    const unassignedWords = group.filter(w => !String(w.lesson || '').trim());
    $('topicCount').textContent = `${group.length} từ · ${lessonNames.length + (unassignedWords.length ? 1 : 0)} bài`;
    const query = $('lessonSearch').value.trim().toLowerCase();
    const cards = [];
    for (const name of lessonNames){
      const lessonWords = group.filter(w => w.lesson === name);
      if (query && !name.toLowerCase().includes(query)
        && !lessonWords.some(w => `${w.hz} ${w.py} ${w.vi}`.toLowerCase().includes(query))) continue;
      const learned = lessonWords.filter(w => (Number(w.ok) || 0) + (Number(w.bad) || 0) > 0).length;
      const due = lessonWords.filter(w => (w.due || 0) <= Date.now()).length;
      cards.push(`<article class="lesson-card">
        <div class="lesson-card-heading"><h3>${esc(name)}</h3>
          <div class="topic-manage-actions">
            <button type="button" data-lesson-manage="edit" data-topic="${esc(topic)}" data-lesson="${esc(name)}" aria-label="Sửa bài học ${esc(name)}">✏️ Sửa</button>
            <button type="button" data-lesson-manage="delete" data-topic="${esc(topic)}" data-lesson="${esc(name)}" class="danger" aria-label="Xóa bài học ${esc(name)}">🗑️ Xóa</button>
          </div>
        </div>
        <p class="lesson-card-stats">${lessonWords.length} từ · ${learned} đã học · ${due} đến hạn</p>
        <div class="lesson-card-actions">
          <button type="button" class="primary" data-lesson-action="learn" data-topic="${esc(topic)}" data-lesson="${esc(name)}">Học bài này</button>
          <button type="button" data-lesson-action="view" data-topic="${esc(topic)}" data-lesson="${esc(name)}">Xem từ vựng</button>
        </div>
      </article>`);
    }
    if (unassignedWords.length && (!query
      || COMMON_LESSON_LABEL.toLowerCase().includes(query)
      || unassignedWords.some(w => `${w.hz} ${w.py} ${w.vi}`.toLowerCase().includes(query)))){
      const learned = unassignedWords.filter(w => (Number(w.ok) || 0) + (Number(w.bad) || 0) > 0).length;
      const due = unassignedWords.filter(w => (w.due || 0) <= Date.now()).length;
      cards.push(`<article class="lesson-card common-lesson-card">
        <div class="lesson-card-heading"><h3>${esc(COMMON_LESSON_LABEL)}</h3></div>
        <p class="lesson-card-stats">${unassignedWords.length} từ · ${learned} đã học · ${due} đến hạn</p>
        <div class="lesson-card-actions">
          <button type="button" class="primary" data-lesson-action="learn" data-topic="${esc(topic)}" data-lesson="" data-common="true">Học bài này</button>
          <button type="button" data-lesson-action="view" data-topic="${esc(topic)}" data-lesson="" data-common="true">Xem từ vựng</button>
        </div>
      </article>`);
    }
    $('lessonCards').innerHTML = cards.join('');
    $('lessonListEmpty').hidden = !!cards.length;
    $('lessonListEmpty').textContent = query
      ? 'Không tìm thấy bài học hoặc từ vựng phù hợp.'
      : 'Chủ đề này chưa có bài học hoặc từ vựng.';
  }

  if (!lessonDetail.hidden){
    const topic = lessonDetail.dataset.topic ?? '';
    const lesson = lessonDetail.dataset.lesson ?? '';
    const isCommon = lessonDetail.dataset.common === 'true';
    const topicWords = groups.get(topic) || [];
    if (!activeTopics.includes(topic)){
      lessonDetail.hidden = true;
      lessonDetail.dataset.topic = '';
      topicDetail.hidden = true;
      topicDetail.dataset.topic = '';
      $('topicHome').hidden = false;
      return;
    }
    const group = topicWords.filter(w => isCommon
      ? !String(w.lesson || '').trim()
      : w.lesson === lesson);
    const displayName = isCommon ? COMMON_LESSON_LABEL : lesson;
    $('lessonBreadcrumbTopic').textContent = topic;
    $('lessonBreadcrumbName').textContent = displayName;
    $('lessonTitle').textContent = displayName;
    $('lessonCount').textContent = `${group.length} từ`;
    const wordQuery = $('lessonWordSearch').value.trim().toLowerCase();
    const list = group.filter(w =>
      `${w.hz} ${w.py} ${w.vi} ${w.ex || ''} ${w.ex_py || ''} ${w.ex_vi || ''}`.toLowerCase().includes(wordQuery)
    );
    $('words').innerHTML = list.map(w => {
      const example = parseExampleData(w);
      return `<li data-id="${esc(w.id)}"><span class="hz" lang="zh-CN">${esc(w.hz)}</span>
        <span class="info">${esc(w.vi)}${w.py ? `<br><small class="py">${esc(w.py)}</small>` : ''}
          ${example.hz ? `<span class="example-info"><span class="example-label">Ví dụ:</span><span class="example-hz" lang="zh-CN">${esc(example.hz)}</span>
            ${example.py ? `<span class="example-py">${esc(example.py)}</span>` : ''}
            ${example.vi ? `<span class="example-vi">${esc(example.vi)}</span>` : ''}
            <button type="button" class="example-speak" data-a="sayex" aria-label="Nghe câu ví dụ">🔊</button></span>` : ''}
        </span>
        <button data-a="say" aria-label="Nghe từ">🔊</button><button data-a="view">Xem</button><button data-a="edit">Sửa</button><button data-a="del" class="danger">Xóa</button></li>`;
    }).join('');
    $('detailEmpty').hidden = !!list.length;
    $('detailEmpty').textContent = wordQuery
      ? 'Không tìm thấy từ vựng phù hợp trong bài học này.'
      : 'Bài học này hiện chưa có từ vựng.';
  }
}

const F = $('form').elements;
let editing = null;
function openForm(w, readonly, defaultTopic = '', defaultLesson = ''){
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
  F.lesson.value = w ? String(w.lesson || '') : defaultLesson;
  $('formLessonToggle').textContent = F.lesson.value || COMMON_LESSON_LABEL;
  $('formLessonToggle').disabled = !!readonly;
  $('formLessonMenu').hidden = true;
  $('formLessonToggle').setAttribute('aria-expanded', 'false');
  $('formLessonSearch').value = '';
  $('formLessonStatus').textContent = '';
  for (const k of ['hz','py','vi']){
    F[k].value = w ? w[k] : '';
    F[k].readOnly = !!readonly;
  }
  const example = parseExampleData(w || {});
  F.ex.value = example.hz;
  F.ex_py.value = example.py;
  F.ex_vi.value = example.vi;
  F.ex.readOnly = F.ex_py.readOnly = F.ex_vi.readOnly = !!readonly;
  $('save').hidden = !!readonly;
  $('dtitle').textContent = readonly ? 'Chi tiết từ' : w ? 'Sửa từ' : 'Thêm từ mới';
  $('dlg').returnValue = '';
  $('dlg').showModal();
}
$('dlg').onclose = () => {
  if ($('dlg').returnValue !== 'ok' || $('save').hidden) return;
  const w = {...words.find(x => x.id === editing), id: editing || uid(), u: Date.now()};
  for (const k of ['topic','lesson','hz','py','vi','ex','ex_py','ex_vi']) w[k] = F[k].value.trim();
  if (!w.topic || !w.vi || !han(w.hz).length) return alert('Cần có chủ đề, nghĩa tiếng Việt và ít nhất một chữ Hán.');
  w.topic = registerTopicName(w.topic);
  if (w.lesson) w.lesson = ensureLessonName(w.topic, w.lesson);
  else w.lesson = '';
  saveLessonNames();
  const i = words.findIndex(x => x.id === w.id);
  i < 0 ? words.push(w) : words[i] = w;
  persist(); render(); refresh();
};
$('words').onclick = e => {
  const action = e.target.closest('button[data-a]');
  if (!action) return;
  const a = action.dataset.a;
  const w = words.find(x => x.id === action.closest('li').dataset.id);
  if (a === 'say') speak(w.hz);
  else if (a === 'sayex') speak(parseExampleData(w).hz);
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
$('lessonSearch').oninput = () => render();
$('lessonWordSearch').oninput = () => render();
$('topicCards').onclick = e => {
  const action = e.target.closest('button[data-topic-action]');
  if (action?.dataset.topicAction === 'learn'){
    e.stopPropagation();
    const topic = action.dataset.topic;
    const topicWords = words.filter(w => w.topic === topic);
    if (!topicWords.length) return alert('Chủ đề này chưa có từ vựng nào để học.');
    $('mode').value = 'write';
    run(topicWords);
    return;
  }
  const manage = e.target.closest('button[data-topic-manage]');
  if (manage){
    if (manage.dataset.topicManage === 'edit') openTopicEditor(manage.dataset.topic);
    else openTopicDelete(manage.dataset.topic);
    return;
  }
  if (!action) return;
  const topic = action.dataset.topic;
  const detail = $('topicDetail');
  detail.dataset.topic = topic;
  $('lessonSearch').value = '';
  $('topicHome').hidden = true;
  detail.hidden = false;
  $('lessonDetail').hidden = true;
  render();
};
$('topicBack').onclick = () => {
  $('topicDetail').hidden = true;
  $('topicDetail').dataset.topic = '';
  $('lessonDetail').hidden = true;
  $('topicHome').hidden = false;
  render();
};
$('lessonCards').onclick = e => {
  const action = e.target.closest('button[data-lesson-action]');
  const manage = e.target.closest('button[data-lesson-manage]');
  if (manage){
    if (manage.dataset.lessonManage === 'edit') openLessonEditor(manage.dataset.topic, manage.dataset.lesson);
    else openLessonDelete(manage.dataset.topic, manage.dataset.lesson);
    return;
  }
  if (!action) return;
  const topic = action.dataset.topic, lesson = action.dataset.lesson || '';
  const common = action.dataset.common === 'true';
  const lessonWords = words.filter(w => w.topic === topic && (common
    ? !String(w.lesson || '').trim()
    : w.lesson === lesson));
  if (action.dataset.lessonAction === 'learn'){
    if (!lessonWords.length) return alert('Bài học này chưa có từ vựng nào để học.');
    run(lessonWords);
    return;
  }
  $('lessonDetail').dataset.topic = topic;
  $('lessonDetail').dataset.lesson = lesson;
  $('lessonDetail').dataset.common = String(common);
  $('lessonWordSearch').value = '';
  $('lessonMode').value = $('mode').value;
  $('topicDetail').hidden = true;
  $('lessonDetail').hidden = false;
  render();
};
$('lessonBack').onclick = () => {
  $('lessonDetail').hidden = true;
  $('lessonDetail').dataset.topic = '';
  $('lessonDetail').dataset.lesson = '';
  $('lessonDetail').dataset.common = 'false';
  $('topicDetail').hidden = false;
  render();
};
$('lessonCreate').onclick = () => openLessonEditor($('topicDetail').dataset.topic);
$('lessonAdd').onclick = () => openForm(null, false, $('lessonDetail').dataset.topic,
  $('lessonDetail').dataset.common === 'true' ? '' : $('lessonDetail').dataset.lesson);
$('topicDetailEdit').onclick = () => openTopicEditor($('topicDetail').dataset.topic);
$('topicDetailDelete').onclick = () => openTopicDelete($('topicDetail').dataset.topic);

let topicEditingName = null, topicPendingDelete = null;
function openTopicEditor(topic = null){
  topicEditingName = topic;
  $('topicEditorTitle').textContent = topic === null ? 'Thêm chủ đề' : 'Sửa tên chủ đề';
  $('topicEditorName').value = topic ?? '';
  $('topicEditorError').textContent = '';
  $('topicEditorDialog').showModal();
  $('topicEditorName').focus();
  if (topic !== null) $('topicEditorName').select();
}

$('topicCreate').onclick = () => openTopicEditor();
$('topicEditorCancel').onclick = () => $('topicEditorDialog').close();
$('topicEditorForm').onsubmit = event => {
  event.preventDefault();
  const name = $('topicEditorName').value.trim();
  if (!name){
    $('topicEditorError').textContent = 'Hãy nhập tên chủ đề.';
    return;
  }
  const duplicate = allTopicNames().find(topic => topic.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (duplicate && duplicate !== topicEditingName){
    $('topicEditorError').textContent = 'Tên chủ đề này đã tồn tại.';
    return;
  }
  if (topicEditingName === name){
    $('topicEditorDialog').close();
    return;
  }
  if (topicEditingName === null){
    topicUpdated[name] = Math.max(Date.now(), (Number(topicDeleted[name]) || 0) + 1);
    customTopics.push(name);
  } else {
    const updatedAt = Math.max(Date.now(), (Number(topicUpdated[topicEditingName]) || 0) + 1,
      (Number(topicDeleted[name]) || 0) + 1, (Number(topicUpdated[name]) || 0) + 1);
    renameLessonsForTopic(topicEditingName, name, updatedAt);
    topicDeleted[topicEditingName] = updatedAt;
    topicUpdated[name] = updatedAt;
    let replaced = false;
    customTopics = customTopics.map(topic => {
      if (topic !== topicEditingName) return topic;
      replaced = true;
      return name;
    });
    if (!replaced) customTopics.push(name);
    for (const word of words){
      if (word.topic === topicEditingName){
        word.topic = name;
        word.u = updatedAt;
      }
    }
    if ($('topicDetail').dataset.topic === topicEditingName) $('topicDetail').dataset.topic = name;
    if ($('lessonDetail').dataset.topic === topicEditingName) $('lessonDetail').dataset.topic = name;
  }
  saveTopicNames();
  saveLessonNames();
  persist();
  render();
  refresh();
  $('topicEditorDialog').close();
};

let lessonEditingTopic = null, lessonEditingName = null, lessonPendingDelete = null;
function openLessonEditor(topic, name = null){
  lessonEditingTopic = topic;
  lessonEditingName = name;
  $('lessonEditorTitle').textContent = name === null ? 'Thêm bài học' : 'Sửa tên bài học';
  $('lessonEditorName').value = name ?? '';
  $('lessonEditorError').textContent = '';
  $('lessonEditorDialog').showModal();
  $('lessonEditorName').focus();
  if (name !== null) $('lessonEditorName').select();
}

$('lessonEditorCancel').onclick = () => $('lessonEditorDialog').close();
$('lessonEditorForm').onsubmit = event => {
  event.preventDefault();
  const name = $('lessonEditorName').value.trim();
  if (!name){
    $('lessonEditorError').textContent = 'Hãy nhập tên bài học.';
    return;
  }
  const duplicate = lessonsForTopic(lessonEditingTopic)
    .find(lesson => lesson.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (duplicate && duplicate !== lessonEditingName){
    $('lessonEditorError').textContent = 'Tên bài học này đã tồn tại trong chủ đề.';
    return;
  }
  if (lessonEditingName === name){
    $('lessonEditorDialog').close();
    return;
  }
  if (lessonEditingName === null){
    ensureLessonName(lessonEditingTopic, name);
  } else {
    const oldKey = lessonKey(lessonEditingTopic, lessonEditingName);
    const newKey = lessonKey(lessonEditingTopic, name);
    const updatedAt = Math.max(Date.now(), (Number(lessonUpdated[oldKey]) || 0) + 1,
      (Number(lessonDeleted[newKey]) || 0) + 1, (Number(lessonUpdated[newKey]) || 0) + 1);
    lessonDeleted[oldKey] = updatedAt;
    lessonUpdated[newKey] = updatedAt;
    customLessons = customLessons.filter(lesson =>
      lesson.topic !== lessonEditingTopic || lesson.name !== lessonEditingName);
    customLessons.push({topic:lessonEditingTopic, name});
    for (const word of words){
      if (word.topic === lessonEditingTopic && word.lesson === lessonEditingName){
        word.lesson = name;
        word.u = updatedAt;
      }
    }
    if ($('lessonDetail').dataset.topic === lessonEditingTopic
      && $('lessonDetail').dataset.lesson === lessonEditingName){
      $('lessonDetail').dataset.lesson = name;
    }
  }
  saveLessonNames();
  if (lessonEditingName !== null) persist();
  else if (window.changed) changed();
  render();
  refresh();
  $('lessonEditorDialog').close();
};

function openLessonDelete(topic, name){
  const group = words.filter(word => word.topic === topic && word.lesson === name);
  if (!group.length){
    if (!confirm(`Bạn có chắc muốn xóa bài học "${name}"?`)) return;
    removeLessonName(topic, name);
    return;
  }
  lessonPendingDelete = {topic, name};
  $('lessonDeleteMessage').textContent =
    `Bài học "${name}" đang có ${group.length} từ vựng. Chuyển từ sang bài học khác hoặc xóa toàn bộ từ.`;
  const select = $('lessonTransferTarget');
  select.replaceChildren();
  const commonOption = document.createElement('option');
  commonOption.value = '';
  commonOption.textContent = COMMON_LESSON_LABEL;
  select.append(commonOption);
  for (const target of lessonsForTopic(topic).filter(lesson => lesson !== name)){
    const option = document.createElement('option');
    option.value = target;
    option.textContent = target;
    select.append(option);
  }
  $('lessonDeleteDialog').showModal();
}

function removeLessonName(topic, name){
  const key = lessonKey(topic, name);
  lessonDeleted[key] = Math.max(Date.now(), (Number(lessonUpdated[key]) || 0) + 1);
  customLessons = customLessons.filter(lesson => lesson.topic !== topic || lesson.name !== name);
  saveLessonNames();
  if ($('lessonDetail').dataset.topic === topic && $('lessonDetail').dataset.lesson === name){
    $('lessonDetail').hidden = true;
    $('lessonDetail').dataset.topic = '';
    $('lessonDetail').dataset.lesson = '';
    $('lessonDetail').dataset.common = 'false';
    $('topicDetail').hidden = false;
  }
  persist();
  render();
  refresh();
}

$('lessonTransferConfirm').onclick = () => {
  if (!lessonPendingDelete) return;
  const {topic, name} = lessonPendingDelete, target = $('lessonTransferTarget').value;
  const updatedAt = Date.now();
  for (const word of words){
    if (word.topic === topic && word.lesson === name){
      word.lesson = target;
      word.u = updatedAt;
    }
  }
  if (target) ensureLessonName(topic, target);
  lessonPendingDelete = null;
  $('lessonDeleteDialog').close();
  removeLessonName(topic, name);
};

$('lessonDeleteAll').onclick = () => {
  if (!lessonPendingDelete) return;
  const {topic, name} = lessonPendingDelete;
  const group = words.filter(word => word.topic === topic && word.lesson === name);
  if (!confirm(`Xóa bài học "${name}" cùng toàn bộ ${group.length} từ vựng? Không thể hoàn tác.`)) return;
  const deletedAt = Date.now();
  for (const word of group) dead[word.id] = deletedAt;
  words = words.filter(word => word.topic !== topic || word.lesson !== name);
  lessonPendingDelete = null;
  $('lessonDeleteDialog').close();
  removeLessonName(topic, name);
};

$('lessonDeleteCancel').onclick = () => {
  lessonPendingDelete = null;
  $('lessonDeleteDialog').close();
};
$('lessonDeleteDialog').addEventListener('close', () => { lessonPendingDelete = null; });

function openTopicDelete(topic){
  const group = words.filter(word => word.topic === topic);
  if (!group.length){
    if (!confirm(`Bạn có chắc muốn xóa chủ đề "${topic}"?`)) return;
    removeTopicName(topic);
    return;
  }
  topicPendingDelete = topic;
  $('topicDeleteMessage').textContent = `Chủ đề "${topic}" đang có ${group.length} từ vựng. Chọn chuyển từ sang chủ đề khác hoặc xóa toàn bộ từ.`;
  const targets = allTopicNames().filter(name => name !== topic);
  const select = $('topicTransferTarget');
  select.replaceChildren();
  for (const name of targets){
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.append(option);
  }
  $('topicTransferArea').hidden = !targets.length;
  $('topicTransferUnavailable').hidden = !!targets.length;
  $('topicTransferConfirm').disabled = !targets.length;
  $('topicDeleteDialog').showModal();
}

function removeTopicName(topic){
  const deletedAt = Math.max(Date.now(), (Number(topicUpdated[topic]) || 0) + 1);
  topicDeleted[topic] = deletedAt;
  customTopics = customTopics.filter(name => name !== topic);
  removeLessonsForTopic(topic, deletedAt);
  saveTopicNames();
  if ($('topicDetail').dataset.topic === topic){
    $('topicDetail').dataset.topic = '';
    $('topicDetail').hidden = true;
    $('topicHome').hidden = false;
  }
  persist();
  render();
  refresh();
}

$('topicTransferConfirm').onclick = () => {
  if (topicPendingDelete === null) return;
  const topic = topicPendingDelete, target = $('topicTransferTarget').value;
  if (!target || target === topic) return;
  const updatedAt = Date.now();
  removeLessonsForTopic(topic, updatedAt);
  for (const word of words){
    if (word.topic === topic){
      word.topic = target;
      word.u = updatedAt;
      if (word.lesson) word.lesson = ensureLessonName(target, word.lesson);
    }
  }
  saveLessonNames();
  topicPendingDelete = null;
  $('topicDeleteDialog').close();
  removeTopicName(topic);
};

$('topicDeleteAll').onclick = () => {
  if (topicPendingDelete === null) return;
  const topic = topicPendingDelete;
  const group = words.filter(word => word.topic === topic);
  if (!confirm(`Xóa chủ đề "${topic}" cùng toàn bộ ${group.length} từ vựng? Không thể hoàn tác.`)) return;
  const deletedAt = Date.now();
  removeLessonsForTopic(topic, deletedAt);
  for (const word of group) dead[word.id] = deletedAt;
  words = words.filter(word => word.topic !== topic);
  topicPendingDelete = null;
  $('topicDeleteDialog').close();
  removeTopicName(topic);
};
$('topicDeleteCancel').onclick = () => {
  topicPendingDelete = null;
  $('topicDeleteDialog').close();
};
$('topicDeleteDialog').addEventListener('close', () => { topicPendingDelete = null; });

(() => {
  const dialog = $('dlg');
  const topicValue = $('formTopicValue');
  const topicToggle = $('formTopicToggle');
  const topicMenu = $('formTopicMenu');
  const topicSearch = $('formTopicSearch');
  const topicOptions = $('formTopicOptions');
  const topicAdd = $('formTopicAdd');
  const lessonValue = $('formLessonValue');
  const lessonToggle = $('formLessonToggle');
  const lessonMenu = $('formLessonMenu');
  const lessonSearch = $('formLessonSearch');
  const lessonOptions = $('formLessonOptions');
  const lessonAdd = $('formLessonAdd');

  function renderFormTopics(){
    const query = topicSearch.value.trim().toLocaleLowerCase();
    const topics = allTopicNames();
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
    const selected = registerTopicName(topic);
    if (!selected) return;
    if (topicValue.value !== selected){
      lessonValue.value = '';
      lessonToggle.textContent = COMMON_LESSON_LABEL;
    }
    topicValue.value = selected;
    topicToggle.dataset.topic = selected;
    topicToggle.textContent = selected;
    topicMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    $('formTopicStatus').textContent = '';
    $('formLessonStatus').textContent = '';
    lessonMenu.hidden = true;
    lessonToggle.setAttribute('aria-expanded', 'false');
    renderFormLessons();
  }

  function renderFormLessons(){
    const query = lessonSearch.value.trim().toLocaleLowerCase();
    const lessons = lessonValue.value && !lessonsForTopic(topicValue.value).includes(lessonValue.value)
      ? [...lessonsForTopic(topicValue.value), lessonValue.value]
      : lessonsForTopic(topicValue.value);
    lessonOptions.replaceChildren();
    const common = document.createElement('button');
    common.type = 'button';
    common.className = 'excel-import-topic-option';
    common.dataset.lessonOption = '';
    common.textContent = COMMON_LESSON_LABEL;
    common.setAttribute('aria-selected', String(!lessonValue.value));
    lessonOptions.append(common);
    const matches = lessons.filter(name => name.toLocaleLowerCase().includes(query));
    for (const name of matches){
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'excel-import-topic-option';
      option.dataset.lessonOption = name;
      option.textContent = name;
      option.setAttribute('aria-selected', String(name === lessonValue.value));
      lessonOptions.append(option);
    }
    if (!matches.length && query){
      const empty = document.createElement('p');
      empty.className = 'excel-import-topic-empty';
      empty.textContent = 'Không tìm thấy bài học phù hợp.';
      lessonOptions.append(empty);
    }
    const exists = lessons.some(name => name.toLocaleLowerCase() === query);
    lessonAdd.hidden = !topicValue.value || !query || exists;
    lessonAdd.textContent = query && !exists ? `＋ Thêm bài học "${lessonSearch.value.trim()}"` : '';
  }

  function chooseFormLesson(name){
    if (!name){
      lessonValue.value = '';
      lessonToggle.textContent = COMMON_LESSON_LABEL;
    } else {
      const selected = registerLessonName(topicValue.value, name);
      if (!selected){
        $('formLessonStatus').textContent = 'Hãy chọn chủ đề trước khi tạo bài học.';
        return;
      }
      lessonValue.value = selected;
      lessonToggle.textContent = selected;
    }
    lessonMenu.hidden = true;
    lessonToggle.setAttribute('aria-expanded', 'false');
    $('formLessonStatus').textContent = '';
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
  lessonToggle.onclick = () => {
    lessonMenu.hidden = !lessonMenu.hidden;
    lessonToggle.setAttribute('aria-expanded', String(!lessonMenu.hidden));
    if (!lessonMenu.hidden){
      renderFormLessons();
      lessonSearch.focus();
    }
  };
  lessonSearch.oninput = renderFormLessons;
  lessonOptions.onclick = e => {
    const option = e.target.closest('button[data-lesson-option]');
    if (option) chooseFormLesson(option.dataset.lessonOption);
  };
  lessonAdd.onclick = () => {
    const selected = registerLessonName(topicValue.value, lessonSearch.value);
    if (!selected){
      $('formLessonStatus').textContent = 'Hãy chọn chủ đề trước khi tạo bài học.';
      return;
    }
    lessonValue.value = selected;
    lessonToggle.textContent = selected;
    lessonMenu.hidden = true;
    lessonToggle.setAttribute('aria-expanded', 'false');
    $('formLessonStatus').textContent = '';
  };
  dialog.addEventListener('close', () => {
    topicMenu.hidden = true;
    lessonMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    lessonToggle.setAttribute('aria-expanded', 'false');
    topicSearch.value = '';
    lessonSearch.value = '';
  });
})();

(() => {
  const dialog = $('excelImportDialog');
  const topicToggle = $('excelImportTopicToggle');
  const topicMenu = $('excelImportTopicMenu');
  const topicSearch = $('excelImportTopicSearch');
  const topicOptions = $('excelImportTopicOptions');
  const topicAdd = $('excelImportTopicAdd');
  const lessonToggle = $('excelImportLessonToggle');
  const lessonMenu = $('excelImportLessonMenu');
  const lessonSearch = $('excelImportLessonSearch');
  const lessonOptions = $('excelImportLessonOptions');
  const lessonAdd = $('excelImportLessonAdd');
  const fileInput = $('excelImportFile');

  function renderExcelImportTopics(){
    const query = topicSearch.value.trim().toLocaleLowerCase();
    const topics = allTopicNames();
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
    const selected = registerTopicName(topic);
    if (!selected) return;
    topicToggle.dataset.topic = selected;
    topicToggle.textContent = selected;
    lessonToggle.dataset.lesson = '';
    lessonToggle.textContent = COMMON_LESSON_LABEL;
    topicMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    lessonMenu.hidden = true;
    lessonToggle.setAttribute('aria-expanded', 'false');
    $('excelImportTopicStatus').textContent = '';
    $('excelImportLessonStatus').textContent = '';
    renderExcelImportLessons(selected);
  }

  function renderExcelImportLessons(topic){
    const query = lessonSearch.value.trim().toLocaleLowerCase();
    const lessons = topic ? lessonsForTopic(topic) : [];
    lessonOptions.replaceChildren();
    const common = document.createElement('button');
    common.type = 'button';
    common.className = 'excel-import-topic-option';
    common.dataset.lessonOption = '';
    common.textContent = COMMON_LESSON_LABEL;
    common.setAttribute('aria-selected', String(!lessonToggle.dataset.lesson));
    lessonOptions.append(common);
    const matches = lessons.filter(name => name.toLocaleLowerCase().includes(query));
    for (const name of matches){
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'excel-import-topic-option';
      option.dataset.lessonOption = name;
      option.textContent = name;
      option.setAttribute('aria-selected', String(name === lessonToggle.dataset.lesson));
      lessonOptions.append(option);
    }
    if (!matches.length && query){
      const empty = document.createElement('p');
      empty.className = 'excel-import-topic-empty';
      empty.textContent = 'Không tìm thấy bài học phù hợp.';
      lessonOptions.append(empty);
    }
    const exists = lessons.some(name => name.toLocaleLowerCase() === query);
    lessonAdd.hidden = !topic || !query || exists;
    lessonAdd.textContent = query && !exists ? `＋ Thêm bài học "${lessonSearch.value.trim()}"` : '';
  }

  function chooseExcelImportLesson(name){
    const selected = name ? registerLessonName(topicToggle.dataset.topic, name) : '';
    if (name && !selected){
      $('excelImportLessonStatus').textContent = 'Hãy chọn chủ đề trước khi tạo bài học.';
      return;
    }
    lessonToggle.dataset.lesson = selected;
    lessonToggle.textContent = selected || COMMON_LESSON_LABEL;
    lessonMenu.hidden = true;
    lessonToggle.setAttribute('aria-expanded', 'false');
    $('excelImportLessonStatus').textContent = '';
  }

  function downloadExcelImportTemplate(){
    if (!window.XLSX) return alert('Chưa tải được thư viện Excel. Kiểm tra mạng rồi tải lại trang.');
    const ws = XLSX.utils.aoa_to_sheet([HEAD, ['你好','nǐ hǎo','Xin chào','Bài 1: Chào anh!','你好，老师！','nǐ hǎo, lǎoshī!','Xin chào, thầy/cô!']]);
    ws['!cols'] = [{wch:16},{wch:18},{wch:24},{wch:24},{wch:36},{wch:30},{wch:30}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Từ vựng');
    XLSX.writeFile(wb, 'mau-tu-vung.xlsx');
  }

  function openExcelImportDialog(preselectedTopic = '', preselectedLesson = ''){
    topicToggle.dataset.topic = preselectedTopic;
    topicToggle.textContent = preselectedTopic || 'Chọn chủ đề…';
    lessonToggle.dataset.lesson = preselectedLesson;
    lessonToggle.textContent = preselectedLesson || COMMON_LESSON_LABEL;
    topicSearch.value = '';
    lessonSearch.value = '';
    $('excelImportTopicStatus').textContent = '';
    $('excelImportLessonStatus').textContent = '';
    topicMenu.hidden = true;
    lessonMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    lessonToggle.setAttribute('aria-expanded', 'false');
    renderExcelImportTopics();
    renderExcelImportLessons(preselectedTopic);
    dialog.showModal();
  }
  $('imp').onclick = () => openExcelImportDialog();
  $('lessonImport').onclick = () => openExcelImportDialog($('lessonDetail').dataset.topic,
    $('lessonDetail').dataset.common === 'true' ? '' : $('lessonDetail').dataset.lesson);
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
  lessonToggle.onclick = () => {
    lessonMenu.hidden = !lessonMenu.hidden;
    lessonToggle.setAttribute('aria-expanded', String(!lessonMenu.hidden));
    if (!lessonMenu.hidden){
      renderExcelImportLessons(topicToggle.dataset.topic);
      lessonSearch.focus();
    }
  };
  lessonSearch.oninput = () => renderExcelImportLessons(topicToggle.dataset.topic);
  topicOptions.onclick = e => {
    const option = e.target.closest('button[data-topic]');
    if (option) chooseExcelImportTopic(option.dataset.topic);
  };
  topicAdd.onclick = () => chooseExcelImportTopic(topicSearch.value);
  lessonOptions.onclick = e => {
    const option = e.target.closest('button[data-lesson-option]');
    if (option) chooseExcelImportLesson(option.dataset.lessonOption);
  };
  lessonAdd.onclick = () => chooseExcelImportLesson(lessonSearch.value);
  $('excelImportTemplate').onclick = downloadExcelImportTemplate;
  $('excelImportChoose').onclick = () => {
    if (!topicToggle.dataset.topic){
      $('excelImportTopicStatus').textContent = 'Hãy chọn hoặc thêm chủ đề trước khi chọn file.';
      topicToggle.focus();
      return;
    }
    $('excelImportTopicStatus').textContent = '';
    $('excelImportLessonStatus').textContent = '';
    fileInput.click();
  };
  fileInput.onchange = async e => {
    const f = e.target.files[0];
    if (!f) { e.target.value = ''; return; }
    const topic = topicToggle.dataset.topic, selectedLesson = lessonToggle.dataset.lesson || '';
    try {
      const data = await f.arrayBuffer();
      const wb = /\.csv$/i.test(f.name) ? XLSX.read(new TextDecoder().decode(data), {type:'string'}) : XLSX.read(data);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, defval:''});
      const norm = s => String(s).normalize('NFC').trim().toLowerCase();
      const headers = (rows[0] || []).map(norm);
      const column = name => headers.indexOf(norm(name));
      const hzColumn = column('Tiếng Trung'), pyColumn = column('Pinyin'), viColumn = column('Tiếng Việt');
      const lessonColumn = column('Bài học');
      const exampleHanziColumn = column('Ví dụ (Tiếng Trung)') >= 0
        ? column('Ví dụ (Tiếng Trung)')
        : column('Ví dụ');
      const examplePinyinColumn = column('Ví dụ (Pinyin)');
      const exampleVietnameseColumn = column('Ví dụ (Tiếng Việt)');
      if ([hzColumn, pyColumn, viColumn].includes(-1)){
        return alert('Dòng đầu phải có 3 cột bắt buộc: Tiếng Trung, Pinyin, Tiếng Việt. Các cột ví dụ là tùy chọn.');
      }
      const cell = (row, index) => index < 0 ? '' : String(row[index] ?? '').trim();
      let added = 0, skipped = 0;
      for (const r of rows.slice(1)){
        const hz = cell(r, hzColumn), py = cell(r, pyColumn), vi = cell(r, viColumn);
        const lesson = cell(r, lessonColumn) || selectedLesson;
        const ex = cell(r, exampleHanziColumn), ex_py = cell(r, examplePinyinColumn), ex_vi = cell(r, exampleVietnameseColumn);
        if (!hz && !vi) continue;
        if (!han(hz).length || !vi || words.some(w => w.topic === topic && w.hz === hz)) { skipped++; continue; }
        if (lesson) ensureLessonName(topic, lesson);
        words.push({id:uid(), u:Date.now(), topic, lesson, hz, py, vi, ex, ex_py, ex_vi}); added++;
      }
      saveLessonNames();
      persist(); render(); refresh();
      dialog.close();
      alert(`Đã thêm ${added} từ, bỏ qua ${skipped} dòng (trùng hoặc thiếu dữ liệu).`);
    } catch { alert('Không đọc được file. Hãy dùng file mẫu .xlsx.'); }
    finally { e.target.value = ''; }
  };
  dialog.addEventListener('close', () => {
    topicMenu.hidden = true;
    lessonMenu.hidden = true;
    topicToggle.setAttribute('aria-expanded', 'false');
    lessonToggle.setAttribute('aria-expanded', 'false');
    topicSearch.value = '';
    lessonSearch.value = '';
  });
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
        const example = parseExampleData(w);
        say(`✓ Chính xác: ${w.hz}${example.hz ? ' · Ví dụ: ' + example.hz : ''}`);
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
$('sayex').onclick = () => speak(parseExampleData(queue[pos]).hz || queue[pos].hz);
$('again').onclick = () => start(weak);
$('exit').onclick = () => { token++; writer?.cancelQuiz(); $('study').hidden = true; $('list').hidden = false; };

