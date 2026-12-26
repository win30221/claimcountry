// ==UserScript==
// @name         ClaimCountry 點數與戰況
// @version      1.6
// @description  點數與戰況監看，可手動啟用台灣自動防守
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
      padding:10px 14px;border-radius:13px;font:14px/1.7 system-ui;
      font-variant-numeric:tabular-nums;text-align:center}
    small{color:#afc5df;display:block}
    main{max-height:32vh;overflow:auto;pointer-events:auto}
    div{display:grid;grid-template-columns:1fr 68px;text-align:right;align-items:center;border-top:1px solid #283952}
    span{text-align:left;overflow-wrap:anywhere} b{color:#ffb278} strong{color:#83e5bb}
    footer{display:flex;align-items:center;justify-content:space-between;pointer-events:auto;margin:8px 0;border-top:1px solid #35465e;padding-top:8px}
    input,button{border-radius:6px;font:inherit;color:white;padding:4px 7px;border:1px solid #405675;background:#192e46}
    input{width:52px} button{background:#166852;cursor:pointer} button.running{background:#a63245}
    header{display:flex;justify-content:space-between}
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
  status.before(controls);
  const goal = controls.querySelector('input');
  const toggle = controls.querySelector('button');
  try {
    const saved = Number(localStorage.getItem('claimWatch.goal'));
    if (Number.isInteger(saved) && saved >= 1 && saved <= 100) goal.value = saved;
  } catch {}

  let enabled = false, allowed = false, activeId = null, pending = null;
  let lastMap = 0, nextAction = 0, notice = '僅監看', activeTeam, activeCode;
  const label = code => special[code] || zh.of(code);
  function stop(reason) {
    enabled = false;
    activeId = pending = null;
    goal.disabled = false;
    toggle.textContent = '啟動防守';
    toggle.classList.remove('running');
    notice = reason;
    status.textContent = 'v1.6 · ' + reason;
  }
  goal.onchange = () => {
    if (!goal.value || !goal.validity.valid) goal.value = '99';
    try { localStorage.setItem('claimWatch.goal',goal.value); } catch {}
  };
  toggle.onclick = () => {
    if (enabled) return stop('已停止');
    if (offline || ws?.readyState !== 1 || nation !== 'TW' || total === undefined)
      return stop('等待台灣勢力與點數資料');
    const codes = official.get(holds.length) ?? maps.get(holds.length);
    activeTeam = codes?.indexOf('TW') ?? -1;
    if (activeTeam < 0) return stop('等待國碼對照');
    goal.onchange();
    if (!confirm('只防守台灣控制的領土，補到 ' + goal.value +
        '% 再換目標。可能用完所有點數，回補後會繼續。遊戲可能限制自動點擊。確定啟動？')) return;
    enabled = true;
    notice = '等待戰況';
    goal.disabled = true;
    toggle.textContent = '停止 (Esc)';
    toggle.classList.add('running');
    nextAction = Date.now() + 500;
  };
  document.addEventListener('visibilitychange', () => {
    if (enabled && document.hidden) stop('分頁切換，已停止');
  });
  window.addEventListener('pagehide', () => stop('已停止'));
  for (const type of ['pointerdown','keydown']) {
    window.addEventListener(type, e => {
      if (!enabled) return;
      if (e.key === 'Escape' || (e.isTrusted && !e.composedPath().includes(box)))
        stop('手動操作，已停止');
    },true);
  }

  // 遊戲使用國旗圖集。由每面旗的顯示尺寸與背景偏移核對領土。
  function matchesFlag(el,id) {
    if (!el) return false;
    const s = el.style;
    const size = parseFloat(s.width);
    const [w,h] = s.backgroundSize.split(/\s+/).map(parseFloat);
    const [x,y] = s.backgroundPosition.split(/\s+/).map(parseFloat);
    const cols = Math.round(w / size);
    return size > 0 && cols > 0 && id < cols*Math.round(h/size) &&
      Math.abs(x + id%cols*size) < 0.1 &&
      Math.abs(y + Math.floor(id/cols)*size) < 0.1;
  }

  function selectFromList(id) {
    const menu = [...document.querySelectorAll('nav.quick button.qbtn')].find(b =>
      /^(被攻擊中|under attack)$/i.test(b.getAttribute('aria-label')?.trim()));
    if (!menu || menu.disabled) return stop('找不到「被攻擊中」選單，已停止');
    const before = new Set(document.querySelectorAll('#ui .panel'));
    menu.click();
    const panel = [...document.querySelectorAll('#ui .panel[role="dialog"]')]
      .find(p => !before.has(p));
    const matches = [...(panel?.querySelectorAll('.panel-body .list .lrow') || [])]
      .filter(row => matchesFlag(row.querySelector(':scope > .flag'),id));
    if (matches.length !== 1) return stop('無法確認領土，已停止');
    matches[0].click();
    nextAction = Date.now() + 800;
  }

  function defend(codes,team,rows) {
    if (!enabled) return;
    const now = Date.now();
    if (offline || ws?.readyState !== 1 || document.hidden || team !== activeTeam ||
        nation !== 'TW' || (activeId !== null && activeCode !== codes[activeId]))
      return stop('連線或勢力變動，已停止');
    if (activeId !== null && owners[activeId] !== team)
      return stop('領土易主，已停止');
    if (pending) {
      if (pending.paid && pending.updated) pending = null;
      else if (now - pending.at > 6000) return stop('未確認扣點與戰況，已停止');
      else { notice = '等待確認 · ' + label(activeCode); return; }
    }
    if (activeId !== null && holds[activeId] >= 10*goal.valueAsNumber) activeId = null;
    if (total <= 0) { notice = '點數用完，等待回補'; return; }
    if (!allowed) return stop('遊戲未允許操作，已停止');
    if (now < nextAction) return;
    if (now-lastMap > 6000) return stop('戰況逾時，已停止');
    if (document.querySelector('.panel.open,dialog[open],[role="dialog"][aria-modal="true"]'))
      return stop('其他視窗開啟，已停止');
    if (activeId === null) {
      const target = rows.find(([code,h]) =>
        owners[codes.indexOf(code)] === team && h < 10*goal.valueAsNumber);
      if (!target) { notice = '待命 · 無需防守'; return; }
      activeCode = target[0];
      activeId = codes.indexOf(activeCode);
      notice = '選擇 ' + label(activeCode);
      selectFromList(activeId);
      return;
    }
    const sheet = document.querySelector('section.sheet.open');
    if (!matchesFlag(sheet?.querySelector('.head .flag'),activeId))
      return stop('選取國家不符，已停止');
    const button = sheet.querySelector('button.claim.defend:not(:disabled):not(.locked)');
    if (!button || !button.getClientRects().length || button.getAttribute('aria-disabled') === 'true')
      return stop('防守鍵不可用，已停止');
    pending = {before:total,at:now,paid:false,updated:false};
    nextAction = now + 1000;
    notice = '防守 ' + label(activeCode);
    // 透過遊戲既有的 Enter 處理器送出一次操作。
    button.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true}));
    if (button.classList.contains('nope')) stop('遊戲拒絕操作，已停止');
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
    if (typeof data !== 'string' || !/^42\["(hello|me|snap|t)",/.test(data)) return;
    let packet;
    try { packet = JSON.parse(data.slice(2)); } catch { return; }
    const [event,d] = packet;
    if (!d || (ws !== s && event !== 'hello' && ws?.readyState === 1)) return;
    if (ws !== s || event === 'hello') {
      stop('僅監看');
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
      snapshot(d.s, true);
    }
    if (event === 'snap') snapshot(d, false);
    if (event === 't' && Array.isArray(d.d)) {
      for (const row of d.d) {
        if (!Array.isArray(row)) continue;
        const [id, owner, hold, people] = row;
        if (!Number.isInteger(id) || id < 0 || id >= holds.length ||
            !Number.isInteger(owner) || !Number.isFinite(hold)) continue;
        lastMap = Date.now();
        if (pending && activeId === id) pending.updated = true;
        owners[id] = owner;
        holds[id] = hold;
        clicks[id] = Number.isInteger(people) && people > 0 ? people : 0;
      }
    }
    const player = event === 'hello' ? d.me : event === 'me' ? d : null;
    if (typeof player?.canClick === 'boolean') allowed = player.canClick;
    if (enabled && player?.why && !allowed && player.total !== 0) stop('遊戲限制操作，已停止');
    const n = event === 'hello' ? d.me?.total : event === 'me' ? d.total : null;
    if (Number.isSafeInteger(n) && n >= 0 && n !== total) {
      if (total === undefined) start = n;
      else delta = signed(n - total);
      if (pending && event === 'me' && n < pending.before) pending.paid = true;
      total = n;
    }
  }

  window.WebSocket = new Proxy(window.WebSocket,{
    construct(target,args,ctor) {
      const s = Reflect.construct(target,args,ctor);
      const url = new URL(s.url);
      if (url.host !== 'claimcountry.world' || url.pathname !== '/socket.io/') return s;
      s.addEventListener('message',e => receive(s,e.data));
      s.addEventListener('close',() => {
        if (ws !== s) return;
        ws = null;
        offline = true;
        stop('已斷線');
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
    try { defend(codes,team,rows); } catch { stop('無法確認遊戲介面，已停止'); }
    status.textContent = 'v1.6 · ' + notice;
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
