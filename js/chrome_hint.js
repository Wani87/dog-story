// Android 上不是用 Chrome 開啟（例如 LINE、Messenger 的內建瀏覽器、Samsung 瀏覽器）時，顯示「用 Chrome 開啟」提示。
// 內建瀏覽器常把存檔清掉或限制儲存空間，用 Chrome 玩進度比較穩。網址取自目前頁面，不寫死。
const ChromeHint = (() => {
  // 要不要提示：Android、不是在別的網頁裡面嵌著，而且不是正牌 Chrome
  function needed(ua, inFrame) {
    if (inFrame || !/Android/i.test(ua)) return false;
    const real = /Chrome\//.test(ua) && !/; wv\)|\bwv\b|Line\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Messenger|SamsungBrowser|EdgA|OPR\/|Firefox|Version\/[\d.]+ Chrome/i.test(ua);
    return !real;
  }
  // Chrome intent 連結：沒裝 Chrome 時會退回原網址
  function intentUrl(loc) {
    const scheme = loc.protocol.replace(':', ''), here = loc.href.split('#')[0];
    return 'intent://' + loc.host + loc.pathname + loc.search + '#Intent;scheme=' + scheme + ';package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(here) + ';end';
  }
  function show() {
    if (document.getElementById('chrome-hint')) return;
    const bar = document.createElement('div'); bar.id = 'chrome-hint';
    bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:70;display:flex;align-items:center;gap:8px;padding:8px 10px;background:#fff4d6;color:#4a3a26;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.3)';
    const t = document.createElement('span'); t.style.flex = '1'; t.textContent = '用 Chrome 開啟，存檔比較穩定';
    const go = document.createElement('a'); go.textContent = '用 Chrome 開啟'; go.href = intentUrl(location);
    go.style.cssText = 'padding:8px 12px;border-radius:10px;background:#ffd66b;color:#4a3a26;font-weight:700;text-decoration:none';
    const x = document.createElement('button'); x.textContent = '✕'; x.setAttribute('aria-label', '關閉提示'); x.style.cssText = 'border:0;background:none;font-size:18px;padding:6px 8px;color:#4a3a26';
    x.onclick = () => { bar.remove(); try { sessionStorage.setItem('chrome_hint_off', '1'); } catch (e) { /* 不能記就算了 */ } };
    bar.append(t, go, x); document.body.appendChild(bar);
  }
  function init() {
    let off = false; try { off = !!sessionStorage.getItem('chrome_hint_off'); } catch (e) { /* 同上 */ }
    if (!off && needed(navigator.userAgent, window.top !== window)) show();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return { needed, intentUrl, show };
})();
