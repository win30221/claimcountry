// ==UserScript==
// @name         ClaimCountry 點數偵測
// @version      1.0
// @match        https://claimcountry.world/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==
(() => {
  'use strict';
  const box = document.createElement('div');
  box.style.cssText = `
    position:fixed;top:12px;left:50%;transform:translateX(-50%);
    z-index:2147483647;pointer-events:none;white-space:pre;
    background:#101a2ef2;color:#e2f3ff;border:1px solid #446083;
    padding:8px 16px;border-radius:12px;text-align:center;
    font:600 14px/1.6 system-ui;font-variant-numeric:tabular-nums;
  `;
  box.textContent = '等待點數資料…';
  const mount = () => document.body.append(box);
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, {once:true});

  let active, start, last;
  const sign = n => n > 0 ? '+' + n : String(n);

  window.WebSocket = new Proxy(window.WebSocket, {
    construct(target, args, ctor) {
      const ws = Reflect.construct(target, args, ctor);
      const url = new URL(ws.url);
      if (url.host !== 'claimcountry.world' ||
          url.pathname !== '/socket.io/') return ws;

      ws.addEventListener('message', ({data}) => {
        if (typeof data !== 'string' ||
            !/^42\["(hello|me)",/.test(data)) return;
        let packet;
        try { packet = JSON.parse(data.slice(2)); }
        catch { return; }

        const [event, body] = packet;
        const total = event === 'hello' ? body?.me?.total : body?.total;
        if (!Number.isSafeInteger(total) || total < 0) return;
        if (active && active !== ws && active.readyState === 1 &&
            event !== 'hello') return;
        if (active !== ws || event === 'hello') {
          active = ws;
          start = total;
          last = undefined;
        }
        if (total === last) return;
        const delta = last === undefined ? '—' : sign(total - last);
        last = total;
        box.textContent = '⚡ 目前點數 ' + total +
          '\n最近變化 ' + delta + '　連線淨變化 ' + sign(total - start);
      });

      ws.addEventListener('close', () => {
        if (active !== ws) return;
        active = null;
        box.textContent = '已斷線 · 最後點數 ' + last;
      });
      return ws;
    }
  });
})();
