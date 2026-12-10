// 재고조사 화면(PC): '설치하기'(직원 설치 안내 링크) · '내 폰에서 조사'(앱 주소) 버튼
(function () {
  const esc = window.Common.esc;
  const appUrl = () => new URL("./", location.href).href;
  const installUrl = () => new URL("install.html", location.href).href;
  function show(title, note, url, openLabel) {
    const d = document.createElement("dialog"); d.className = "rep-dlg";
    d.innerHTML = `<form method="dialog"><h3>${esc(title)}</h3><p class="muted">${note}</p>
      <input id="al-url" readonly value="${esc(url)}" style="width:100%" />
      <p id="al-cm" class="muted"></p>
      <div class="row"><button type="button" class="btn" id="al-close">닫기</button><button type="button" class="btn" id="al-copy">링크 복사</button><button type="button" class="btn" id="al-sms">💬 문자 보내기</button><a class="btn primary" id="al-open" href="${esc(url)}" target="_blank" rel="noopener">${esc(openLabel)}</a></div></form>`;
    document.body.appendChild(d); d.showModal();
    const inp = d.querySelector("#al-url"); inp.select();
    d.querySelector("#al-close").onclick = () => { d.close(); d.remove(); };
    d.addEventListener("cancel", () => d.remove());
    d.querySelector("#al-sms").onclick = async () => {
      const text = `${title.replace(/^\S+\s*/, "")}\n${url}`;
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        location.href = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "sms:&body=" + encodeURIComponent(text) : "sms:?body=" + encodeURIComponent(text);
      } else {
        try { await navigator.clipboard.writeText(text); } catch (e) { inp.select(); document.execCommand && document.execCommand("copy"); }
        d.querySelector("#al-cm").textContent = "PC에서는 문자 앱을 열 수 없어요. 문자 내용을 복사했으니 붙여넣어 보내세요.";
      }
    };
    d.querySelector("#al-copy").onclick = async () => {
      try { await navigator.clipboard.writeText(url); d.querySelector("#al-cm").textContent = "✅ 복사했어요. 카톡에 붙여넣기 하세요."; }
      catch (e) { inp.select(); document.execCommand && document.execCommand("copy"); d.querySelector("#al-cm").textContent = "복사했어요. (안 되면 위 주소를 길게 눌러 복사해 주세요)"; }
    };
  }
  function mount() {
    const a = document.getElementById("btn-stock-audit");
    if (!a || document.getElementById("btn-install")) return;
    const mk = (id, text) => { const b = document.createElement("button"); b.id = id; b.type = "button"; b.className = "btn"; b.textContent = text; b.hidden = a.hidden; return b; };
    const i = mk("btn-install", "📲 설치하기"), m = mk("btn-myphone", "📱 내 폰에서 조사");
    a.before(i); a.before(m);
    i.addEventListener("click", () => show("📲 직원 설치 안내 링크", "이 링크를 카톡으로 보내면, 직원이 눌러서 안드로이드/아이폰에 맞는 설치 방법을 볼 수 있어요.", installUrl(), "안내 페이지 열기"));
    m.addEventListener("click", () => show("📱 내 폰에서 조사", "이 주소를 내 폰에서 열면 폰으로 재고조사를 할 수 있어요. (폰에 링크를 보내거나 새 창으로 열어 확인해 보세요)", appUrl(), "앱 새 창으로 열기"));
    new MutationObserver(() => { i.hidden = m.hidden = a.hidden; }).observe(a, { attributes: true, attributeFilter: ["hidden"] });
  }
  mount(); new MutationObserver(mount).observe(document.body, { childList: true, subtree: true });
})();
