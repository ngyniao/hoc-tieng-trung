const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
let dead = load('tt.dead', {}), log = load('tt.log', {}), goal = load('tt.goal', 20);
const DAY = 864e5, GAP = [0,1,3,7,14,30,60];
const dayKey = (t = Date.now()) => new Date(t).toLocaleDateString('sv');
const dueList = () => words.filter(w => (w.due || 0) <= Date.now());
const shuffle = a => [...a].sort(() => Math.random() - .5);

function speak(text){
  if (!window.speechSynthesis) return alert('Thiết bị không hỗ trợ phát âm.');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-CN'; u.rate = .8;
  speechSynthesis.speak(u);
}
/* SRS: đúng thì giãn ra, sai thì ôn lại ngay */
function grade(w, good){
  w.box = good ? Math.min((w.box || 0) + 1, GAP.length - 1) : 0;
  w.due = Date.now() + GAP[w.box] * DAY;
  w[good ? 'ok' : 'bad'] = (w[good ? 'ok' : 'bad'] || 0) + 1;
  w.u = Date.now();
  log[dayKey()] = (log[dayKey()] || 0) + 1;
  save('tt.log', log); persist(); render(); refresh();
}
function refresh(){ $('due').textContent = `Ôn hôm nay (${dueList().length})`; }

