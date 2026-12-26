// ==UserScript==
// @name         ClaimCountry 點數與戰況
// @version      1.5
// @description  顯示剩餘點數、被攻擊清單及點擊人數，僅供監看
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
    div{display:grid;grid-template-columns:1fr 66px 68px;text-align:right;align-items:center;border-top:1px solid #283952}
    span{text-align:left;overflow-wrap:anywhere} b{color:#ffb278} strong{color:#83e5bb}
  </style><section><strong></strong><small></small><header></header><main></main><small></small></section>`;
  const [points,change,title,list,status] = root.querySelector('section').children;
  const mount = () => document.body.append(box);
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded',mount,{once:true});

  let ws, start, total, nation, delta, offline = false;
  let owners = [], holds = [], clicks = [];
  const signed = n => n > 0 ? '+' + n : String(n);

  function snapshot(data, initial) {
    if (!Array.isArray(data?.o) || !Array.isArray(data.h) ||
        data.o.length !== data.h.length) return;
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
        owners[id] = owner;
        holds[id] = hold;
        clicks[id] = Number.isInteger(people) && people > 0 ? people : 0;
      }
    }
    const n = event === 'hello' ? d.me?.total : event === 'me' ? d.total : null;
    if (Number.isSafeInteger(n) && n >= 0 && n !== total) {
      if (total === undefined) start = n;
      else delta = signed(n - total);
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
        if (selected(team,i)) rows.push([codes[i],holds[i],clicks[i]]);
      }
      rows.sort((a,b) => a[1]-b[1] || Number(b[0]===nation)-Number(a[0]===nation));
    }
    title.textContent = offline ? '已斷線，等待重連' :
      !holds.length ? '等待初始化資料' : !codes ? '等待國碼對照表' :
      team < 0 ? '等待選擇勢力' : '被攻擊中 · ' + rows.length + '　點擊人數　控制度 ↑';
    status.textContent = 'v1.5 · 僅監看';
    const key = JSON.stringify(rows);
    if (previous === key) return;
    previous = key;
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const [code,hold,people] of rows) {
      const line = document.createElement('div');
      const name = document.createElement('span');
      name.textContent = flag(code)+' '+(special[code] || zh.of(code));
      const peopleLabel = document.createElement('small');
      peopleLabel.textContent = people+' 人';
      const num = document.createElement('b');
      num.textContent = hold/10 + '%';
      num.style.color = hold < 500 ? '#ff5555' : hold < 800 ? '#fb923c' :
        hold < 990 ? '#facc15' : '#4ade80';
      line.append(name,peopleLabel,num);
      list.append(line);
    }
    list.scrollTop = scroll;
  }
  setInterval(render,300);
})();
