// 직원관리: 인적사항 + 서류(보건증/신분증/통장사본) 업로드 + 엑셀 저장
(function () {
  const { $, esc } = window.UI;
  const KINDS = [["health", "🩺 보건증"], ["idcard", "🪪 신분증"], ["bank", "🏦 통장사본"]];
  const sb = () => window.Store.client();
  let cur = null;           // 열려 있는 직원 id
  let uid = null;
  const getUid = async () => { if (uid) return uid; const s = await window.Store.session(); uid = s && s.user.id; return uid; };
  const list = () => window.Store.list("employees", { order: "name", ascending: true });
  const ageOf = (y) => (/^\d{4}$/.test(String(y)) ? new Date().getFullYear() - Number(y) : "");
  const mask = (n) => { const d = String(n || "").replace(/[^0-9]/g, ""); return d.length >= 7 ? d.slice(0, 6) + "-" + d[6] + "******" : n || ""; };
  const addYear = (d) => { if (!d) return ""; const x = new Date(d + "T00:00:00"); x.setFullYear(x.getFullYear() + 1); x.setDate(x.getDate() - 1); return x.toLocaleDateString("sv-SE"); };

  async function resize(file) {
    if (!file.type.startsWith("image/")) return { blob: file, ext: (file.name.split(".").pop() || "pdf").toLowerCase(), type: file.type || "application/pdf" };
    const bmp = await createImageBitmap(file); const sc = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return { blob, ext: "jpg", type: "image/jpeg" };
  }

  async function open(id) {
    const e = (await list()).find((x) => x.id === id); if (!e) return;
    cur = id; render(e);
    const box = $("#staff-detail"); box.hidden = false; box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function filesHtml(e) {
    const f = e.files || {};
    return KINDS.map(([k, label]) => `<div class="sf-kind"><b>${label}</b>
      <ul class="list">${(f[k] || []).map((x, i) => `<li class="prod"><span>${esc(x.name)}</span><span class="prod-actions"><button class="btn small" data-sf-view="${k}:${i}">보기</button><button class="btn small" data-sf-del="${k}:${i}">삭제</button></span></li>`).join("") || '<li class="muted">업로드된 파일이 없습니다.</li>'}</ul>
      <label class="btn small">⬆️ 사진/PDF 올리기<input type="file" accept="image/*,application/pdf" multiple hidden data-sf-up="${k}" /></label></div>`).join("");
  }
  function render(e) {
    $("#staff-detail").innerHTML = `
      <div class="card-head"><h2>${esc(e.name)} 상세</h2><button class="btn small" id="sf-close">닫기 ✕</button></div>
      <div class="sf-grid">
        <label class="fld"><span>출생년도</span><input id="sf-birth" type="number" inputmode="numeric" placeholder="예: 1998" value="${esc(e.birth_year)}" /><small class="muted" id="sf-age">${ageOf(e.birth_year) !== "" ? "만 약 " + ageOf(e.birth_year) + "세" : ""}</small></label>
        <label class="fld"><span>연락처</span><input id="sf-phone" value="${esc(e.phone)}" /></label>
        <label class="fld"><span>입사일</span><input id="sf-hire" type="date" value="${esc(e.hire_date)}" /></label>
        <label class="fld sf-wide"><span>주소</span><input id="sf-addr" value="${esc(e.address)}" /></label>
        <label class="fld"><span>보건증 발급날짜</span><input id="sf-hi" type="date" value="${esc(e.health_issued)}" /></label>
        <label class="fld"><span>보건증 유효기간(만료일)</span><input id="sf-he" type="date" value="${esc(e.health_expiry)}" /><small class="muted">발급일만 넣으면 1년 뒤로 자동 입력됩니다.</small></label>
        <label class="fld"><span>주민등록번호</span><span class="sf-idrow"><input id="sf-id" value="${esc(mask(e.id_number))}" data-real="${esc(e.id_number)}" autocomplete="off" readonly /><button class="btn small" type="button" id="sf-id-edit">보기/수정</button></span></label>
        <label class="fld sf-wide"><span>메모</span><textarea id="sf-notes" rows="2">${esc(e.notes)}</textarea></label>
      </div>
      <div class="row"><button class="btn primary" id="sf-save">💾 저장</button><span id="sf-msg" class="muted"></span></div>
      <h3 style="margin-top:18px">서류</h3><p class="muted">사진(자동 축소) 또는 PDF를 올릴 수 있습니다. 본인 계정에서만 볼 수 있게 비공개로 보관됩니다.</p>
      <div class="sf-files">${filesHtml(e)}</div>`;
  }
  async function reload() { if (!cur) return; const e = (await list()).find((x) => x.id === cur); if (e) render(e); }

  document.addEventListener("click", async (ev) => {
    const t = ev.target;
    try {
      if (t.dataset && t.dataset.empOpen) return open(t.dataset.empOpen);
      if (t.id === "sf-close") { $("#staff-detail").hidden = true; cur = null; return; }
      if (t.id === "sf-id-edit") {
        const i = $("#sf-id"); if (i.readOnly) { i.readOnly = false; i.value = i.dataset.real; i.focus(); t.textContent = "가리기"; }
        else { i.dataset.real = i.value.trim(); i.value = mask(i.dataset.real); i.readOnly = true; t.textContent = "보기/수정"; }
        return;
      }
      if (t.id === "sf-save") {
        const i = $("#sf-id"); const idn = i.readOnly ? i.dataset.real : i.value.trim();
        await window.Store.update("employees", cur, {
          birth_year: $("#sf-birth").value.trim(), phone: $("#sf-phone").value.trim(), hire_date: $("#sf-hire").value, address: $("#sf-addr").value.trim(),
          health_issued: $("#sf-hi").value, health_expiry: $("#sf-he").value, id_number: idn, notes: $("#sf-notes").value.trim(),
        });
        $("#sf-msg").textContent = "저장됨"; window.AttendanceModule && window.AttendanceModule.render && window.AttendanceModule.render();
        document.dispatchEvent(new CustomEvent("staff:changed")); return;
      }
      if (t.dataset && t.dataset.sfView) {
        const [k, i] = t.dataset.sfView.split(":"); const e = (await list()).find((x) => x.id === cur); const f = e.files[k][i];
        const { data, error } = await sb().storage.from("staff").createSignedUrl(f.path, 600); if (error) throw error; window.open(data.signedUrl, "_blank", "noopener"); return;
      }
      if (t.dataset && t.dataset.sfDel) {
        const [k, i] = t.dataset.sfDel.split(":"); if (!confirm("이 파일을 삭제할까요? (복구할 수 없습니다)")) return;
        const e = (await list()).find((x) => x.id === cur); const files = JSON.parse(JSON.stringify(e.files || {})); const [f] = files[k].splice(i, 1);
        await sb().storage.from("staff").remove([f.path]); await window.Store.update("employees", cur, { files }); await reload(); return;
      }
    } catch (err) { const m = $("#sf-msg") || $("#emp-msg"); m.textContent = "처리 실패: " + (err.message || err); }
  });
  document.addEventListener("change", async (ev) => {
    const t = ev.target;
    if (t.id === "sf-hi" && !$("#sf-he").value) $("#sf-he").value = addYear(t.value);
    if (t.id === "sf-birth") $("#sf-age").textContent = ageOf(t.value) !== "" ? "만 약 " + ageOf(t.value) + "세" : "";
    if (t.dataset && t.dataset.sfUp) {
      const k = t.dataset.sfUp, msg = $("#sf-msg"); const fl = [...t.files]; if (!fl.length) return;
      try {
        const u = await getUid(); const e = (await list()).find((x) => x.id === cur); const files = JSON.parse(JSON.stringify(e.files || {})); (files[k] ||= []);
        for (const f of fl) {
          msg.textContent = "올리는 중… " + f.name;
          const r = await resize(f); const path = `${u}/${cur}/${k}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${r.ext}`;
          const { error } = await sb().storage.from("staff").upload(path, r.blob, { contentType: r.type }); if (error) throw error;
          files[k].push({ path, name: f.name });
        }
        await window.Store.update("employees", cur, { files }); await reload(); $("#sf-msg").textContent = "업로드 완료";
      } catch (err) { msg.textContent = "업로드 실패: " + (err.message || err); }
      t.value = "";
    }
  });
  document.addEventListener("staff:rendered", () => { /* 목록 갱신 시 열린 상세는 유지 */ });

  $("#btn-staff-xlsx").addEventListener("click", async () => {
    if (!window.XLSX) return ($("#emp-msg").textContent = "엑셀 도구를 불러오지 못했습니다. 새로고침 후 다시 시도하세요.");
    const full = confirm("주민등록번호 전체를 엑셀에 포함할까요?\n[확인] 전체 포함 / [취소] 뒷자리 가려서 저장");
    const rows = [["이름", "상태", "출생년도", "나이(만 약)", "연락처", "입사일", "주소", "보건증 발급일", "보건증 유효기간", "주민등록번호", "서류(보건증/신분증/통장사본)", "메모"]];
    for (const e of await list()) {
      const f = e.files || {}; const n = (k) => (f[k] || []).length;
      rows.push([e.name, e.active ? "재직" : "퇴사", e.birth_year, ageOf(e.birth_year), e.phone, e.hire_date, e.address, e.health_issued, e.health_expiry, full ? e.id_number : mask(e.id_number), `${n("health")}/${n("idcard")}/${n("bank")}개`, e.notes]);
    }
    const ws = window.XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = rows[0].map((_, i) => ({ wch: [10, 6, 9, 9, 14, 12, 34, 13, 14, 18, 22, 24][i] }));
    const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, "직원");
    const name = `직원명단_${new Date().toLocaleDateString("sv-SE")}`; window.XLSX.writeFile(wb, name + ".xlsx");
    $("#emp-msg").textContent = `${name}.xlsx 저장 완료${full ? " (주민번호 전체 포함 — 파일 보관에 주의하세요)" : ""}`;
  });
})();