const speakingPracticeController = (() => {
  let recognition = null, attempt = 0, isRecording = false, isManualStop = true;
  let finalTranscript = '', interimTranscript = '', finalAlternatives = [];
  let seenFinalResultIndexes = new Set(), manualStopPending = false;
  let manualStopTimer = 0, audioCapture = null, recordedAudioUrl = null, playbackAudio = null, audioGeneration = 0;
  const normalize = value => String(value ?? '').normalize('NFC').replace(/[\s。，！？、,.!?；;：:]/gu, '');

  function detach(active, abort){
    if (!active) return;
    active.onstart = active.onresult = active.onerror = active.onend = null;
    if (!abort) return;
    try {
      if (typeof active.abort === 'function') active.abort();
      else if (typeof active.stop === 'function') active.stop();
    } catch (error){
      if (error.name !== 'InvalidStateError') console.warn('Không thể dừng micro:', error);
    }
  }

  function resetControls(){
    const mic = $('speakingMic');
    if (mic){ mic.classList.remove('recording'); mic.textContent = '🎤 Nhấn để nói'; mic.disabled = false; }
    const sample = $('speakingSample');
    if (sample) sample.disabled = false;
  }

  function setAudioNotice(message){
    const notice = $('speakingAudioStatus');
    if (notice){ notice.textContent = message; notice.hidden = !message; }
  }

  function stopPlayback(){
    const active = playbackAudio;
    playbackAudio = null;
    if (active){
      active.onended = active.onerror = null;
      active.pause();
      active.currentTime = 0;
    }
    const replay = $('speakingReplay');
    if (replay) replay.textContent = '🎧 Nghe lại giọng của tôi';
  }

  function clearRecordedAudio(){
    if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
    recordedAudioUrl = null;
    const replay = $('speakingReplay');
    if (replay){ replay.hidden = true; replay.disabled = true; }
  }

  function stopAudioCapture(keepRecording){
    const capture = audioCapture;
    if (!capture) return;
    audioCapture = null;
    capture.keepRecording = keepRecording;
    if (!keepRecording) capture.recorder.ondataavailable = capture.recorder.onstop = capture.recorder.onerror = null;
    try {
      if (capture.recorder.state !== 'inactive') capture.recorder.stop();
    } catch (error){
      if (error.name !== 'InvalidStateError') console.warn('Không thể dừng ghi âm:', error);
    }
    capture.stream.getTracks().forEach(track => track.stop());
  }

  function clearAudioResources(){
    audioGeneration++;
    stopPlayback();
    stopAudioCapture(false);
    clearRecordedAudio();
    setAudioNotice('');
  }

  async function startAudioCapture(generation){
    const Recorder = window.MediaRecorder;
    if (typeof Recorder !== 'function' || typeof navigator.mediaDevices?.getUserMedia !== 'function'){
      setAudioNotice('Thiết bị không hỗ trợ ghi âm để nghe lại; nhận diện vẫn hoạt động.');
      return;
    }
    let stream, capture;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (generation !== audioGeneration || !isRecording || isManualStop){
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new Recorder(stream), audioChunks = [];
      capture = {recorder, stream, audioChunks, generation, keepRecording:false};
      audioCapture = capture;
      recorder.ondataavailable = event => {
        if (event.data?.size) audioChunks.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (audioCapture === capture) audioCapture = null;
        if (!capture.keepRecording || capture.generation !== audioGeneration) return;
        clearRecordedAudio();
        const blob = new Blob(audioChunks, {type:recorder.mimeType || ''});
        if (!blob.size){
          setAudioNotice('Không thu được dữ liệu âm thanh để phát lại.');
          return;
        }
        try {
          recordedAudioUrl = URL.createObjectURL(blob);
          const replay = $('speakingReplay');
          if (replay){ replay.hidden = false; replay.disabled = false; }
          setAudioNotice('');
        } catch (error){
          console.warn('Không thể tạo bản ghi để phát lại:', error);
          setAudioNotice('Không thể tạo bản ghi để phát lại trên thiết bị này.');
        }
      };
      recorder.onerror = () => {
        if (capture.generation !== audioGeneration) return;
        capture.keepRecording = false;
        setAudioNotice('Không thể ghi lại giọng đọc; nhận diện vẫn hoạt động.');
        if (audioCapture === capture) stopAudioCapture(false);
      };
      recorder.start();
    } catch (error){
      if (stream) stream.getTracks().forEach(track => track.stop());
      if (generation === audioGeneration){
        if (capture && audioCapture === capture) stopAudioCapture(false);
        console.warn('Không thể ghi lại giọng đọc:', error);
        setAudioNotice('Không thể truy cập Micro để lưu giọng đọc; nhận diện vẫn hoạt động.');
      }
    }
  }

  function playRecordedAudio(){
    if (!recordedAudioUrl) return;
    window.speechSynthesis?.cancel();
    stopPlayback();
    const replay = $('speakingReplay');
    const audio = new Audio(recordedAudioUrl);
    playbackAudio = audio;
    if (replay) replay.textContent = '⏸ Đang phát...';
    audio.onended = () => {
      if (playbackAudio !== audio) return;
      playbackAudio = null;
      if (replay) replay.textContent = '🎧 Nghe lại giọng của tôi';
    };
    audio.onerror = () => {
      if (playbackAudio !== audio) return;
      playbackAudio = null;
      if (replay) replay.textContent = '🎧 Nghe lại giọng của tôi';
      setAudioNotice('Không thể phát lại bản ghi âm.');
    };
    const handlePlaybackError = error => {
      if (playbackAudio !== audio) return;
      playbackAudio = null;
      if (replay) replay.textContent = '🎧 Nghe lại giọng của tôi';
      console.warn('Không thể phát lại bản ghi âm:', error);
      setAudioNotice('Không thể phát lại bản ghi âm.');
    };
    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(handlePlaybackError);
    } catch (error){ handlePlaybackError(error); }
  }

  function stopRecognition(){
    isRecording = false;
    isManualStop = true;
    manualStopPending = false;
    attempt++;
    clearTimeout(manualStopTimer); manualStopTimer = 0;
    const active = recognition;
    recognition = null;
    detach(active, true);
    resetControls();
  }

  function stop(){
    stopRecognition();
    clearAudioResources();
  }

  function show(w, advance){
    stop();
    const recognitionType = window.SpeechRecognition || window.webkitSpeechRecognition;
    $('card').innerHTML = `<div class="speaking-card">
      <p class="big speaking-hanzi" lang="zh-CN">${esc(w.hz)}</p>
      <p class="speaking-pinyin">${esc(w.py || 'Chưa có pinyin')}</p>
      <p class="speaking-meaning">${esc(w.vi)}</p>
      <div class="speaking-controls">
        <button type="button" id="speakingSample">🔊 Nghe mẫu</button>
        <button type="button" id="speakingReplay" class="speaking-replay" hidden disabled>🎧 Nghe lại giọng của tôi</button>
        <button type="button" id="speakingMic" class="primary speaking-mic">🎤 Nhấn để nói</button>
        <button type="button" id="speakingRetry" hidden>Thử lại</button>
        <button type="button" id="speakingSkip">Bỏ qua</button>
      </div>
      <p id="speakingStatus" class="speaking-status" role="status" aria-live="polite">Nhấn micro rồi đọc từ tiếng Trung.</p>
      <p id="speakingAudioStatus" class="mute speaking-audio-status" role="status" aria-live="polite" hidden></p>
      <p class="mute">Kết quả nhận diện:</p>
      <p id="speakingResult" class="speaking-result">Chưa có kết quả.</p>
      <div id="speakingSelfRate" class="speaking-self-rate" hidden>
        <button type="button" id="speakingSelfCorrect">Tôi đã đọc đúng</button>
        <button type="button" id="speakingSelfWrong">Chưa nhớ</button>
      </div>
      <button type="button" id="speakingNext" class="primary" hidden>Từ tiếp theo →</button>
    </div>`;
    const status = $('speakingStatus'), resultText = $('speakingResult');
    const mic = $('speakingMic'), sample = $('speakingSample');
    const replay = $('speakingReplay');
    const retry = $('speakingRetry'), skip = $('speakingSkip');
    const selfRate = $('speakingSelfRate'), next = $('speakingNext');
    let completed = false;

    function renderResult(){
      const heard = (finalTranscript + interimTranscript).trim();
      resultText.innerHTML = heard ? esc(heard) : 'Chưa có kết quả.';
    }

    function finish(good, message){
      if (completed) return;
      completed = true;
      stopRecognition();
      grade(w, good);
      status.textContent = message;
      status.className = `speaking-status ${good ? 'good' : 'warning'}`;
      mic.disabled = true; sample.disabled = true;
      retry.hidden = true; skip.hidden = true; selfRate.hidden = true; next.hidden = false;
    }

    function showManual(message, unavailable = false){
      stop();
      status.textContent = message;
      status.className = 'speaking-status warning';
      retry.hidden = true;
      selfRate.hidden = false;
      if (unavailable){
        mic.disabled = true;
        mic.textContent = '🎤 Micro không khả dụng';
      }
    }

    function completeManualStop(forceAbort){
      if (!manualStopPending) return;
      manualStopPending = false;
      clearTimeout(manualStopTimer); manualStopTimer = 0;
      const active = recognition;
      recognition = null;
      attempt++;
      detach(active, forceAbort);
      resetControls();

      const heard = (finalTranscript + interimTranscript).trim();
      renderResult();
      if (!heard){
        status.textContent = "Chưa thu được giọng nói nào, hãy bấm 'Nhấn để nói' để thử lại.";
        status.className = 'speaking-status warning';
        retry.hidden = false;
        return;
      }
      const expected = normalize(w.hz);
      const correct = !!expected && [heard, ...finalAlternatives].some(text => normalize(text) === expected);
      if (correct) finish(true, 'Chính xác!');
      else {
        status.textContent = 'Chưa khớp, hãy thử lại hoặc bỏ qua.';
        status.className = 'speaking-status warning';
        retry.hidden = false;
      }
    }

    function requestManualStop(){
      if (!isRecording || isManualStop) return;
      isRecording = false;
      isManualStop = true;
      manualStopPending = true;
      mic.disabled = true;
      mic.classList.remove('recording');
      mic.textContent = '⏳ Đang hoàn tất...';
      status.textContent = 'Đang hoàn tất nhận diện...';
      manualStopTimer = setTimeout(() => completeManualStop(true), 300);
      if (!audioCapture && $('speakingAudioStatus').hidden) setAudioNotice('Chưa tạo được bản ghi âm để nghe lại.');
      stopAudioCapture(true);
      if (!recognition){ completeManualStop(false); return; }
      try { recognition.stop(); }
      catch (error){
        if (error.name !== 'InvalidStateError') console.warn('Không thể dừng micro:', error);
      }
    }

    function errorMessage(code){
      if (code === 'not-allowed' || code === 'service-not-allowed') return 'Vui lòng cấp quyền Micro cho trình duyệt để tiếp tục.';
      if (code === 'audio-capture') return 'Không tìm thấy Micro hoặc Micro đang được ứng dụng khác sử dụng.';
      if (code === 'network') return 'Trình duyệt/mạng hiện không kết nối được dịch vụ nhận diện giọng nói.';
      return 'Không thể nhận diện giọng nói lúc này. Hãy thử lại hoặc tự đánh giá bên dưới.';
    }

    function startRecognition(){
      if (completed || isRecording) return;
      clearAudioResources();
      setAudioNotice('');
      const currentAudioGeneration = audioGeneration;
      window.speechSynthesis?.cancel();
      isRecording = true;
      isManualStop = false;
      manualStopPending = false;
      finalTranscript = '';
      interimTranscript = '';
      finalAlternatives = [];
      seenFinalResultIndexes = new Set();
      resultText.textContent = 'Chưa có kết quả.';
      status.textContent = "🔴 Đang ghi âm... Hãy đọc từ vựng và nhấn 'Dừng ghi âm' khi xong.";
      status.className = 'speaking-status';
      retry.hidden = true; selfRate.hidden = true;
      mic.classList.add('recording');
      mic.textContent = '⏹ Dừng ghi âm';
      mic.disabled = false;
      sample.disabled = true;

      if (typeof recognitionType !== 'function'){
        showManual('Trình duyệt không hỗ trợ nhận diện giọng nói. Bạn có thể tự đánh giá bên dưới.', true);
        return;
      }
      let active;
      try { active = new recognitionType(); }
      catch { showManual('Không thể khởi động nhận diện giọng nói. Bạn có thể tự đánh giá bên dưới.', true); return; }
      const currentAttempt = ++attempt;
      recognition = active;
      active.lang = 'zh-CN';
      active.continuous = true;
      active.interimResults = true;
      active.maxAlternatives = 3;
      active.onstart = () => {
        if (currentAttempt !== attempt || recognition !== active) return;
        status.textContent = "🔴 Đang ghi âm... Hãy đọc từ vựng và nhấn 'Dừng ghi âm' khi xong.";
      };
      active.onresult = event => {
        if (currentAttempt !== attempt || recognition !== active || (!isRecording && !manualStopPending)) return;
        const interimParts = [];
        for (let i = 0; i < event.results.length; i++){
          const result = event.results[i];
          const alternatives = Array.from(result, item => item.transcript || '');
          const transcript = alternatives[0] || '';
          if (result.isFinal){
            if (!seenFinalResultIndexes.has(i)){
              finalTranscript += transcript;
              if (!finalAlternatives.length) finalAlternatives = Array.from({length:3}, (_, index) => alternatives[index] || transcript);
              else finalAlternatives = finalAlternatives.map((candidate, index) => candidate + (alternatives[index] || transcript));
              seenFinalResultIndexes.add(i);
            }
          } else interimParts.push(transcript);
        }
        interimTranscript = interimParts.join('');
        renderResult();
      };
      active.onerror = event => {
        if (currentAttempt !== attempt || recognition !== active) return;
        if ((isRecording && !isManualStop || manualStopPending) && (event.error === 'no-speech' || event.error === 'aborted')) return;
        if (isManualStop && event.error === 'aborted') return;
        showManual(errorMessage(event.error));
      };
      active.onend = () => {
        if (currentAttempt !== attempt || recognition !== active) return;
        if (manualStopPending){
          completeManualStop(false);
          return;
        }
        if (isRecording && !isManualStop){
          if (interimTranscript){
            finalTranscript += interimTranscript;
            if (finalAlternatives.length) finalAlternatives = finalAlternatives.map(candidate => candidate + interimTranscript);
            else finalAlternatives = Array(3).fill(interimTranscript);
            interimTranscript = '';
            renderResult();
          }
          seenFinalResultIndexes = new Set();
          try { active.start(); }
          catch (error){
            showManual(errorMessage(error.name === 'NotAllowedError' ? 'not-allowed' : 'network'));
          }
        }
      };
      startAudioCapture(currentAudioGeneration);
      try { active.start(); }
      catch (error){
        if (currentAttempt !== attempt || recognition !== active) return;
        showManual(errorMessage(error.name === 'NotAllowedError' || error.name === 'SecurityError' ? 'not-allowed' : 'network'));
      }
    }

    sample.onclick = () => speak(w.hz);
    replay.onclick = playRecordedAudio;
    mic.onclick = () => isRecording ? requestManualStop() : startRecognition();
    retry.onclick = () => { stop(); startRecognition(); };
    skip.onclick = () => {
      if (completed) return;
      completed = true;
      stop();
      grade(w, false);
      advance();
    };
    $('speakingSelfCorrect').onclick = () => finish(true, 'Đã ghi nhận: bạn đã đọc đúng.');
    $('speakingSelfWrong').onclick = () => finish(false, 'Đã ghi nhận: cần ôn lại từ này.');
    next.onclick = () => {
      if (completed){
        stop();
        advance();
      }
    };
  }

  return {show, stop};
})();

