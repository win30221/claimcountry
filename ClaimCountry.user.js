// ==UserScript==
// @name         ClaimCountry 點數與戰況
// @version      1.1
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

  const fixed = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GG GH GL GM GN GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TL TM TN TO TR TT TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE ZA ZM ZW'.split(' ');
  maps.set(fixed.length, fixed);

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

  let ws, start, total, delta, hp, fronts, nation, count, offline=false;
  const fights = new Map();
  const signed = n => n > 0 ? '+' + n : String(n);
  function reset() {
    hp = [];
    count = 0;
    fights.clear();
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
        if (event === 'myfr' && Array.isArray(d.d))
          fronts = [...new Set(d.d.filter(i => Number.isInteger(i) && i >= 0))];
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

  let previous;
  function render() {
    points.textContent = total === undefined ? '等待點數…' : '⚡ 目前點數 ' + total;
    change.textContent = total === undefined ? '' :
      '最近變化 ' + delta + '　連線淨變化 ' + signed(total - start);
    const codes = maps.get(count);
    const team = codes?.indexOf(nation) ?? -1;
    const ids = offline ? [] : fronts ?? [...fights.keys()].filter(id =>
      team >= 0 && fights.get(id) === team);
    title.textContent = offline ? '已斷線，等待重連' :
      fronts !== null ? '被攻擊中 · ' + ids.length + '　控制度 ↑' :
      ids.length ? '疑似被攻擊 · ' + ids.length : '等待戰況清單 myfr';
    status.textContent = offline || codes ? '' :
      count ? '等待符合 ' + count + ' 筆的地圖' : '等待 hello';
    const rows = ids.map(id => {
      const c = codes?.[id];
      const name = c ? special[c] || zh.of(c) : '領土 ID ' + id;
      return [name, Number.isFinite(hp[id]) ? hp[id] / 10 : null];
    }).sort((a,b) => (a[1] ?? 101) - (b[1] ?? 101));
    const key = JSON.stringify(rows);
    if (previous === key) return;
    previous = key;
    const scroll = list.scrollTop;
    list.replaceChildren();
    for (const [name,value] of rows) {
      const line = document.createElement('div');
      const num = document.createElement('b');
      num.textContent = value === null ? '—' : value + '%';
      line.append(name,num);
      list.append(line);
    }
    list.scrollTop = scroll;
  }
  setInterval(render,300);
})();
