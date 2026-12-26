// ==UserScript==
// @name         ClaimCountry 點數與戰況
// @version      1.4
// @description  顯示剩餘點數、被攻擊清單及戰況來源，僅供監看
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
    z-index:2147483647;width:min(280px,92vw);pointer-events:none`;
  const root = box.attachShadow({mode:'closed'});
  root.innerHTML = `<style>
    section{background:#101a2ef5;color:#edf6ff;border:1px solid #405675;
      padding:10px 14px;border-radius:13px;font:14px/1.7 system-ui;
      font-variant-numeric:tabular-nums;text-align:center}
    small{color:#afc5df;display:block}
    main{max-height:32vh;overflow:auto;pointer-events:auto}
    div{display:flex;justify-content:space-between;border-top:1px solid #283952}
    b{color:#ffb278} strong{color:#83e5bb}
  </style><section><strong></strong><small></small><header></header><main></main><small></small></section>`;
  const [points,change,title,list,status] = root.querySelector('section').children;
  const mount = () => document.body.append(box);
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded',mount,{once:true});

  let report;
  let ws, start, total, delta, hp, fronts, nation, count, offline=false;
  const fights = new Map();
  const signed = n => n > 0 ? '+' + n : String(n);
  function reset() {
    hp = [];
    count = 0;
    fights.clear();
    report = '尚無 myfr';
    fronts = null;
    nation = start = total = undefined;
    delta = '—';
  }
  reset();

  window.WebSocket = new Proxy(window.WebSocket,{
    construct(target,args,ctor) {
      const s = Reflect.construct(target,args,ctor);
      const url = new URL(s.url);
      if (url.host !== 'claimcountry.world' || url.pathname !== '/socket.io/') return s;
      s.addEventListener('message',({data}) => {
        if (typeof data !== 'string' || !/^42\["(hello|me|myfr|t)",/.test(data)) return;
        let p;
        try { p = JSON.parse(data.slice(2)); } catch { return; }
        const [event,d] = p;
        if (!d) return;
        if (ws && ws !== s && ws.readyState === 1 && event !== 'hello') return;
        if (ws !== s || event === 'hello') {
          ws = s;
          offline = false;
          reset();
        }
        if (event === 'hello') {
          nation = d.me?.nation;
          if (Array.isArray(d.s?.h)) hp = d.s.h.slice();
          count = hp.length;
        }
        if (event === 'myfr') {
          const raw = d.d;
          const parsed = Array.isArray(raw) ? raw.map(i =>
            typeof i === 'string' && /^\d+$/.test(i) ? Number(i) : i) : null;
          const ok = parsed?.every(i => Number.isSafeInteger(i) && i>=0 && (!count || i<count));
          fronts = ok ? [...new Set(parsed)] : null;
          report = ok ? 'myfr.d=[' + fronts.join(',') + ']' : 'myfr.d 格式未知';
        }
        if (event === 't' && Array.isArray(d.d)) {
          for (const row of d.d) {
            if (!Array.isArray(row)) continue;
            const [id,owner,h] = row;
            if (!Number.isInteger(id) || !Number.isFinite(h)) continue;
            hp[id] = h;
            if (row.length >= 7) fights.set(id,owner);
            else fights.delete(id);
          }
        }
        const n = event === 'hello' ? d.me?.total : event === 'me' ? d.total : null;
        if (Number.isSafeInteger(n) && n >= 0 && n !== total) {
          if (total === undefined) start = n;
          else delta = signed(n - total);
          total = n;
        }
      });
      s.addEventListener('close',() => {
        if (ws !== s) return;
        ws = null;
        offline = true;
      });
      return s;
    }
  });

  // 優先核對使用者目前打開的遊戲清單，不讀取聊天內容。
  function visibleRows(codes) {
    if (!document.body) return null;
    const headings = document.evaluate('//text()[normalize-space(.)="被攻擊中"]',
      document.body,null,XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,null);
    for (let i=0; i<headings.snapshotLength; i++) {
      const head = headings.snapshotItem(i).parentElement;
      if (!head.getClientRects().length || getComputedStyle(head).visibility==='hidden') continue;
      for (let panel=head.parentElement; panel && panel!==document.body; panel=panel.parentElement) {
        if (panel.matches('#app,#root')) break;
        if (!panel.textContent.includes('控制度')) continue;
        const names = new Map();
        for (const c of codes || []) names.set(special[c] || zh.of(c),c);
        const result = new Map();
        const labels = document.evaluate('.//text()[contains(.,"控制度")]',panel,null,
          XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,null);
        for (let j=0; j<labels.snapshotLength; j++) {
          let el = labels.snapshotItem(j).parentElement;
          if (!el.getClientRects().length) continue;
          for (; el && el!==panel; el=el.parentElement) {
            const text = el.innerText || el.textContent;
            if (text.split('控制度').length !== 2) break;
            const m = text.match(/^([\s\S]*?)控制度\s*[:：]?\s*(\d+(?:\.\d+)?)\s*[%％]/);
            if (!m || +m[2]>100) continue;
            const name = m[1].replace(/[\u{1F1E6}-\u{1F1FF}]/gu,'').trim().replace(/^臺灣$/,'台灣');
            if (!name || name.length>35 || /被攻擊中|[0-9%]/.test(name)) continue;
            const c = names.get(name);
            result.set(name, [c ? flag(c)+' '+name : name, +m[2]]);
            break;
          }
        }
        if (result.size && result.size === labels.snapshotLength) return [...result.values()];
        break;
      }
    }
    return null;
  }

  let previous;
  function render() {
    points.textContent = total === undefined ? '等待點數…' : '⚡ 目前點數 ' + total;
    change.textContent = total === undefined ? '' :
      '最近變化 ' + delta + '　連線淨變化 ' + signed(total - start);
    const codes = official.get(count) ?? maps.get(count);
    const team = codes?.indexOf(nation) ?? -1;
    const panel = offline ? null : visibleRows(codes);
    const possible = [...fights.keys()].filter(id =>
      team >= 0 && fights.get(id) === team);
    const ids = offline ? [] : fronts?.length ? fronts : possible;
    title.textContent = offline ? '已斷線，等待重連' :
      panel ? '遊戲清單 · ' + panel.length + '　控制度 ↑' :
      fronts?.length ? '被攻擊中 · ' + ids.length + '　控制度 ↑' :
      ids.length ? '疑似被攻擊 · ' + ids.length : '尚未偵測到戰況';
    status.textContent = offline || codes ? '' :
      count ? '等待符合 ' + count + ' 筆的地圖' : '等待 hello';
    if (!offline) status.textContent = [status.textContent,report,'七欄=['+possible.join(',')+']'].filter(Boolean).join(' · ');
    const rows = (panel || ids.map(id => {
      const c = codes?.[id];
      const name = c ? special[c] || zh.of(c) : '領土 ID ' + id;
      return [c ? flag(c) + " " + name : name, Number.isFinite(hp[id]) ? hp[id] / 10 : null];
    })).sort((a,b) => (a[1] ?? 101) - (b[1] ?? 101));
    const key = JSON.stringify(rows);
    if (previous === key) return;
    previous = key;
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const [name,value] of rows) {
      const line = document.createElement('div');
      const num = document.createElement('b');
      num.textContent = value === null ? '—' : value + '%';
      num.style.color = value === null ? '#94a3b8' : value < 50 ? '#ff5555' :
        value < 80 ? '#fb923c' : value < 99 ? '#facc15' : '#4ade80';
      line.append(name,num);
      list.append(line);
    }
    list.scrollTop = scroll;
  }
  setInterval(render,300);
})();