/* Kiểu luyện tập */
let set = [], n = 0, score = 0;
function run(list){
  speakingPracticeController.stop();
  const mode = $('mode').value;
  if (!list.length) return alert('Không có từ nào để học.');
  listen = mode === 'listen';
  if (mode === 'write' || listen) return start(list);
  set = shuffle(list); n = score = 0;
  $('list').hidden = true; $('practice').hidden = false; step();
}
function step(){
  speakingPracticeController.stop();
  const w = set[n], mode = $('mode').value, c = $('card');
  if (!w){ c.innerHTML = `<p class="big">Đúng ${score}/${set.length}</p>`; $('pprog').textContent = ''; return; }
  $('pprog').textContent = `Từ ${n+1}/${set.length}`;
  if (mode === 'speaking'){
    speakingPracticeController.show(w, () => { n++; step(); });
    return;
  }
  c.innerHTML = `<p class="big" lang="zh-CN">${esc(w.hz)}</p><button id="p-say">🔊 Nghe</button><div class="opts" id="ans"></div><p id="fb" role="status"></p>`;
  $('p-say').onclick = () => speak(w.hz);
  const ans = $('ans');
  const button = (text, fn, box = ans) => { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; box.append(b); };
  const next = () => { n++; step(); };
  const answer = good => {
    grade(w, good); if (good) score++;
    $('fb').textContent = `${good ? '✓ Đúng' : '✗ Chưa đúng'}: ${w.py} · ${w.vi}`;
    ans.querySelectorAll('button,input').forEach(e => e.disabled = true);
    button('Tiếp theo', next, c);
  };
  if (mode === 'flash') button('Lật thẻ', () => {
    ans.innerHTML = `<p>${esc(w.py)}<br>${esc(w.vi)}<br><small>${esc(w.ex || '')}</small></p>`;
    button('Đã nhớ', () => { grade(w, true); score++; next(); });
    button('Chưa nhớ', () => { grade(w, false); next(); });
  });
  if (mode === 'choice'){
    const others = shuffle([...new Set(words.map(x => x.vi))].filter(v => v !== w.vi)).slice(0, 3);
    shuffle([w.vi, ...others]).forEach(v => button(v, () => answer(v === w.vi)));
  }
  if (mode === 'pinyin'){
    ans.innerHTML = '<input id="py" placeholder="Ví dụ: ni3 hao3" autocapitalize="off" autocomplete="off">';
    button('Kiểm tra', () => answer(clean(toMarks($('py').value)) === clean(w.py)));
  }
}
const clean = s => s.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '');
const toMarks = s => s.toLowerCase().replace(/v|u:/g, 'ü').replace(/([a-zü]+)([1-5])/g, (_, syl, t) => {
  if (t === '5') return syl;
  const v = syl.match(/a|e|o(?=u)/)?.[0] ?? syl.match(/[iouü](?=[^iouü]*$)/)?.[0];
  return v ? syl.replace(v, (v + '\u0304\u0301\u030c\u0300'[t-1]).normalize('NFC')) : syl;
});
$('topicLearn').onclick = () => run(words.filter(w => w.topic === $('topicDetail').dataset.topic));
$('due').onclick = () => run(dueList());
$('quit').onclick = () => { speakingPracticeController.stop(); $('practice').hidden = true; $('list').hidden = false; render(); };

