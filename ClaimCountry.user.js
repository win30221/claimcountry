// ==UserScript==
// @name         ClaimCountry 點數與戰況
// @version      1.10
// @description  點數與戰況監看，可手動啟用 WebSocket 防守
// @updateURL    https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js
// @downloadURL  https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js
// @match        https://claimcountry.world/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  const maps = new Map();
  const zh = new Intl.DisplayNames(['zh-TW'], {type:'region'});
  const special = {TW:'台灣', CN:'中國', HK:'香港', MO:'澳門', XK:'科索沃'};

  const official = new Map();
  const seen = new Set();
  async function checkFlags(entry) {
    const url = new URL(entry.name, location.href);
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
      batch.getEntries().forEach(checkFlags));
    observer.observe({type:'resource', buffered:true});
  }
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
  status.before(controls,speedBox);
  status.after(journal);
  const [speed,slider] = speedBox.querySelectorAll('input');
  const goal = controls.querySelector('input');
  const toggle = controls.querySelector('button');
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
  const effective = () => Math.max(interval,delay);
  function setSpeed(value) {
    if (value) interval = Math.max(100,Math.min(500,Math.round(Number(value)||100)));
    speed.value = slider.value = interval;
    save('interval',interval);
  }
  setSpeed(read('interval'));
  slider.oninput = () => { setSpeed(slider.value); schedule(); };
  speed.onchange = () => { setSpeed(speed.value); schedule(); };
  const counters = document.createElement('small');
  counters.className = 'counts';
  change.after(counters);
  let sentCount = 0, paidCount = 0;
  try {
    const pair = JSON.parse(sessionStorage.getItem('claimWatch.counts'));
    if (Array.isArray(pair) && pair.length === 2 && pair.every(Number.isSafeInteger)
        && pair[0] >= pair[1] && pair[1] >= 0) [sentCount,paidCount] = pair;
  } catch {}
  function updateCounts() {
    counters.textContent = '自動送出 '+sentCount+' 次 · 已確認扣點 '+paidCount+' 次';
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
    if (!confirm('清除各國統計？上方自動送出與扣點總數會保留。')) return;
    stats.clear();
    showStats();
  };
  showStats();

  // 回覆齊備後精確安排下一次檢查；不補送延遲期間的操作。
  function schedule() {
    clearTimeout(timer);
    if (!enabled || !Number.isFinite(delay) || pending) return;
    const due = Math.max(nextAction,lastSent+effective(),lastManual+1500);
    timer=setTimeout(render,Math.max(0,due-Date.now()));
  }
  function settle() {
    if (!pending?.paid || !pending.updated) return;
    notice = pending.name + ' · 扣點已確認';
    pending = null;
    schedule();
  }
  let enabled = false, allowed = false, activeId = null, pending = null;
  let lastMap = 0, nextAction = 0, notice = '僅監看', activeTeam, activeCode;
  const label = code => special[code] || zh.of(code);
  function stop(reason) {
    enabled = false;
    clearTimeout(timer);
    if (pending) {
      if (!pending.paid) uncertain = true;
    }
    activeId = pending = null;
    goal.disabled = false;
    toggle.textContent = '啟動防守';
    toggle.classList.remove('running');
    notice = reason;
    status.textContent = 'v1.10 · ' + reason;
  }
  goal.onchange = () => {
    if (!goal.value || !goal.validity.valid) goal.value = '99';
    try { localStorage.setItem('claimWatch.goal',goal.value); } catch {}
  };
  toggle.onclick = () => {
    if (enabled) return stop('已停止');
    if (uncertain) return stop('序號尚未確認，請重新整理');
    if (!ready) return stop('尚未就緒、遊戲暫停或待驗證');
    if (offline || ws?.readyState !== 1 || nation !== 'TW' || total === undefined)
      return stop('等待台灣勢力與點數資料');
    const codes = official.get(holds.length) ?? maps.get(holds.length);
    activeTeam = codes?.indexOf('TW') ?? -1;
    if (activeTeam < 0) return stop('等待國碼對照');
    goal.onchange();
    setSpeed(speed.value);
    if (!confirm('只防守台灣控制的領土，補到 ' + goal.value +
        '% 再換目標。最短間隔 '+effective()+' 毫秒（ms），切換分頁仍會持續扣點，重連後可能自動繼續。可能用完所有點數，回補後會繼續。遊戲可能限制自動點擊。確定啟動？')) return;
    enabled = true;
    notice = '等待戰況';
    goal.disabled = true;
    toggle.textContent = '停止 (Esc)';
    toggle.classList.add('running');
    nextAction = Date.now() + 500;
    schedule();
  };
  document.addEventListener('visibilitychange', () => {
    if (enabled && !document.hidden) schedule();
  });
  window.addEventListener('pagehide', () => stop('已停止'));
  for (const type of ['pointerdown','keydown']) {
    window.addEventListener(type, e => {
      if (!enabled) return;
      if (e.key === 'Escape') stop('已停止');
      else if (e.isTrusted && !e.composedPath().includes(box)) lastManual = Date.now();
    },true);
  }

  // 只在已收到 hello 的遊戲連線上操作，不建立新連線。
  let sequence = 0, ack = 0, lastSent = 0, lastManual = 0;
  let fronts, aliens, ready, resting, uncertain = false;
  const senders = new WeakMap();
  function observeManual(s, data) {
    if (s !== ws || typeof data !== 'string' || !data.startsWith('42["c",')) return;
    lastManual = Date.now();
    if (pending) uncertain = true;
    try {
      const seq = JSON.parse(data.slice(2))[2];
      if (!Number.isSafeInteger(seq) || seq <= sequence) uncertain = true;
      else sequence = seq;
    } catch { uncertain = true; }
  }
  function available(id, team) {
    if (aliens?.inv?.some(row => row[0] === id)) return false;
    if (id === team) return true;
    return fronts && (fronts.dm <= 0 || fronts.d.length < fronts.dm || fronts.d.includes(id));
  }

  function defend(codes,team,rows) {
    if (!enabled) return;
    const now = Date.now();
    if (offline || ws?.readyState !== 1 || !ready) { notice='等待遊戲重連'; return; }
    if (nation !== 'TW' || team !== activeTeam ||
        (activeId !== null && activeCode !== codes[activeId]))
      return stop('勢力或國碼變動，已停止');
    if (uncertain) return stop('序號不同步，請重新整理');
    if (pending) {
      notice = now-pending.at > 6000 ? '暫停 · 等待伺服器確認，不重送' : '等待確認 · '+pending.name;
      return;
    }
    if (activeId !== null && (owners[activeId] !== team || holds[activeId] >= 10*goal.valueAsNumber))
      activeId = null;
    if (resting || aliens?.on) { notice='等待遊戲限制解除'; return; }
    if (total === undefined || total <= 0) { notice='等待點數回補'; return; }
    if (goal.valueAsNumber < 1 || goal.valueAsNumber > 100 || !Number.isInteger(goal.valueAsNumber)) return stop('目標值無效');
    if (!allowed) { notice='等待遊戲允許操作'; return; }
    if (now-lastManual < 1500) { notice='手動操作中，暫候'; return; }
    if (now < nextAction || now-lastSent < effective()) return;
    if (now-lastMap > 6000) { notice='等待最新戰況'; return; }
    if (sequence !== ack) { notice='等待手動操作確認'; return; }
    if (activeId === null) {
      const target = rows.find(([code,h]) =>
        owners[codes.indexOf(code)] === team && h > 0 && h < 10*goal.valueAsNumber);
      if (!target) { notice = '待命 · 無需防守'; return; }
      activeCode = target[0];
      activeId = codes.indexOf(activeCode);
    }
    if (!available(activeId, team)) {
      notice = fronts ? '等待防守限制解除' : '等待戰線資料 myfr';
      if (!selected(team,activeId)) activeId = null;
      return;
    }
    if (ws.bufferedAmount > 0) { notice = '等待連線傳送完成'; return; }
    if (owners[activeId] !== team || !Number.isFinite(holds[activeId]) ||
        holds[activeId] <= 0 || holds[activeId] >= 10*goal.valueAsNumber)
      { activeId = null; notice = '等待新目標'; return; }

    // 每批一點，不模擬滑鼠或觸控，不填造人為輸入間隔。
    const seq = sequence + 1;
    const message = ['c', [[activeId,1]], seq, 1, 0, 0];
    pending = {before:total,at:now,paid:false,updated:false,seq,name:label(activeCode)};
    sequence = seq;
    lastSent = now;
    notice = '防守 ' + label(activeCode);
    try { senders.get(ws)('42'+JSON.stringify(message)); }
    catch { stop('傳送失敗，已停止'); return; }
    sentCount++;
    countClick(pending.name);
    showStats();
    updateCounts();
  }

  function snapshot(data, initial) {
    if (!Array.isArray(data?.o) || !Array.isArray(data.h) ||
        data.o.length !== data.h.length) return;
    lastMap = Date.now();
    owners = data.o.slice();
    holds = data.h.slice();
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
    if (typeof data !== 'string' || !/^42\["(hello|me|snap|t|myfr|aliens)",/.test(data)) return;
    let packet;
    try { packet = JSON.parse(data.slice(2)); } catch { return; }
    const [event,d] = packet;
    if (!d || (ws !== s && event !== 'hello' && ws?.readyState === 1)) return;
    if (ws !== s || event === 'hello') {
      if (pending || uncertain || sequence !== ack) stop('斷線前有未確認操作，已停止');
      activeId = null;
      if (!enabled && !uncertain && !offline && !ws) notice='僅監看';
      if (enabled) nextAction=Date.now()+500;
      ready = false;
      resting = false;
      fronts = aliens = null;
      sequence = ack = 0;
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
      nation = d.me?.nation;
      const rate = d.rules?.clicksPerSecond;
      ready = !d.paused && !d.turnstile && Number.isFinite(rate) && rate > 0;
      delay = ready ? Math.ceil(1000/rate) : Infinity;
      if (enabled && (!ready || nation !== 'TW')) stop('請檢查遊戲狀態');
      aliens = d.aliens;
      if (Number.isSafeInteger(d.me?.ack)) sequence = ack = d.me.ack;
      snapshot(d.s, true);
    }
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
      if (pending && !pending.paid && d.ack === pending.seq && Number.isSafeInteger(d.total) && d.total >= 0 && d.total < pending.before) {
        pending.paid = true;
        paidCount++;
        updateCounts();
      }
    }
    if (event === 't' && Array.isArray(d.d)) {
      for (const row of d.d) {
        if (!Array.isArray(row)) continue;
        const [id, owner, hold, people] = row;
        if (!Number.isInteger(id) || id < 0 || id >= holds.length ||
            !Number.isInteger(owner) || !Number.isFinite(hold)) continue;
        lastMap = Date.now();
        if (pending && activeId === id) {
          pending.updated = true;
        }
        owners[id] = owner;
        holds[id] = hold;
        clicks[id] = Number.isInteger(people) && people > 0 ? people : 0;
      }
    }
    const player = event === 'hello' ? d.me : event === 'me' ? d : null;
    if (player && Number.isFinite(player.rest)) resting = player.rest > 0;
    if (typeof player?.canClick === 'boolean') allowed = player.canClick;
    if (enabled && player?.why && ((!allowed && player.total !== 0) || /bot|ban|check/i.test(player.why))) stop('遊戲限制操作，已停止');
    const n = event === 'hello' ? d.me?.total : event === 'me' ? d.total : null;
    if (Number.isSafeInteger(n) && n >= 0 && n !== total) {
      if (total === undefined) start = n;
      else delta = signed(n - total);
      total = n;
    }
    settle();
  }

  function disconnected() {
    if (pending || uncertain || ack !== sequence) stop('斷線前有未確認操作，已停止');
    activeId = null;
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
      senders.set(s,send.bind(s));
      s.send = function(data) {
        const result = send.apply(this,arguments);
        observeManual(this,data);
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
    try { defend(codes,team,rows); } catch { stop('無法確認遊戲狀態，已停止'); }
    status.textContent = 'v1.10 · ' + notice;
    const key = JSON.stringify(rows);
    if (previous === key) return;
    previous = key;
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const [code,hold] of rows) {
      const line = document.createElement('div');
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
