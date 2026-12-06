// 💾 백업: 매일 새벽 4시 20분에 서버가 자동으로 저장(최근 12개 보관). 여기서는 목록 보기 · 지금 백업 · 내 PC로 내려받기.
(function () {
  const { esc } = window.Common;
  const sb = () => window.Store.client();
  const btn = document.createElement("button");
  btn.id = "btn-backup"; btn.className = "btn small"; btn.textContent = "💾 백업";
  const anchor = document.getElementById("btn-alerts");
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(btn, anchor);

  const call = async (action) => {
    const { data, error } = await sb().functions.invoke("backup", { body: { action } });
    if (error) throw new Error(error.message || "서버 오류");
    if (data && data.ok === false) throw new Error(data.error || "실패");
    return data;
  };
  const fmtKst = (name) => { const m = /backup_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/.exec(name); return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : name; };
  const kb = (n) => (n ? Math.max(1, Math.round(n / 1024)) + " KB" : "");

  btn.addEventListener("click", async () => {
    if (!(await window.Common.askAdmin({ key: "backup", text: "백업을 보려면 관리자 비밀번호가 필요해요." }))) return;
    const d = document.createElement("dialog"); d.className = "rep-dlg bk-dlg";
    d.innerHTML = `<h3>💾 백업</h3>
      <p class="muted">매일 새벽 <b>4시 20분</b>에 서버가 자동으로 저장해요 (최근 12개 보관).<br />재고·직원·출퇴근·주문·공지·업무리스트 등 <b>표의 내용</b>이 들어가요. <b>사진·서류 파일은 포함되지 않아요.</b></p>
      <div class="row"><button type="button" class="btn primary" id="bk-run">지금 백업하기</button><button type="button" class="btn" id="bk-dl">⬇️ 내 PC로 내려받기</button><button type="button" class="btn" id="bk-x">닫기</button></div>
      <p class="muted" id="bk-msg"></p><ul class="list" id="bk-list"><li class="muted">불러오는 중…</li></ul>
      <p class="muted"><small>내려받는 파일에서는 주민번호·계좌번호·비밀번호 정보가 가려져요. 복원이 필요하면 저에게 말씀해 주세요.</small></p>`;
    document.body.appendChild(d); d.showModal();
    const msg = (t) => (d.querySelector("#bk-msg").textContent = t);
    const refresh = async () => {
      try {
        const r = await call("list");
        d.querySelector("#bk-list").innerHTML = r.files.length ? r.files.map((f) => `<li class="prod"><span>${esc(fmtKst(f.name))} <span class="muted">· ${kb(f.size)}</span></span></li>`).join("") : '<li class="muted">아직 저장된 백업이 없어요.</li>';
      } catch (e) { d.querySelector("#bk-list").innerHTML = `<li class="muted">목록 실패: ${esc(e.message)}</li>`; }
    };
    refresh();
    d.querySelector("#bk-x").onclick = () => { d.close(); d.remove(); };
    d.addEventListener("cancel", () => d.remove());
    d.querySelector("#bk-run").onclick = async (e) => {
      e.target.disabled = true; msg("백업 중… (몇 초 걸려요)");
      try { const r = await call("run"); msg(`✅ 백업 완료 (${kb(r.bytes)})`); refresh(); } catch (err) { msg("백업 실패: " + err.message); }
      e.target.disabled = false;
    };
    d.querySelector("#bk-dl").onclick = async (e) => {
      e.target.disabled = true; msg("내려받을 파일을 만드는 중…");
      try {
        const r = await call("export");
        const blob = new Blob([JSON.stringify(r, null, 1)], { type: "application/json" });
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
        a.download = `매장백업_${new Date().toLocaleDateString("sv-SE")}.json`; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        msg("✅ 내려받았어요. 파일은 USB나 구글 드라이브 같은 다른 곳에도 보관해 두세요.");
      } catch (err) { msg("내려받기 실패: " + err.message); }
      e.target.disabled = false;
    };
  });
})();