/* Thống kê */
function showStats(){
  let streak = 0, t = Date.now();
  if (!log[dayKey(t)]) t -= DAY;
  while (log[dayKey(t)]){ streak++; t -= DAY; }
  const hard = words.filter(w => w.bad >= 2 && w.bad >= (w.ok || 0));
  $('ibody').innerHTML = `<h1>Thống kê</h1><p>Số từ đã học: ${words.filter(w => w.ok || w.bad).length}/${words.length}<br>Chuỗi ngày: ${streak}<br>Lượt ôn hôm nay: ${log[dayKey()] || 0}/${goal}</p>
    <progress max="${goal}" value="${log[dayKey()] || 0}"></progress>
    <p><label>Mục tiêu mỗi ngày <input type="number" id="goal" min="1" value="${goal}"></label></p>
    <p>Từ khó: ${hard.map(w => esc(w.hz)).join('、') || 'chưa có'}</p><button id="drill">Luyện từ khó</button>`;
  $('goal').onchange = e => { goal = Math.max(1, +e.target.value || 20); save('tt.goal', goal); showStats(); };
  $('drill').onclick = () => { $('info').close(); run(hard); };
  if (!$('info').open) $('info').showModal();
}
$('stats').onclick = showStats;

/* Sao lưu và khôi phục */
$('backup').onclick = () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(words), 'words');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(Object.entries(log).map(([day, count]) => ({day, count}))), 'log');
  XLSX.writeFile(wb, `sao-luu-${dayKey()}.xlsx`);
};
function merge(data){
  for (const [id, t] of Object.entries(data.dead || {})) dead[id] = Math.max(t, dead[id] || 0);
  const map = new Map(words.map(w => [w.id, w]));
  for (const w of data.words || []) if (!map.has(w.id) || (w.u || 0) > (map.get(w.id).u || 0)) map.set(w.id, w);
  words = [...map.values()].filter(w => !(dead[w.id] >= (w.u || 0)));
  for (const [d, c] of Object.entries(data.log || {})) log[d] = Math.max(c, log[d] || 0);
  const incomingGoal = Number(data.goal);
  if (Number.isFinite(incomingGoal) && incomingGoal >= 1){
    goal = incomingGoal;
    save('tt.goal', goal);
  }
  save(KEY, words); save('tt.dead', dead); save('tt.log', log); render(); refresh();
}
$('restore').onclick = () => $('rfile').click();
$('rfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const wb = XLSX.read(await f.arrayBuffer()), rows = s => wb.Sheets[s] ? XLSX.utils.sheet_to_json(wb.Sheets[s], {defval:''}) : [];
  if (!wb.Sheets.words) return alert('Đây không phải file sao lưu.');
  const list = rows('words');
  list.forEach(w => { delete dead[w.id]; w.u = Date.now(); });
  merge({words:list, log:Object.fromEntries(rows('log').map(r => [r.day, r.count]))});
  persist(); alert(`Đã khôi phục ${list.length} từ.`);
};

render(); refresh();
