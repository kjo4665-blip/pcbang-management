// 바이럴 마케팅: 당근 홍보 글·광고 제목·프롬프트를 눌러서 복사. 매장 정보는 까치산역점 확정 정보만 씁니다.
(function () {
  const box = document.getElementById("vm-body"); if (!box) return;
  const KEY = "pcbang.viralPosted";   // 이 기기에만 남는 게시 기록
  const esc = (s) => window.Common.esc(s);

  const POSTS = [
    { k: "way", tag: "오시는 길", title: "까치산역 3번 출구에서 걸어서 1분, 지하 PC방", photo: "KFC 건물 외관 · 내려오는 입구 · 매장 전경", body: `안녕하세요, 레벨업PC방 까치산역점입니다 :)
지하 2층이라고 하면 한참 내려가야 하나 싶죠?
KFC 있는 건물인데, 언덕이라 인도에서는 한 층만 내려오면 돼요. 계단도 엘리베이터도 있어요.

📍 서울 강서구 강서로 43-17 오거닉스타워 지하 2층 B201호
🚗 주차 1시간 무료, 이후 1시간 1,100원
🕒 24시간 연중무휴` },
    { k: "seat", tag: "자리·사양", title: "어느 자리에 앉아도 RTX 5060이에요", photo: "좌석 줄 · 듀얼모니터 존 · 커플석", body: `좋은 자리 먼저 잡으려고 서두르지 않으셔도 돼요.
전 좌석이 인텔 14400, RTX 5060, DDR5 32GB로 같거든요.

🖥 1인석 듀얼모니터 존 4좌석 (300Hz)
💑 커플석 8세트
🎬 전 좌석 OTT 무료` },
    { k: "food", tag: "먹거리", title: "까치산역에서 게임하다 마라덮밥 한 그릇", photo: "마라덮밥 · 치킨 · 커피 머신", body: `배고프면 나갔다 와야 하나 고민하셨죠?
마라덮밥, 떡볶이, 우동, 핫도그, 순살양념치킨 자리에서 드실 수 있어요.
커피는 업소용 머신에 초코 블렌딩 원두로 내려드려요. 한번 드셔 보세요.` },
    { k: "benefit", tag: "혜택", title: "게임만 해도 무료시간이 더 쌓여요", photo: "혜택 카드 · 카운터 · 좌석", body: `놀다 보면 챙겨지는 것들 알려드릴게요.

🎁 게임 플레이만 해도 추가 무료시간과 상품 할인쿠폰
✅ 출석 체크 미션 (5회, 10회, 15회, 20회 등)
👑 VIP·BLACK 등급 할인
✍️ 리뷰·블로그 이벤트 진행 중

지급 조건은 매장에서 확인해 주세요.` },
  ];
  const ADS = ["까치산역 1분, 전 좌석 RTX 5060", "커플석 있는 까치산역 PC방", "게임하면 무료시간이 쌓여요"];
  const PROMPTS = [
    { tag: "당근 소식 글", body: `너는 레벨업PC방 까치산역점의 당근 소식을 쓴다. 가게가 손님에게 말하듯 "~해요/~거든요"로, 1~3문장마다 줄을 띄운다.
주제: [길안내 / 자리·사양 / 먹거리 / 혜택]
아래 사실만 쓴다: [확인된 매장 정보 붙여넣기]
가격표, 전화번호, "사장", "다양한·최적의·프리미엄" 같은 말은 쓰지 않는다.
결과: 제목(30자 이내) 2개, 본문, 함께 올릴 사진 3장 설명.` },
    { tag: "광고 제목", body: `아래 글을 당근 광고 제목 5개로 줄여라. 30자 이내, 첫 단어에 동네나 혜택, 사실만, 과장 금지.
[글 붙여넣기]` },
    { tag: "다음 글 정하기", body: `지난 글 표(제목, 올린 날·시각, 조회, 채팅, 쿠폰 받은 수, 사용 수)를 준다.
가장 반응 좋은 것과 나쁜 것을 비교해 다음 글 주제 1개와 바꿀 점 1개만 제안해라. 표에 없는 수치는 만들지 마라.
[표 붙여넣기]` },
  ];
  const DOC = "https://businessdaangn.gitbook.io/business.daangn/";
  const STORY = "https://business.daangn.com/success-story/";
  const RULES = [
    ["소식은 무료 노출, 홈 피드는 최근 일주일 글에서 골라요 → 주 1회 이상", DOC + "profile/start/post"],
    ["단골 알림은 하루 1번, 밤 9시~아침 8시는 푸시 없이 활동 알림만 → 낮에 올리기", DOC + "profile/manage/follower"],
    ["쿠폰은 소식에 붙일 수 있고, 발급 수·사용 수를 볼 수 있어요", DOC + "profile/manage/coupon"],
    ["디스플레이 광고는 클릭할 때만 과금, 하루 5,000원부터(1만 원 이상 권장), 2일 이상 권장", DOC + "ads-lite/create/native"],
    ["검색 광고는 클릭당 90원~10만 원", DOC + "ads-lite/create/search"],
  ];
  const CASES = [
    ["막국수집: 일기처럼 쓴 소식을 광고 소재로 → 클릭률 1%에서 3% 이상", STORY + "90d5791b-382c-476e-b40d-dca124f83b70/success6"],
    ["네일샵: 기간 짧은 서비스 쿠폰 → 단골 3천 명", STORY + "357e9aa5-c636-40a9-803b-68082c27fbc1/25award_itv2"],
    ["미용실: 첫 방문 쿠폰 → 단골 400명 이상", STORY + "5f1e1687-a53d-45f0-b4e5-b11f0091b5d2/25award_itv3"],
    ["반려간식 가게: 행사 소식을 당근에 먼저 → 3개월에 단골 130명 이상", STORY + "f751b398-1a87-4097-8a40-748a62bb8d33/success10"],
  ];

  // 당근 비즈스쿨이 "소식 우수 사례"로 올린 실제 제목 (다른 업종, 조회수·클릭률은 공개 안 됨)
  const EXAMPLES = ["아직도..비싼돈주고 클리닉 하세요?", "내 얼굴형에 맞는 헤어스타일 꿀팁✔ ㅣ여성편🚺", "나만 모르는 애호박볶음 레시피", "알싸한 대파김치 만들어봤습니당!", "첫방문이벤트 속눈썹펌 2만원(정가4만원)", "📢여름 한정 냉소바 출시!!📢"];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  // 가장 오래 안 올린 글(올린 적 없으면 앞 순서)이 다음 차례
  const nextPost = (done) => POSTS.slice().sort((a, b) => (done[a.k] || 0) - (done[b.k] || 0))[0];
  const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const link = ([t, u]) => `<li>${esc(t)} <a href="${u}" target="_blank" rel="noopener">출처</a></li>`;
  const copyBtn = (v, label) => `<button type="button" class="btn small" data-vm-copy="${esc(v)}">${label || "복사"}</button>`;

  function render() {
    const done = read(), n = nextPost(done);
    box.innerHTML = `
      <div class="card"><h3>📌 이번에 올릴 글</h3>
        <p><b>${esc(n.tag)}</b> · ${esc(n.title)}</p>
        <p class="muted">낮 시간에 올려 주세요. 주 1회 이상이면 홈 피드에서 안 끊겨요.</p></div>
      <div class="card"><h3>🥕 당근 소식 글</h3>
        ${POSTS.map((p) => `<details class="vm-post"${p.k === n.k ? " open" : ""}><summary><span class="vm-tag">${esc(p.tag)}</span> ${esc(p.title)}${done[p.k] ? ` <span class="muted">(${day(done[p.k])} 올림)</span>` : ""}</summary>
          <pre class="vm-text">${esc(p.body)}</pre>
          <p class="muted">사진: ${esc(p.photo)}</p>
          <div class="row">${copyBtn(p.title, "제목 복사")}${copyBtn(p.body, "본문 복사")}<button type="button" class="btn small primary" data-vm-done="${p.k}">올렸어요</button></div></details>`).join("")}
        <p class="muted">「올렸어요」 기록은 이 기기에만 남아요.</p></div>
      <div class="card"><h3>📣 광고 제목 후보</h3>${ADS.map((a) => `<div class="vm-line"><span>${esc(a)}</span>${copyBtn(a)}</div>`).join("")}</div>
      <div class="card"><h3>🤖 글 만들기 프롬프트</h3>${PROMPTS.map((p) => `<details class="vm-post"><summary>${esc(p.tag)}</summary><pre class="vm-text">${esc(p.body)}</pre><div class="row">${copyBtn(p.body)}</div></details>`).join("")}</div>
      <div class="card"><h3>🎟 쿠폰</h3>
        <p>1시간 무료 쿠폰은 <b>2026-12-31에 만료</b>됐어요. 새 쿠폰은 아직 정하지 않았어요.</p>
        <ul><li>가: 단골 전용 음료 1잔 (수량·기간 짧게)</li><li>나: 먹거리 할인 (할인액 정하기)</li><li>다: 이용시간 추가 (시간 정하기)</li></ul></div>
      <div class="card"><h3>👀 당근이 뽑은 우수 제목</h3><ul>${EXAMPLES.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        <p class="muted">질문 던지기, 꿀팁, 한정·첫 방문 알림이 많아요. 다른 업종 글이고 조회수는 공개되지 않았어요. <a href="https://bizschool.daangn.com/examples" target="_blank" rel="noopener">출처</a></p></div>
      <div class="card"><h3>📘 당근 규칙 <span class="muted">2027-01-02 확인</span></h3><ul>${RULES.map(link).join("")}</ul>
        <h3>⭐ 반응 좋았던 사례</h3><ul>${CASES.map(link).join("")}</ul>
        <p class="muted">당근이 소개한 개별 가게의 수치라 우리도 같다는 뜻은 아니에요.</p></div>`;
  }

  box.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-vm-copy]");
    if (c) {
      const old = c.textContent;
      try { await navigator.clipboard.writeText(c.dataset.vmCopy); c.textContent = "복사됨 ✓"; } catch (x) { c.textContent = "복사 실패"; }
      setTimeout(() => { c.textContent = old; }, 1500);
      return;
    }
    const d = e.target.closest("[data-vm-done]");
    if (d) { const m = read(); m[d.dataset.vmDone] = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (x) {} render(); }
  });
  render();
})();
