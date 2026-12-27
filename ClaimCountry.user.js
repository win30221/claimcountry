// ==UserScript==
// @name         ClaimCountry 點數與戰況
// @version      1
// @description  點數與戰況監看，預設自動防守台灣勢力，會消耗點數
// @updateURL    https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js
// @downloadURL  https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js
// @match        https://claimcountry.world/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  const versionPrefix = 'v1 · ';
  const maps = new Map();
  const zh = new Intl.DisplayNames(['zh-TW'], {type:'region'});
  const special = {TW:'台灣', CN:'中國', HK:'香港', MO:'澳門', XK:'科索沃'};

  const official = new Map();
  const seen = new Set();
  // 核對已知函式的結構，忽略空白和壓縮器重新命名的變數。
  const enqueueHash = '3f2f3656b6933623d08cb14483bec8a55e8d7564a73b06c21166ce52df970a07';
  const countHash = 'e970dc6d5c4531c7361f931e38872abde7abff517d7f12aea4779e00d8751a62';
  async function fingerprint(source) {
    const names = new Map();
    const tokens = source.match(/[\w$]+|\S/g);
    const normal = tokens.map((word,i) => {
      if (!/^[a-zA-Z_$]/.test(word) || tokens[i-1] === '.' || tokens[i+1] === ':' ||
          /^(function|let|if|return|for|of|performance|Math|Number)$/.test(word)) return word;
      if (!names.has(word)) names.set(word,names.size);
      return '@'+names.get(word);
    });
    const bytes = new TextEncoder().encode(normal.join(' '));
    const digest = await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }

  function stateShape(m) {
    return m && typeof m === 'object' && typeof m.connected === 'boolean' &&
      Number.isInteger(m.myIdx) && m.owner instanceof Int16Array &&
      m.hold instanceof Int16Array && m.owner.length === m.hold.length && m.owner.length > 0;
  }
  async function identifyQueue(mod) {
    const exports = [...new Set(Object.values(mod))];
    const states = exports.filter(stateShape);
    if (states.length !== 1) throw Error('無法辨識遊戲狀態');
    const enqueue = [], count = [];
    for (const fn of exports) {
      if (typeof fn !== 'function' || fn.length !== 1) continue;
      const source = Function.prototype.toString.call(fn);
      if (!source.includes('.canClick') && !source.includes('.reduce')) continue;
      const hash = await fingerprint(source);
      if (hash === enqueueHash) enqueue.push(fn);
      if (hash === countHash) count.push(fn);
    }
    if (enqueue.length !== 1 || count.length !== 1) throw Error('佇列函式不相容');
    return {mt:states[0],V:enqueue[0],J:count[0]};
  }

  const apps = new Set();
  let game, loadingGame = false, gameError = '', receivedHello = false;
  function queueStatus(message,level='wait') {
    if (queueLine.textContent !== message) {
      queueLine.textContent = message;
      queueLine.style.color = level === 'ok' ? '#78edc2' : level === 'error' ? '#ff9393' : '#ffd277';
      queueLine.title = [...apps].map(href=>new URL(href).pathname).join(', ');
    }
    return level === 'ok';
  }
  function nativeReady() {
    if (offline || !receivedHello) return queueStatus('● 原生佇列 · 等待遊戲連線');
    if (!apps.size) return queueStatus('● 原生佇列 · 等待 app 模組');
    if (apps.size !== 1) return queueStatus('● 多個遊戲模組 · 僅監看','error');
    if (gameError) return queueStatus('● '+gameError+' · 僅監看','error');
    if (!game) {
      if (!loadingGame) {
        loadingGame = true;
        const [appURL] = apps;
        import(appURL).then(async mod=>{
          try { game = await identifyQueue(mod); }
          catch (err) {
            gameError = ['無法辨識遊戲狀態','佇列函式不相容'].includes(err.message)
              ? err.message : '無法檢查佇列';
          }
        },()=>{ gameError = '模組載入失敗'; });
      }
      return queueStatus('● 檢查原生佇列中');
    }
    const m = game.mt;
    if (!stateShape(m) || m.owner.length !== holds.length)
      return queueStatus('● 領土資料不相容 · 僅監看','error');
    if (!m.connected || !m.me || m.me.nation !== nation || typeof m.me.canClick !== 'boolean' ||
        !Number.isFinite(m.me.total ?? m.me.left))
      return queueStatus('● 原生佇列 · 等待玩家同步');
    return queueStatus('● 原生佇列已就緒','ok');
  }
  async function checkResource(entry) {
    const url = new URL(entry.name, location.href);
    if (url.origin === location.origin && /^\/assets\/app-[\w-]+\.js$/.test(url.pathname)) {
      if (!url.username && !url.password && !url.hash &&
          (!entry.initiatorType || ['script','link','other'].includes(entry.initiatorType)))
        apps.add(url.href);
      return;
    }
    if (url.origin !== location.origin ||
        !/^\/assets\/flags-[\w-]+\.js$/.test(url.pathname) ||
        seen.has(url.href)) return;
    seen.add(url.href);
    try {
      const r = await window.fetch(url.href, {
        mode:'same-origin', cache:'only-if-cached'
      });
      if (!r.ok) return;
      const text = await r.text();
      const codes = Array.from(
        text.matchAll(/(?:\{|,)\s*([A-Z]{2}):\s*\[\s*[`"']/g),
        m => m[1]
      );
      if (codes.length && codes.length === new Set(codes).size &&
          codes.includes('TW') && codes.includes('CA'))
        official.set(codes.length, codes);
    } catch {}
  }
  if (window.PerformanceObserver) {
    const observer = new PerformanceObserver(batch =>
      batch.getEntries().forEach(checkResource));
    observer.observe({type:'resource', buffered:true});
  }
  performance.getEntriesByType?.('resource').forEach(checkResource);
  function flag(code) {
    return String.fromCodePoint(...[...code].map(c => c.charCodeAt(0) + 127397));
  }

  function readMap(data) {
    const g = data?.objects?.c?.geometries;
    if (!Array.isArray(g) || !g.length) return;
    const codes = g.map(x => x.properties?.iso);
    if (!codes.every(c => /^[A-Z]{2}$/.test(c))) return;
    if (new Set(codes).size !== codes.length) return;
    maps.set(codes.length, codes.sort());
  }

  const fetch0 = window.fetch;
  window.fetch = function(...args) {
    const result = fetch0.apply(this,args);
    result.then(r => {
      const u = new URL(r.url);
      if (r.ok && u.origin === location.origin &&
          /\/world-[^/]+\.json$/i.test(u.pathname))
        return r.clone().json().then(readMap);
    }).catch(() => {});
    return result;
  };

  const box = document.createElement('div');
  box.style.cssText = `position:fixed;top:10px;left:50%;transform:translateX(-50%);
    z-index:2147483647;width:min(310px,92vw);pointer-events:none`;
  const root = box.attachShadow({mode:'closed'});
  root.innerHTML = `<style>
    section{background:#101a2ef5;color:#edf6ff;border:1px solid #405675;
      padding:10px 14px;border-radius:13px;font:14px/1.6 system-ui;
      font-variant-numeric:tabular-nums;text-align:center}
    small{color:#afc5df;display:block}
    main{max-height:32vh;overflow:auto;pointer-events:auto}
    div{display:grid;grid-template-columns:1fr 68px;text-align:right;align-items:center;border-top:1px solid #283952}
    span{text-align:left;overflow-wrap:anywhere} b{color:#ffb278} strong{color:#83e5bb}
    footer{display:flex;align-items:center;justify-content:space-between;pointer-events:auto;margin:8px 0;border-top:1px solid #35465e;padding-top:8px}
    input,button{border-radius:6px;font:inherit;color:white;padding:4px 7px;border:1px solid #405675;background:#192e46}
    input{width:52px} button{background:#166852;cursor:pointer} button.running{background:#a63245}
    header{display:flex;justify-content:space-between}
    section{max-height:89vh;overflow:auto;pointer-events:auto}
    aside,details{padding:6px 0;border-top:1px solid #304058}
    aside label{display:flex;justify-content:center;align-items:center;gap:6px}
    aside input[type=number]{width:66px}
    input[type=range]{width:94%;padding:0;accent-color:#83e5bb}
    .fold{float:right;padding:1px 6px;background:#233954;font-size:12px}
    summary{cursor:pointer;color:#9ddaff}
    ol{padding:0;margin:4px 0;max-height:22vh;overflow:auto;text-align:left;list-style:none}
    li{display:flex;justify-content:space-between;font-size:12px;padding:4px 0;border-top:1px solid #26364a}
    .compact :is(header,main,aside,details,footer label,small:first-of-type){display:none}
    .compact footer{display:inline-flex;margin:0 8px;padding:0;border:0}
    .compact footer button{padding:2px 6px;font-size:12px}
    .compact fieldset{display:none}
    fieldset{margin:6px 0;border:0;padding:0;display:grid;grid-template-columns:auto auto;gap:6px;align-items:center}
    fieldset label{display:flex;align-items:center;justify-content:center;gap:4px}
    fieldset input[type=checkbox]{width:auto;accent-color:#83e5bb}
    fieldset input:invalid{border-color:#ff806c}
    .target{background:#124839;box-shadow:inset 3px 0 #83e5bb;padding-left:6px}
    .target span:before{content:"防守中 ";color:#83e5bb;font-weight:bold}
    .compact strong{font-size:14px}
  </style><section><strong></strong><small></small><header></header><main></main><small></small></section>`;
  const [points,change,title,list,status] = root.querySelector('section').children;
  const mount = () => document.body.append(box);
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded',mount,{once:true});

  let ws, start, total, nation, delta, offline = false;
  let owners = [], holds = [], clicks = [];
  const signed = n => n > 0 ? '+' + n : String(n);

  const controls = document.createElement('footer');
  controls.innerHTML = `<label>補到 <input type="number" min="1" max="100" step="1" value="99"> %</label>
    <button type="button">啟動防守</button>`;
  const speedBox = document.createElement('aside');
  speedBox.innerHTML = `<label>防守間隔 <input type="number" min="100" max="500" step="1" value="100"> 毫秒（ms）</label>
    <input aria-label="防守間隔" type="range" min="100" max="500" step="1" value="100">`;
  const journal = document.createElement('details');
  journal.innerHTML = '<summary>各國防守統計</summary><ol></ol><button type="button">清除各國統計</button>';
  const fold = document.createElement('button');
  fold.className = 'fold';
  fold.type = 'button';
  points.after(fold);
  const strategy = document.createElement('fieldset');
  strategy.innerHTML = `<label><input type="checkbox" checked>台灣優先</label>
    <label>保留 <input type="number" min="0" step="1" value="0"> 點</label>
    <label>低於 <input type="number" min="1" max="100" step="1" value="99"> %</label>`;
  const [priority,reserve,trigger] = strategy.querySelectorAll('input');
  const usage = document.createElement('small');
  usage.className = 'usage';
  const queueLine = document.createElement('small');
  queueLine.className = 'queue';
  queueLine.setAttribute('role','status');
  status.before(strategy,controls,speedBox,queueLine);
  title.before(usage);
  status.after(journal);
  const [speed,slider] = speedBox.querySelectorAll('input');
  const goal = controls.querySelector('input');
  const toggle = controls.querySelector('button');
  strategy.append(controls.querySelector('label'));
  controls.style.justifyContent = "center";
  const panel = root.querySelector('section');
  let interval = 100, delay = Infinity, timer;
  function save(key,value) {
    try { localStorage.setItem('claimWatch.'+key,String(value)); } catch {}
  }
  function read(key) {
    try { return localStorage.getItem('claimWatch.'+key); } catch { return null; }
  }
  function collapse(on) {
    panel.classList.toggle('compact',on);
    fold.textContent = on ? '展開' : '收合';
    fold.setAttribute('aria-expanded',String(!on));
    save('fold',on);
  }
  collapse(read('fold')==='true');
  fold.onclick = () => collapse(!panel.classList.contains('compact'));
  const saved = Number(read('goal'));
  if (Number.isInteger(saved) && saved>=1 && saved<=100) goal.value=saved;
  priority.checked = read('priority') !== 'false';
  priority.onchange = () => save('priority',priority.checked);
  reserve.value = read('reserve') || '0';
  trigger.value = read('trigger') || String(Math.min(99,goal.valueAsNumber));
  function validSettings() {
    return [reserve,trigger,goal].every(el=>el.validity.valid && Number.isSafeInteger(el.valueAsNumber))
      && trigger.valueAsNumber <= goal.valueAsNumber;
  }
  for (const el of [reserve,trigger,goal]) {
    el.onchange = () => {
      if (validSettings()) for (const [k,input] of Object.entries({reserve,trigger,goal})) save(k,input.value);
    };
  }
  const effective = () => Math.max(125,interval,delay);
  function setSpeed(value) {
    if (value) interval = Math.max(100,Math.min(500,Math.round(Number(value)||100)));
    speed.value = slider.value = interval;
    save('interval',interval);
  }
  setSpeed(read('interval'));
  slider.oninput = () => { setSpeed(slider.value); schedule(); };
  speed.onchange = () => { setSpeed(speed.value); schedule(); };
  let sentCount = 0, paidCount = 0;
  try {
    const pair = JSON.parse(sessionStorage.getItem('claimWatch.counts'));
    if (Array.isArray(pair) && pair.length === 2 && pair.every(Number.isSafeInteger)
        && pair[0] >= pair[1] && pair[1] >= 0) [sentCount,paidCount] = pair;
  } catch {}
  function updateCounts() {
    try { sessionStorage.setItem('claimWatch.counts',JSON.stringify([sentCount,paidCount])); } catch {}
  }
  updateCounts();
  const records = journal.querySelector('ol');
  const stats = new Map();
  const statsKey = 'claimWatch.countryClicks';
  function countClick(name) {
    stats.set(name,(stats.get(name) || 0)+1);
  }
  try {
    const savedStats = JSON.parse(sessionStorage.getItem(statsKey));
    if (Array.isArray(savedStats)) {
      for (const row of savedStats) {
        if (Array.isArray(row) && typeof row[0] === 'string' && Number.isSafeInteger(row[1]) && row[1]>0)
          stats.set(row[0],row[1]);
      }
    } else {
      // 舊版的未確認紀錄可能包含傳送失敗，只匯入已確認扣點的項目。
      const old = JSON.parse(sessionStorage.getItem('claimWatch.log'));
      if (Array.isArray(old)) for (const line of old) {
        const match = typeof line === 'string' && line.match(/^\S+ (.+?) (?:已確認|扣點已確認，戰況未確認) · /);
        if (match) countClick(match[1]);
      }
    }
  } catch {}
  function showStats() {
    const rows = [...stats].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'zh-TW'));
    journal.querySelector('summary').textContent = '各國防守統計 · '+rows.length+' 國';
    records.replaceChildren(...rows.map(([name,count])=>{
      const li = document.createElement('li');
      const value = document.createElement('b');
      value.textContent = count+' 次';
      li.append(name,value);
      return li;
    }));
    try { sessionStorage.setItem(statsKey,JSON.stringify(rows)); } catch {}
  }
  journal.querySelector('button').onclick = () => {
    if (!confirm('清除各國統計？本次運行時間與已消耗點數會保留。')) return;
    stats.clear();
    showStats();
  };
  showStats();

  // 依入列時間安排下一次檢查；不補送延遲期間的操作。
  function schedule() {
    clearTimeout(timer);
    if (!enabled || !Number.isFinite(delay)) return;
    const due = Math.max(nextAction,lastSent+effective(),lastManual+1500);
    timer=setTimeout(render,Math.max(0,due-Date.now()));
  }
  const limit = 8;
  const sinceUpdate = new Map();
  let pending = [], manualSeq = 0;
  function settle(batchAck,balance) {
    const confirmed = p => p.seq !== null && p.seq <= batchAck;
    const done = pending.filter(confirmed);
    if (!done.length) return;
    pending = pending.filter(p=>!confirmed(p));
    // 累計確認可涵蓋多批。只計算本次餘額下降且能歸屬於自動操作的部分。
    if (!done.some(p=>p.mixed) && Number.isSafeInteger(balance) && balance >= 0 &&
        Number.isSafeInteger(total) && balance < total) {
      paidCount += Math.min(done.length,total-balance);
      updateCounts();
    }
    if (!enabled) updateUsage();
    schedule();
  }
  let enabled = false, allowed = false;
  const startedTargets = new Map();
  let shares = new Map(), defending = [];
  let lastMap = 0, nextAction = 0, notice = '僅監看', activeTeam;
  const label = code => special[code] || zh.of(code);
  let wanted = read('auto') !== 'false', started, baseline;
  let acquiring = false, release;
  function updateUsage() {
    if (started === undefined) return;
    const seconds = Math.max(0,Math.floor((Date.now()-started)/1000));
    const clock = [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
      .map(n=>String(n).padStart(2,'0')).join(':');
    const spent = paidCount-baseline;
    usage.textContent = '運行 '+clock+' · 已消耗 '+spent+' 點';
  }
  function stop(reason) {
    if (enabled) updateUsage();
    wanted = false;
    release?.();
    release = null;
    enabled = false;
    clearTimeout(timer);
    // 手動暫停時保留在途點擊，讓同一連線的後續回覆完成結算。
    resetDefense();

    toggle.textContent = '啟動防守';
    toggle.classList.remove('running');
    notice = reason;
    status.textContent = versionPrefix + reason;
  }
  function arm() {
    wanted = true;
    toggle.textContent = '停止 (Esc)';
    toggle.classList.add('running');
    notice = '等待台灣勢力及戰況';
  }
  function disable() {
    save('auto',false);
    stop('已關閉自動防守');
  }
  if (wanted) arm();
  toggle.onclick = () => {
    if (wanted) return disable();
    if (uncertain) return stop('序號尚未確認，請重新整理');
    if (pending.length) return stop('請等待佇列確認後再啟動');
    save('auto',true);
    arm();
    render();
  };
  function begin(team) {
    if (!wanted || enabled || acquiring || !ready || offline || uncertain ||
        team < 0 || nation !== 'TW' || total === undefined) return;
    function activate() {
      activeTeam = team;
      enabled = true;
      started = Date.now();
      baseline = paidCount;
      notice = '等待戰況';
      nextAction = started + 500;
      schedule();
    }
    if (!navigator.locks) return activate();
    acquiring = true;
    navigator.locks.request('claimWatch.defend',{ifAvailable:true},lock=>{
      acquiring = false;
      if (!wanted || !ready || offline) return;
      if (!lock) return stop('其他分頁已啟動防守');
      activate();
      return new Promise(resolve=>{release=resolve;});
    }).catch(()=>{ acquiring=false; stop('無法確認分頁狀態'); });
  }
  window.addEventListener('storage',e=>{
    if (e.key==='claimWatch.auto' && e.newValue==='false') stop('已關閉自動防守');
  });
  document.addEventListener('visibilitychange', () => {
    if (enabled && !document.hidden) schedule();
  });
  window.addEventListener('pagehide', () => stop('已停止'));
  for (const type of ['pointerdown','keydown']) {
    window.addEventListener(type, e => {
      if (!wanted) return;
      if (e.key === 'Escape') disable();
      else if (e.isTrusted && !e.composedPath().includes(box)) lastManual = Date.now();
    },true);
  }

  // 只在已收到 hello 的遊戲連線上操作，不建立新連線。
  let sequence = 0, ack = 0, lastSent = 0, lastManual = 0;
  let fronts, aliens, ready, uncertain = false;
  let scale = 1, serverStart, localStart, restUntil = 0, rests = new Map();
  let locks = [], lockMinutes, defendMinutes;
  const serverTime = now => serverStart + (now-localStart)*scale;
  function readRests(rows) {
    if (Array.isArray(rows) && rows.every(r=>Array.isArray(r) &&
        Number.isInteger(r[0]) && Number.isFinite(r[1]))) rests = new Map(rows);
  }
  function remainingRest(team,now) {
    const end = rests.get(team);
    const group = end > 0 ? (Number.isFinite(serverStart) ?
      (end-serverTime(now))/scale : Infinity) : 0;
    return Math.max(0,restUntil-now,group);
  }
  function restLabel(ms) {
    if (!Number.isFinite(ms)) return '休整中 · 等待時間同步';
    const seconds = Math.ceil(ms/1000);
    return '休整中 '+[Math.floor(seconds/60),seconds%60]
      .map(n=>String(n).padStart(2,'0')).join(':');
  }
  function canDefendNow(id,team,now) {
    if (owners[id] !== team || aliens?.on) return false;
    if (id === team || !remainingRest(team,now)) return true;
    // 依遊戲鎖定截止時間回推取得領土的時間。
    const end = locks[id];
    if (!Number.isFinite(end) || end<=0 || !(lockMinutes>0 && defendMinutes>0)) return false;
    return end-lockMinutes*60000 > serverTime(now)-defendMinutes*60000;
  }
  // 只讀取遊戲已送出的批次，序號由遊戲管理。
  function observeBatch(s, data) {
    if (s !== ws || typeof data !== 'string' || !data.startsWith('42["c",')) return;
    try {
      const [,rows,seq] = JSON.parse(data.slice(2));
      if (!Number.isSafeInteger(seq) || seq <= sequence || !Array.isArray(rows)) {
        uncertain = true;
        return;
      }
      sequence = seq;
      // 原生批次可合併多次點擊，也可能只送出佇列的前幾筆。
      let manual = false;
      for (const row of rows) {
        if (!Array.isArray(row) || !Number.isInteger(row[0]) ||
            !Number.isSafeInteger(row[1]) || row[1] <= 0) {
          uncertain = true;
          return;
        }
        const matching = pending.filter(p=>p.seq === null && p.id === row[0]);
        if (matching.length < row[1]) manual = true;
        for (const p of matching.slice(0,row[1])) p.seq = seq;
      }
      if (manual) {
        manualSeq = seq;
        lastManual = Date.now();
        for (const p of pending) p.mixed = true;
      }
    } catch { uncertain = true; }
  }
  function resetDefense() {
    startedTargets.clear();
    shares.clear();
    defending = [];
  }

  // 已送出但戰線清單尚未反映的領土，也先保留一個位置。
  function candidates(codes,team,rows,now) {
    const m = game.mt;
    const used = new Set(fronts?.d || []);
    for (const {id} of pending) if (id !== team) used.add(id);
    const ids = new Set([...rows.map(([code])=>codes.indexOf(code)),...startedTargets.keys()]);
    const pool = [];
    let blocked = '';
    for (const id of ids) {
      if (!canDefendNow(id,team,now) || aliens?.inv?.some(row=>row[0]===id)) continue;
      const gap = 10*goal.valueAsNumber - holds[id];
      if (!(gap>0 && holds[id]>0) ||
          (!startedTargets.has(id) && holds[id]>=10*trigger.valueAsNumber)) continue;
      if (id !== team && (!fronts || (fronts.dm>0 && used.size>=fronts.dm && !used.has(id)))) {
        blocked = fronts ? '等待防守限制解除' : '等待戰線資料 myfr';
        continue;
      }
      if (m.owner?.[id] !== team || m.hold?.[id] !== holds[id] || sinceUpdate.get(id)>=limit) {
        blocked = '等待目標戰況更新';
        continue;
      }
      const queued = game.J(id);
      if (!Number.isSafeInteger(queued) || queued<0 || queued>pending.filter(p=>p.id===id).length) {
        blocked = '等待遊戲佇列同步';
        continue;
      }
      pool.push({id,gap});
    }
    const home = priority.checked && pool.find(p=>p.id===team);
    if (!pool.length) notice = blocked || (remainingRest(team,now) ? '暫無可防守目標' : '待命 · 無需防守');
    return home ? [home] : pool;
  }

  // 每輪累加各國應得份額，實際排入一次才扣一份。
  function allocate(pool) {
    const sum = pool.reduce((n,p)=>n+p.gap,0);
    const next = new Map();
    let best, highest = -Infinity;
    for (const {id,gap} of pool) {
      const score = (shares.get(id) || 0) + gap/sum;
      next.set(id,score);
      if (score>highest) { best=id; highest=score; }
    }
    next.set(best,highest-1);
    return {id:best,next};
  }

  function defend(codes,team,rows) {
    if (!enabled) return;
    const now = Date.now();
    if (offline || ws?.readyState !== 1 || !ready) { notice='等待遊戲重連'; return; }
    if (nation !== 'TW' || team !== activeTeam ||
        [...startedTargets].some(([id,code])=>codes[id]!==code))
      return stop('勢力或國碼變動，已停止');
    if (uncertain) return stop('序號不同步，請重新整理');
    for (const id of startedTargets.keys()) {
      if (owners[id] !== team || holds[id]<=0 || holds[id]>=10*goal.valueAsNumber) {
        startedTargets.delete(id);
        shares.delete(id);
      }
    }
    defending = defending.filter(id=>canDefendNow(id,team,now) && holds[id]>0 && holds[id]<10*goal.valueAsNumber);
    if (pending.length >= limit || (pending.length && now-pending[0].at > 6000)) {
      notice = '等待佇列確認 · 不重送';
      return;
    }
    if (aliens?.on) { notice='外星人入侵中 · 暫停防守'; return; }
    if (!validSettings()) { notice='設定無效 · 請填整數，觸發值不可高於目標'; return; }
    if (total === undefined || total-pending.length <= reserve.valueAsNumber) { notice='等待回補 · 保留 '+reserve.value+' 點'; return; }

    if (!allowed) { notice='等待遊戲允許操作'; return; }
    if (now-lastManual < 1500) { notice='手動操作中，暫候'; return; }
    if (now < nextAction || now-lastSent < effective()) {
      schedule();
      return;
    }
    if (now-lastMap > 6000) { notice='等待最新戰況'; return; }
    if (manualSeq > ack) { notice='等待手動操作確認'; return; }
    if (ws.bufferedAmount > 0) { notice = '等待連線傳送完成'; return; }
    const m = game.mt;
    if (!m.connected || m.myIdx !== team || m.me?.nation !== nation) {
      notice = '等待遊戲同步勢力與戰況';
      return;
    }
    const balance = m.me.total ?? m.me.left;
    if (!m.me.canClick || m.aliens?.on || !Number.isFinite(balance) ||
        balance <= reserve.valueAsNumber) {
      notice = '等待遊戲可點擊或點數回補';
      return;
    }
    const pool = candidates(codes,team,rows,now);
    defending = pool.map(p=>p.id);
    if (!pool.length) { shares.clear(); return; }
    const {id:activeId,next} = allocate(pool);
    const activeCode = codes[activeId];
    if (game.V(activeId) !== true) return stop('遊戲佇列拒絕操作，已停止');
    shares = next;
    startedTargets.set(activeId,activeCode);
    lastSent = Date.now();
    pending.push({id:activeId,at:lastSent,seq:null,mixed:false});
    sinceUpdate.set(activeId,(sinceUpdate.get(activeId)||0)+1);
    schedule();
    notice = '智慧防守';
    sentCount++;
    countClick(label(activeCode));
    showStats();
    updateCounts();
  }

  function snapshot(data, initial) {
    if (!Array.isArray(data?.o) || !Array.isArray(data.h) ||
        data.o.length !== data.h.length) return;
    lastMap = Date.now();
    if (Array.isArray(data.k) && data.k.length === data.o.length) locks = data.k.slice();
    else if (initial || locks.length !== data.o.length) locks = Array(data.o.length).fill(0);
    else data.o.forEach((owner,id)=>{ if (owners[id] !== owner) locks[id] = 0; });
    owners = data.o.slice();
    holds = data.h.slice();
    sinceUpdate.clear();
    // s.f 是易主次數。snap 更新歸屬、控制度，保留最近的點擊人數。
    if (initial || clicks.length !== holds.length) clicks = Array(holds.length).fill(0);
  }

  function receive(s, data) {
    if (s === ws && (data === '41' || data === '1')) {
      disconnected();
      return;
    }
    if (s === ws && (typeof data === 'string' &&
        /^42\["(check|fatal|natSet|season)"/.test(data))) {
      ready = false;
      stop('連線、驗證或遊戲狀態變動，請重新整理');
      return;
    }
    if (typeof data !== 'string' || !/^42\["(hello|me|snap|t|myfr|rests|aliens)",/.test(data)) return;
    let packet;
    try { packet = JSON.parse(data.slice(2)); } catch { return; }
    const [event,d] = packet;
    if (!d || (ws !== s && event !== 'hello' && ws?.readyState === 1)) return;
    if (ws !== s || event === 'hello') {
      if (pending.length || uncertain || sequence !== ack) {
        stop('斷線前有未確認操作，已停止');
        pending = [];
      }
      receivedHello = false;
      resetDefense();
      if (!wanted && !uncertain && !offline && !ws) notice='僅監看';
      if (enabled) nextAction=Date.now()+500;
      ready = false;
      restUntil = 0;
      rests.clear();
      locks = [];
      serverStart = undefined;
      scale = 1;
      fronts = aliens = null;
      sequence = ack = manualSeq = 0;
      uncertain = false;
      allowed = false;
      lastMap = 0;
      ws = s;
      offline = false;
      start = total = nation = undefined;
      delta = '—';
      owners = []; holds = []; clicks = [];
    }
    if (event === 'hello') {
      receivedHello = true;
      nation = d.me?.nation;
      localStart = Date.now();
      serverStart = Number.isFinite(d.now) ? d.now : undefined;
      const speedFactor = d.settings?.timeScale;
      scale = Number.isFinite(speedFactor) && speedFactor > 0 ? speedFactor : 1;
      lockMinutes = Number.isFinite(d.rules?.lockMin) ? d.rules.lockMin : 0;
      defendMinutes = Number.isFinite(d.rules?.restDefendMin) ? d.rules.restDefendMin : 0;
      readRests(d.rests);
      const rate = d.rules?.clicksPerSecond;
      ready = !d.paused && !d.turnstile && Number.isFinite(rate) && rate > 0;
      delay = ready ? Math.ceil(1000/rate) : Infinity;
      if (enabled && (!ready || nation !== 'TW')) stop('請檢查遊戲狀態');
      aliens = d.aliens;
      if (Number.isSafeInteger(d.me?.ack)) sequence = ack = d.me.ack;
      snapshot(d.s, true);
    }
    if (event === 'rests') readRests(d);
    if (event === 'snap') snapshot(d, false);
    if (event === 'aliens') aliens = d;
    if (event === 'myfr') {
      fronts = Array.isArray(d.d) && Number.isInteger(d.dm) ? d : null;
    }
    if (event === 'me' && Number.isSafeInteger(d.ack)) {
      ack = Math.max(ack,d.ack);
      if (ack > sequence) {
        if (enabled) stop('其他操作變更序號，已停止');
        sequence = ack;
      }
      settle(d.ack,d.total);
    }
    if (event === 't' && Array.isArray(d.d)) {
      for (const row of d.d) {
        if (!Array.isArray(row)) continue;
        const [id, owner, hold, people] = row;
        if (!Number.isInteger(id) || id < 0 || id >= holds.length ||
            !Number.isInteger(owner) || !Number.isFinite(hold)) continue;
        lastMap = Date.now();
        sinceUpdate.delete(id);
        if (owners[id] !== owner) locks[id] = 0;
        owners[id] = owner;
        holds[id] = hold;
        clicks[id] = Number.isInteger(people) && people > 0 ? people : 0;
      }
    }
    if (event === 't' && Array.isArray(d.f)) {
      for (const flip of d.f) {
        const id = flip?.i;
        if (Number.isInteger(id) && id>=0 && id<holds.length)
          locks[id] = Number.isFinite(flip.lk) ? flip.lk : 0;
      }
    }
    const player = event === 'hello' ? d.me : event === 'me' ? d : null;
    if (player && Number.isFinite(player.rest)) restUntil = player.rest > 0 ? Date.now()+player.rest/scale : 0;
    if (typeof player?.canClick === 'boolean') allowed = player.canClick;
    if (wanted && player?.why && ((!allowed && player.total !== 0) || /bot|ban|check/i.test(player.why))) stop('遊戲限制操作，已停止');
    const n = event === 'hello' ? d.me?.total : event === 'me' ? d.total : null;
    if (Number.isSafeInteger(n) && n >= 0 && n !== total) {
      if (total === undefined) start = n;
      else delta = signed(n - total);
      total = n;
    }
  }

  function disconnected() {
    if (pending.length || uncertain || ack !== sequence) {
      stop('斷線前有未確認操作，已停止');
      pending = [];
      uncertain = true;
    }
    resetDefense();
    ready = false;
    offline = true;
    clearTimeout(timer);
  }

  window.WebSocket = new Proxy(window.WebSocket,{
    construct(target,args,ctor) {
      const s = Reflect.construct(target,args,ctor);
      const url = new URL(s.url);
      if (url.host !== 'claimcountry.world' || url.pathname !== '/socket.io/') return s;
      const send = s.send;
      s.send = function(data) {
        const result = send.apply(this,arguments);
        observeBatch(this,data);
        return result;
      };
      s.addEventListener('message',e => receive(s,e.data));
      s.addEventListener('close',() => {
        if (ws !== s) return;
        ws = null;
        disconnected();
      });
      return s;
    }
  });

  function selected(team, id) {
    if (team < 0) return false;
    if (owners[id] !== team) return id === team;
    return clicks[id] > 0 || holds[id] < 300;
  }

  let previous;
  function render() {
    points.textContent = total === undefined ? '等待點數…' : '⚡ 目前點數 ' + total;
    change.textContent = total === undefined ? '' :
      '最近變化 ' + delta + '　連線淨變化 ' + signed(total - start);
    const codes = official.get(holds.length) ?? maps.get(holds.length);
    const team = codes?.indexOf(nation) ?? -1;
    const rows = [];
    if (!offline && team >= 0) {
      for (let i=0; i<holds.length; i++) {
        if (selected(team,i)) rows.push([codes[i],holds[i]]);
      }
      rows.sort((a,b) => a[1]-b[1] || Number(b[0]===nation)-Number(a[0]===nation));
    }
    title.textContent = offline ? '已斷線，等待重連' :
      !holds.length ? '等待初始化資料' : !codes ? '等待國碼對照表' :
      team < 0 ? '等待選擇勢力' : '被攻擊中 · ' + rows.length + '　控制度 ↑';
    const compatible = nativeReady();
    begin(team);
    if (enabled) updateUsage();
    try {
      if (compatible) defend(codes,team,rows);
      else if (enabled) { resetDefense(); notice = '暫停防守 · 等待原生佇列'; }
    } catch { stop('無法確認遊戲狀態，已停止'); }
    if (notice === '智慧防守' && !defending.length) notice = '等待新目標';
    const remaining = enabled && !offline && team>=0 && !aliens?.on ? remainingRest(team,Date.now()) : 0;
    status.textContent = versionPrefix + (remaining ? restLabel(remaining)+' · ' : '') + notice +
      (notice === '智慧防守' ? ' · '+defending.length+' 國' : '') +
      (pending.length ? ' · 待確認 '+pending.length+' 下' : '');
    const current = enabled && compatible ? defending.map(id=>codes[id]) : [];
    for (const id of defending) {
      if (enabled && compatible && !rows.some(([code])=>code===codes[id]))
        rows.push([codes[id],holds[id]]);
    }
    rows.sort((a,b)=>a[1]-b[1] || Number(b[0]===nation)-Number(a[0]===nation));
    const key = JSON.stringify([rows,current]);
    if (previous === key) return;
    previous = key;
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const [code,hold] of rows) {
      const line = document.createElement('div');
      if (current.includes(code)) line.className='target';
      const name = document.createElement('span');
      name.textContent = flag(code)+' '+(special[code] || zh.of(code));
      const num = document.createElement('b');
      num.textContent = hold/10 + '%';
      num.style.color = hold < 500 ? '#ff5555' : hold < 800 ? '#fb923c' :
        hold < 990 ? '#facc15' : '#4ade80';
      line.append(name,num);
      list.append(line);
    }
    list.scrollTop = scroll;
  }
  setInterval(render,300);
})();
