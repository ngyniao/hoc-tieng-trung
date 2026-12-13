const accountSyncController = (() => {
  const LOCAL_DATA_KEYS = ['tiengtrung.words','tt.dead','tt.log','tt.goal','tt.topics','tt.topicDeleted','tt.topicUpdated','tt.lessons','tt.lessonDeleted','tt.lessonUpdated'];
  const OFFLINE_MESSAGE = 'Không có kết nối mạng, dữ liệu vẫn được lưu an toàn trên máy.';
  let client = null, configMessage = '', currentSession = null;
  let syncTimer = 0, syncInProgress = null, authRequestInProgress = false;
  let syncState = 'idle', syncMessage = '';

  function initializeClient(){
    const config = typeof CONFIG === 'undefined' ? null : CONFIG;
    const url = typeof config?.url === 'string' ? config.url.trim() : '';
    const anonKey = typeof config?.anonKey === 'string' ? config.anonKey.trim() : '';
    if (!url || !anonKey){
      configMessage = 'Supabase chưa được cấu hình. Hãy điền url và anonKey trong public/config.js. Chỉ sử dụng anon key và bật RLS.';
      return;
    }
    if (!window.supabase || typeof window.supabase.createClient !== 'function'){
      configMessage = 'Không tải được thư viện Supabase. Hãy kiểm tra kết nối mạng rồi tải lại trang.';
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:'){
        configMessage = 'URL Supabase trong public/config.js không hợp lệ.';
        return;
      }
      client = window.supabase.createClient(url, anonKey);
    } catch {
      configMessage = 'Cấu hình Supabase không hợp lệ. Hãy kiểm tra url và anonKey trong public/config.js.';
    }
  }

  function syncTimestampKey(userId){
    return `tt.sync.last.${userId}`;
  }

  function lastSyncText(userId){
    try {
      const value = Number(localStorage.getItem(syncTimestampKey(userId)));
      return Number.isFinite(value) && value > 0
        ? new Date(value).toLocaleString('vi-VN')
        : 'Chưa đồng bộ';
    } catch {
      return 'Không đọc được thời điểm đồng bộ';
    }
  }

  function setAccountStatus(message, isError = false){
    const status = $('accountStatus');
    status.textContent = message;
    status.className = `account-status${isError ? ' error' : ''}`;
  }

  function updateHeader(){
    const button = $('sync');
    if (!currentSession){
      button.textContent = '👤 Đăng nhập';
      button.title = client ? 'Đăng nhập hoặc quản lý tài khoản' : configMessage;
      button.setAttribute('aria-label', 'Đăng nhập hoặc quản lý tài khoản');
      return;
    }
    const email = currentSession.user.email || 'Tài khoản';
    const shortEmail = email.length > 25 ? `${email.slice(0, 22)}…` : email;
    const indicator = syncState === 'syncing' ? ' ⏳' : syncState === 'success' ? ' ✓' : syncState === 'error' ? ' ⚠️' : syncState === 'offline' ? ' 📴' : '';
    button.textContent = `☁️ ${shortEmail}${indicator}`;
    button.title = syncMessage || `${email} · Mở tài khoản và trạng thái đồng bộ`;
    button.setAttribute('aria-label', `${email}, ${syncMessage || 'mở tài khoản và trạng thái đồng bộ'}`);
  }

  function updateAccountView(){
    const configured = !!client;
    const configNotice = $('accountConfigNotice');
    configNotice.hidden = configured;
    configNotice.textContent = configured ? '' : configMessage;
    $('accountAuthView').hidden = !configured || !!currentSession;
    $('accountLoggedView').hidden = !configured || !currentSession;
    if (currentSession){
      $('accountEmail').textContent = currentSession.user.email || 'Không có email';
      $('accountLastSync').textContent = lastSyncText(currentSession.user.id);
    }
  }

  function setSyncState(state, message = ''){
    syncState = state;
    syncMessage = message;
    updateHeader();
    if ($('accountDialog').open && currentSession && message) setAccountStatus(message, state === 'error' || state === 'offline');
    if (currentSession && !$('accountLoggedView').hidden){
      $('accountLastSync').textContent = lastSyncText(currentSession.user.id);
    }
  }

  function authErrorMessage(error){
    const message = `${error?.code || ''} ${error?.message || error || ''}`.toLowerCase();
    if (message.includes('invalid login credentials') || message.includes('invalid credentials')) return 'Email hoặc mật khẩu không chính xác.';
    if (message.includes('user already registered') || message.includes('already registered')) return 'Email này đã được đăng ký.';
    if (message.includes('email not confirmed')) return 'Vui lòng xác nhận email trước khi đăng nhập.';
    if (message.includes('password') && (message.includes('weak') || message.includes('at least') || message.includes('short'))) return 'Mật khẩu cần có ít nhất 6 ký tự.';
    if (message.includes('rate limit') || message.includes('too many requests')) return 'Bạn thao tác quá nhanh. Vui lòng chờ một lúc rồi thử lại.';
    if (message.includes('network') || message.includes('fetch') || message.includes('offline') || !navigator.onLine) return OFFLINE_MESSAGE;
    return 'Không thể hoàn tất yêu cầu tài khoản. Vui lòng kiểm tra thông tin và thử lại.';
  }

  function syncErrorMessage(error){
    const message = `${error?.code || ''} ${error?.message || error || ''}`.toLowerCase();
    if (!navigator.onLine || message.includes('network') || message.includes('fetch') || message.includes('offline')) return OFFLINE_MESSAGE;
    return 'Không thể đồng bộ lúc này. Dữ liệu vẫn được lưu trên thiết bị; hãy thử lại sau.';
  }

  async function performSync(){
    if (!client) return {ok:false, message:configMessage};
    if (!navigator.onLine){
      setSyncState('offline', OFFLINE_MESSAGE);
      return {ok:false, offline:true, message:OFFLINE_MESSAGE};
    }
    setSyncState('syncing', 'Đang đồng bộ dữ liệu học tập…');
    try {
      const {data:sessionData, error:sessionError} = await client.auth.getSession();
      if (sessionError) throw sessionError;
      currentSession = sessionData.session;
      updateHeader();
      updateAccountView();
      if (!currentSession){
        setSyncState('idle', '');
        return {ok:false, unauthenticated:true, message:'Hãy đăng nhập để đồng bộ dữ liệu.'};
      }

      const userId = currentSession.user.id;
      const {data:cloudRow, error:readError} = await client
        .from('vaults')
        .select('data')
        .eq('user_id', userId)
        .maybeSingle();
      if (readError) throw readError;
      if (cloudRow?.data){
        if (typeof cloudRow.data !== 'object' || Array.isArray(cloudRow.data)) throw new Error('Dữ liệu đồng bộ trên máy chủ không hợp lệ.');
        merge(cloudRow.data);
      }
      render();
      refresh();

      const {error:writeError} = await client.from('vaults').upsert({
        user_id: userId,
        data: {words, dead, log, goal, topics:allTopicNames(), topicDeleted, topicUpdated,
          lessons:allLessonRecords(), lessonDeleted, lessonUpdated}
      }, {onConflict:'user_id'});
      if (writeError) throw writeError;

      const syncedAt = Date.now();
      try { localStorage.setItem(syncTimestampKey(userId), String(syncedAt)); }
      catch (error){ console.warn('Không lưu được thời điểm đồng bộ:', error); }
      setSyncState('success', `Đồng bộ thành công lúc ${new Date(syncedAt).toLocaleTimeString('vi-VN')}.`);
      updateAccountView();
      return {ok:true, syncedAt};
    } catch (error){
      const message = syncErrorMessage(error);
      setSyncState(navigator.onLine ? 'error' : 'offline', message);
      console.warn('Đồng bộ lỗi:', error);
      return {ok:false, error, message};
    }
  }

  async function syncNow(){
    if (syncInProgress) return {ok:false, busy:true, message:'Một lượt đồng bộ khác đang chạy.'};
    const task = performSync();
    syncInProgress = task;
    try { return await task; }
    finally { syncInProgress = null; }
  }

  function changed(){
    clearTimeout(syncTimer);
    syncTimer = 0;
    if (!client || !currentSession) return;
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      syncNow();
    }, 3000);
  }

  function setAuthBusy(busy){
    for (const id of ['accountLoginSubmit','accountRegisterSubmit','accountForgot','accountSyncNow','accountSignOutKeep','accountSignOutClear']){
      const button = $(id);
      if (button) button.disabled = busy;
    }
  }

  function setAccountTab(tab){
    const login = tab === 'login';
    $('accountLoginForm').hidden = !login;
    $('accountRegisterForm').hidden = login;
    $('accountLoginTab').setAttribute('aria-selected', String(login));
    $('accountRegisterTab').setAttribute('aria-selected', String(!login));
    setAccountStatus('');
  }

  function openAccountDialog(){
    $('accountLoginForm').reset();
    $('accountRegisterForm').reset();
    $('accountSignOutChoice').hidden = true;
    setAccountTab('login');
    setAccountStatus('');
    updateAccountView();
    if (!$('accountDialog').open) $('accountDialog').showModal();
  }

  async function submitLogin(event){
    event.preventDefault();
    if (!client){ setAccountStatus(configMessage, true); return; }
    const email = $('accountLoginEmail').value.trim();
    const password = $('accountLoginPassword').value;
    authRequestInProgress = true;
    setAuthBusy(true);
    setAccountStatus('Đang đăng nhập…');
    try {
      const {data, error} = await client.auth.signInWithPassword({email, password});
      if (error) throw error;
      if (!data.session){
        setAccountStatus('Không thể tạo phiên đăng nhập. Vui lòng thử lại.', true);
        return;
      }
      currentSession = data.session;
      updateHeader();
      updateAccountView();
      const result = await syncNow();
      setAccountStatus(result.ok
        ? 'Đăng nhập thành công; dữ liệu trên máy và trên đám mây đã được gộp.'
        : `Đăng nhập thành công, nhưng ${result.message || 'chưa đồng bộ được dữ liệu.'}`, !result.ok);
    } catch (error){
      setAccountStatus(authErrorMessage(error), true);
    } finally {
      authRequestInProgress = false;
      setAuthBusy(false);
    }
  }

  async function submitRegistration(event){
    event.preventDefault();
    if (!client){ setAccountStatus(configMessage, true); return; }
    const email = $('accountRegisterEmail').value.trim();
    const password = $('accountRegisterPassword').value;
    if (password.length < 6){
      setAccountStatus('Mật khẩu cần có ít nhất 6 ký tự.', true);
      return;
    }
    if (password !== $('accountRegisterConfirm').value){
      setAccountStatus('Mật khẩu xác nhận chưa khớp.', true);
      return;
    }
    authRequestInProgress = true;
    setAuthBusy(true);
    setAccountStatus('Đang tạo tài khoản…');
    try {
      const {data, error} = await client.auth.signUp({email, password});
      if (error) throw error;
      if (!data.session){
        setAccountStatus('Đăng ký thành công! Vui lòng kiểm tra hộp thư email để xác nhận tài khoản trước khi đăng nhập.');
        return;
      }
      currentSession = data.session;
      updateHeader();
      updateAccountView();
      const result = await syncNow();
      setAccountStatus(result.ok
        ? 'Tài khoản đã tạo và dữ liệu học tập đã được đồng bộ.'
        : `Tài khoản đã tạo, nhưng ${result.message || 'chưa đồng bộ được dữ liệu.'}`, !result.ok);
    } catch (error){
      setAccountStatus(authErrorMessage(error), true);
    } finally {
      authRequestInProgress = false;
      setAuthBusy(false);
    }
  }

  async function sendPasswordReset(){
    if (!client){ setAccountStatus(configMessage, true); return; }
    const email = $('accountLoginEmail').value.trim();
    if (!email){
      setAccountStatus('Nhập email để nhận liên kết đặt lại mật khẩu.', true);
      $('accountLoginEmail').focus();
      return;
    }
    authRequestInProgress = true;
    setAuthBusy(true);
    setAccountStatus('Đang gửi yêu cầu đặt lại mật khẩu…');
    try {
      const {error} = await client.auth.resetPasswordForEmail(email);
      if (error) throw error;
      setAccountStatus('Nếu email đã đăng ký, hướng dẫn đặt lại mật khẩu sẽ được gửi tới hộp thư.');
    } catch (error){
      setAccountStatus(authErrorMessage(error), true);
    } finally {
      authRequestInProgress = false;
      setAuthBusy(false);
    }
  }

  function clearLocalData(userId){
    clearTimeout(syncTimer);
    syncTimer = 0;
    let removed = true;
    try {
      for (const key of LOCAL_DATA_KEYS) localStorage.removeItem(key);
      if (userId) localStorage.removeItem(syncTimestampKey(userId));
    } catch (error){
      removed = false;
      console.warn('Không thể xóa toàn bộ dữ liệu cục bộ:', error);
    }
    words = [];
    dead = {};
    log = {};
    goal = 20;
    customTopics = [];
    customLessons = [];
    topicDeleted = {};
    topicUpdated = {};
    lessonDeleted = {};
    lessonUpdated = {};
    render();
    refresh();
    return removed;
  }

  async function signOut(clearData){
    if (!client){ setAccountStatus(configMessage, true); return; }
    const userId = currentSession?.user.id;
    clearTimeout(syncTimer);
    syncTimer = 0;
    if (syncInProgress) await syncInProgress;
    authRequestInProgress = true;
    setAuthBusy(true);
    setAccountStatus('Đang đăng xuất…');
    try {
      const {error} = await client.auth.signOut();
      if (error) throw error;
      currentSession = null;
      setSyncState('idle', '');
      updateAccountView();
      $('accountSignOutChoice').hidden = true;
      let message = 'Đã đăng xuất, dữ liệu cục bộ được giữ lại.';
      if (clearData) message = clearLocalData(userId)
        ? 'Đã đăng xuất và xóa dữ liệu học tập cục bộ trên thiết bị này.'
        : 'Đã đăng xuất nhưng trình duyệt không xóa được toàn bộ dữ liệu cục bộ.';
      else { render(); refresh(); }
      setAccountStatus(message, clearData && message.includes('không xóa'));
    } catch (error){
      setAccountStatus(authErrorMessage(error), true);
    } finally {
      authRequestInProgress = false;
      setAuthBusy(false);
    }
  }

  function initialize(){
    initializeClient();
    updateHeader();
    updateAccountView();
    $('sync').onclick = openAccountDialog;
    $('accountClose').onclick = () => $('accountDialog').close();
    $('accountLoginTab').onclick = () => setAccountTab('login');
    $('accountRegisterTab').onclick = () => setAccountTab('register');
    $('accountLoginForm').onsubmit = submitLogin;
    $('accountRegisterForm').onsubmit = submitRegistration;
    $('accountForgot').onclick = sendPasswordReset;
    $('accountSyncNow').onclick = async () => {
      setAccountStatus('Đang đồng bộ dữ liệu học tập…');
      const result = await syncNow();
      if (!result.ok) setAccountStatus(result.message || 'Đồng bộ chưa hoàn tất.', true);
      else setAccountStatus(`Đồng bộ thành công lúc ${new Date(result.syncedAt).toLocaleTimeString('vi-VN')}.`);
    };
    $('accountSignOut').onclick = () => {
      $('accountSignOutChoice').hidden = false;
      $('accountSignOutKeep').focus();
    };
    $('accountSignOutCancel').onclick = () => { $('accountSignOutChoice').hidden = true; };
    $('accountSignOutKeep').onclick = () => signOut(false);
    $('accountSignOutClear').onclick = () => signOut(true);
    $('accountDialog').addEventListener('close', () => {
      $('accountLoginPassword').value = '';
      $('accountRegisterPassword').value = '';
      $('accountRegisterConfirm').value = '';
      $('accountSignOutChoice').hidden = true;
    });

    if (!client) return;
    client.auth.onAuthStateChange((event, session) => {
      currentSession = session;
      updateHeader();
      updateAccountView();
      if (event === 'SIGNED_OUT'){
        clearTimeout(syncTimer);
        syncTimer = 0;
        setSyncState('idle', '');
        return;
      }
      if (event === 'SIGNED_IN' && !authRequestInProgress){
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
          syncTimer = 0;
          if (currentSession?.user.id === session?.user.id) syncNow();
        }, 0);
      }
    });
    client.auth.getSession().then(({data, error}) => {
      if (error) throw error;
      if (!currentSession) currentSession = data.session;
      updateHeader();
      updateAccountView();
      if (currentSession) syncNow();
    }).catch(error => {
      const message = syncErrorMessage(error);
      setSyncState(navigator.onLine ? 'error' : 'offline', message);
      console.warn('Không thể khôi phục phiên Supabase:', error);
    });
    addEventListener('online', syncNow);
  }

  return {initialize, syncNow, changed};
})();

async function syncNow(){ return accountSyncController.syncNow(); }
function changed(){ accountSyncController.changed(); }

accountSyncController.initialize();

if ('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.ready.then(() => new Set(words.flatMap(w => han(w.hz))).forEach(c =>
    fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${c}.json`).catch(() => {})));
}
