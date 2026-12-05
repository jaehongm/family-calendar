(() => {
  "use strict";

  const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbw95ye7t5avFSxJUw8C78rhTjAah1N_JijDhIRRxvOGRgFsqu8x2Ku7Sh8XRjFGpIlB/exec";

  const STORAGE = {
    CONFIG: "fcal_config_v1",
    PREFS: "fcal_prefs_v1",
    CATS: "fcal_cats_v1",
    MONTH_PREFIX: "fcal_month_v1_"
  };

  const COLOR_OPTIONS = [
    { id: "rose",    label: "로즈",   cls: "c-rose" },
    { id: "blue",    label: "블루",   cls: "c-blue" },
    { id: "emerald", label: "그린",   cls: "c-emerald" },
    { id: "indigo",  label: "인디고", cls: "c-indigo" },
    { id: "amber",   label: "앰버",   cls: "c-amber" },
    { id: "pink",    label: "핑크",   cls: "c-pink" },
    { id: "teal",    label: "틸",     cls: "c-teal" },
    { id: "slate",   label: "그레이", cls: "c-slate" }
  ];

  const DEFAULT_CATEGORIES = [
    { id: "family", label: "가족",   color: "pink",    keywords: ["가족", "생일", "기념일", "여행", "저녁"] },
    { id: "kid1",   label: "아이1",  color: "rose",    keywords: ["학교", "학원", "시험", "수업"] },
    { id: "kid2",   label: "아이2",  color: "blue",    keywords: ["수영", "피아노", "영어", "축구"] },
    { id: "parent", label: "부모",   color: "emerald", keywords: ["병원", "치과", "모임", "예약"] },
    { id: "event",  label: "행사",   color: "amber",   keywords: ["행사", "봉사", "회의", "결혼식"] }
  ];

  const DENSITY_WIDTHS = {
    fit:     "100%",
    comfort: "700px", // ~100px per day (~3.9 days visible on 390px iPhone)
    wide:    "896px"  // ~128px per day (~3.0 days visible on 390px iPhone)
  };

  const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

  // Built-in Korean public holidays (2025~2028)
  const KR_HOLIDAYS = {
    "2025-01-01": "신정", "2025-01-28": "설날", "2025-01-29": "설날", "2025-01-30": "설날",
    "2025-03-01": "삼일절", "2025-03-03": "대체공휴일", "2025-05-05": "어린이날", "2025-05-06": "대체공휴일",
    "2025-06-06": "현충일", "2025-08-15": "광복절", "2025-10-03": "개천절",
    "2025-10-05": "추석", "2025-10-06": "추석", "2025-10-07": "추석", "2025-10-08": "대체공휴일",
    "2025-10-09": "한글날", "2025-12-25": "성탄절",

    "2026-01-01": "신정", "2026-02-16": "설날", "2026-02-17": "설날", "2026-02-18": "설날",
    "2026-03-01": "삼일절", "2026-03-02": "대체공휴일", "2026-05-05": "어린이날", "2026-05-24": "부처님오신날",
    "2026-05-25": "대체공휴일", "2026-06-06": "현충일", "2026-08-15": "광복절", "2026-08-17": "대체공휴일",
    "2026-09-24": "추석", "2026-09-25": "추석", "2026-09-26": "추석", "2026-10-03": "개천절",
    "2026-10-05": "대체공휴일", "2026-10-09": "한글날", "2026-12-25": "성탄절",

    "2027-01-01": "신정", "2027-02-06": "설날", "2027-02-07": "설날", "2027-02-08": "설날",
    "2027-02-09": "대체공휴일", "2027-03-01": "삼일절", "2027-05-05": "어린이날", "2027-05-13": "부처님오신날",
    "2027-06-06": "현충일", "2027-08-15": "광복절", "2027-08-16": "대체공휴일",
    "2027-09-14": "추석", "2027-09-15": "추석", "2027-09-16": "추석", "2027-10-03": "개천절",
    "2027-10-04": "대체공휴일", "2027-10-09": "한글날", "2027-10-11": "대체공휴일", "2027-12-25": "성탄절",

    "2028-01-01": "신정", "2028-01-26": "설날", "2028-01-27": "설날", "2028-01-28": "설날",
    "2028-03-01": "삼일절", "2028-05-02": "부처님오신날", "2028-05-05": "어린이날",
    "2028-06-06": "현충일", "2028-08-15": "광복절", "2028-10-02": "추석", "2028-10-03": "추석",
    "2028-10-04": "추석", "2028-10-05": "대체공휴일", "2028-10-09": "한글날", "2028-12-25": "성탄절"
  };

  function getTodayKST() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date());
    } catch (_) {
      const d = new Date();
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    }
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatMonthKey(y, m) { return `${y}-${pad2(m)}`; }

  function formatKoreanTime(hhmm) {
    if (!hhmm) return "";
    const [hStr, mStr] = hhmm.split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (isNaN(h)) return hhmm;
    const period = h < 12 ? "오전" : "오후";
    const h12 = h === 0 ? 12 : (h > 12 ? h - 12 : h);
    return m === 0 ? `${period} ${h12}시` : `${period} ${h12}:${pad2(m)}`;
  }

  function formatTimeRange(ev, compact) {
    if (ev.allDay) {
      if (ev.endDate > ev.startDate) {
        const s = ev.startDate.slice(5).replace(/^0/, "").replace("-0", "/").replace("-", "/");
        const e = ev.endDate.slice(5).replace(/^0/, "").replace("-0", "/").replace("-", "/");
        return `종일 (${s}~${e})`;
      }
      return "종일";
    }
    if (compact) {
      return ev.startTime || "";
    }
    const startLabel = formatKoreanTime(ev.startTime);
    const endLabel = ev.endTime ? formatKoreanTime(ev.endTime) : "";
    return endLabel ? `${startLabel} ~ ${endLabel}` : startLabel;
  }

  function buildDemoData(year, month) {
    const mk = formatMonthKey(year, month);
    const d = (day) => `${mk}-${pad2(day)}`;
    return {
      events: [
        { id: "demo-1", title: "영어 학원 수업", allDay: false, startDate: d(2), endDate: d(2), startTime: "16:30", endTime: "18:00", description: "단어장 챙기기", location: "", category: "kid2" },
        { id: "demo-2", title: "치과 정기 검진", allDay: false, startDate: d(4), endDate: d(4), startTime: "17:30", endTime: "18:30", description: "예약 확인 완료", location: "바른치과", category: "parent" },
        { id: "demo-3", title: "주말 가족 나들이", allDay: true, startDate: d(6), endDate: d(7), startTime: "", endTime: "", description: "1박 2일 일정 샘플 (가로 연속 바 표시)", location: "", category: "family" },
        { id: "demo-4", title: "학교 기말고사 기간", allDay: true, startDate: d(9), endDate: d(11), startTime: "", endTime: "", description: "3일 연속 일정 샘플", location: "", category: "kid1" },
        { id: "demo-5", title: "수영장 등록 결제", allDay: false, startDate: d(9), endDate: d(9), startTime: "10:00", endTime: "11:00", description: "방문 결제", location: "체육센터", category: "kid2" },
        { id: "demo-6", title: "가족 저녁 식사 모임", allDay: false, startDate: d(13), endDate: d(13), startTime: "18:30", endTime: "20:30", description: "긴 일정 제목도 잘리지 않고 여러 줄로 전부 표시됩니다", location: "", category: "family" },
        { id: "demo-7", title: "학부모 봉사 활동", allDay: false, startDate: d(16), endDate: d(16), startTime: "08:20", endTime: "09:00", description: "", location: "", category: "event" },
        { id: "demo-8", title: "피아노 레슨", allDay: false, startDate: d(18), endDate: d(18), startTime: "15:00", endTime: "16:00", description: "", location: "", category: "kid2" },
        { id: "demo-9", title: "가족 생일 축하 파티", allDay: true, startDate: d(20), endDate: d(20), startTime: "", endTime: "", description: "케이크 픽업 오후 5시", location: "", category: "family" },
        { id: "demo-10", title: "건강검진 예약 오픈", allDay: true, startDate: d(24), endDate: d(24), startTime: "", endTime: "", description: "오전 9시 온라인 접수", location: "", category: "parent" }
      ],
      memos: [
        { cat: "kid1", text: "샘플 메모: 이번 달 특별 수업은 둘째·셋째 주 금요일 진행" },
        { cat: "kid2", text: "샘플 메모: 매주 수 오후 4:30 영어 학원 / 금 오후 3:00 피아노" },
        { cat: "family", text: "우측 하단 [+ 일정 추가]로 직접 입력·수정을 테스트해 볼 수 있습니다" }
      ]
    };
  }

  // Application State
  const TODAY = getTodayKST();
  const [todayY, todayM] = TODAY.split("-").map(Number);

  let state = {
    config: null, // { apiUrl, pin, mode: "live"|"demo", calendarName }
    year: todayY,
    month: todayM,
    view: "month",
    density: "comfort",
    largeFont: false,
    filter: "all",
    query: "",
    memoOpen: false,
    loading: false,
    events: [],
    memos: [],
    categories: DEFAULT_CATEGORIES.slice(),
    syncedAt: "",
    activeSheetDate: TODAY,
    selectedFormCat: "auto"
  };

  // DOM References
  const $ = (id) => document.getElementById(id);
  const connectScreen = $("connect-screen");
  const mainApp = $("main-app");
  const appShell = $("app-shell");
  const calScrollBody = $("cal-scroll-body");
  const weekdayScroll = $("weekday-scroll");
  const weekdayTrack = $("weekday-track");
  const calendarWeeks = $("calendar-weeks");
  const scrollTrack = $("scroll-track");
  const scrollThumb = $("scroll-thumb");
  const fadeLeft = $("fade-left");
  const fadeRight = $("fade-right");
  const panControls = $("pan-controls");

  // Toast helper
  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 2400);
  }

  // Persistence helpers
  function loadStoredConfig() {
    try {
      const raw = localStorage.getItem(STORAGE.CONFIG);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function saveStoredConfig(cfg) {
    state.config = cfg;
    if (cfg) localStorage.setItem(STORAGE.CONFIG, JSON.stringify(cfg));
    else localStorage.removeItem(STORAGE.CONFIG);
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE.PREFS);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p.density && DENSITY_WIDTHS[p.density]) state.density = p.density;
      if (typeof p.largeFont === "boolean") state.largeFont = p.largeFont;
      if (p.view === "month" || p.view === "list") state.view = p.view;
    } catch (_) {}
  }

  function savePrefs() {
    localStorage.setItem(STORAGE.PREFS, JSON.stringify({
      density: state.density,
      largeFont: state.largeFont,
      view: state.view
    }));
  }

  function loadCategoriesCache() {
    try {
      const raw = localStorage.getItem(STORAGE.CATS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) state.categories = parsed;
      }
    } catch (_) {}
  }

  function saveCategoriesCache(cats) {
    state.categories = cats;
    localStorage.setItem(STORAGE.CATS, JSON.stringify(cats));
  }

  function loadMonthCache(monthKey) {
    try {
      const raw = localStorage.getItem(STORAGE.MONTH_PREFIX + monthKey);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function saveMonthCache(monthKey, data) {
    localStorage.setItem(STORAGE.MONTH_PREFIX + monthKey, JSON.stringify({
      events: data.events || [],
      memos: data.memos || [],
      syncedAt: data.syncedAt || ""
    }));
  }

  // Apps Script API call (text/plain avoids CORS preflight OPTIONS)
  async function apiCall(payload, overrideCfg) {
    const cfg = overrideCfg || state.config;
    if (!cfg || !cfg.apiUrl) throw new Error("연동 주소가 설정되지 않았습니다.");
    const bodyObj = { ...payload };
    if (cfg.sessionToken) bodyObj.sessionToken = cfg.sessionToken;
    if (cfg.pin) bodyObj.pin = cfg.pin;

    const res = await fetch(cfg.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(bodyObj),
      redirect: "follow"
    });
    if (!res.ok) throw new Error(`서버 응답 오류 (${res.status})`);
    const data = await res.json();
    if (!data.ok) {
      if (data.error === "session_expired" && !overrideCfg) {
        handleSessionExpired(data.message || "세션이 만료되었습니다. Google 계정으로 다시 로그인해 주세요.");
      }
      throw new Error(data.message || data.error || "요청 처리에 실패했습니다.");
    }
    return data;
  }

  // Category helpers
  function getColorClass(colorId) {
    const found = COLOR_OPTIONS.find(c => c.id === colorId);
    return found ? found.cls : "c-slate";
  }

  function resolveEventCategory(ev) {
    if (ev.category) {
      const direct = state.categories.find(c => c.id === ev.category);
      if (direct) return direct;
    }
    const haystack = `${ev.title || ""} ${ev.description || ""} ${ev.location || ""}`.toLowerCase();
    for (const cat of state.categories) {
      const kws = Array.isArray(cat.keywords) ? cat.keywords : [];
      for (const kw of kws) {
        const cleanKw = String(kw || "").trim().toLowerCase();
        if (cleanKw && haystack.includes(cleanKw)) return cat;
      }
    }
    return { id: "other", label: "일반", color: "slate", keywords: [] };
  }

  function matchesFilterAndQuery(ev) {
    const cat = resolveEventCategory(ev);
    const matchFilter = state.filter === "all" || cat.id === state.filter;
    const q = state.query.trim().toLowerCase();
    const matchQuery = !q ||
      (ev.title || "").toLowerCase().includes(q) ||
      (ev.description || "").toLowerCase().includes(q) ||
      (ev.location || "").toLowerCase().includes(q);
    return matchFilter && matchQuery;
  }

  // Load month data (cached first, then live sync)
  async function loadCurrentMonth(forceNetwork) {
    const mk = formatMonthKey(state.year, state.month);

    if (state.config?.mode === "demo") {
      const cached = loadMonthCache("demo_" + mk);
      if (cached) {
        state.events = cached.events;
        state.memos = cached.memos;
      } else {
        const demo = buildDemoData(state.year, state.month);
        state.events = demo.events;
        state.memos = demo.memos;
        saveMonthCache("demo_" + mk, demo);
      }
      state.syncedAt = "데모 모드";
      render();
      return;
    }

    const cached = loadMonthCache(mk);
    if (cached && !forceNetwork) {
      state.events = cached.events;
      state.memos = cached.memos;
      state.syncedAt = cached.syncedAt;
      render();
    }

    setLoading(true);
    try {
      const data = await apiCall({ action: "list", year: state.year, month: state.month });
      state.events = data.events || [];
      state.memos = data.memos || [];
      state.syncedAt = data.syncedAt || new Date().toISOString();
      if (data.calendarName && state.config) {
        state.config.calendarName = data.calendarName;
        saveStoredConfig(state.config);
      }
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        saveCategoriesCache(data.categories);
      }
      saveMonthCache(mk, data);
      render();
      if (forceNetwork) showToast("최신 일정을 불러왔습니다");
    } catch (err) {
      showToast(err.message || "동기화 실패");
    } finally {
      setLoading(false);
    }
  }

  function setLoading(flag) {
    state.loading = flag;
    const dot = $("sync-dot");
    if (dot) dot.classList.toggle("hidden", !flag);
  }

  // Horizontal scroll sync
  function updateHorizontalSync() {
    weekdayScroll.scrollLeft = calScrollBody.scrollLeft;
    const maxScroll = calScrollBody.scrollWidth - calScrollBody.clientWidth;
    const isScrollable = maxScroll > 4;

    scrollTrack.classList.toggle("hidden", !isScrollable);
    panControls.classList.toggle("hidden", !isScrollable);
    fadeLeft.classList.toggle("hidden", !isScrollable || calScrollBody.scrollLeft <= 4);
    fadeRight.classList.toggle("hidden", !isScrollable || calScrollBody.scrollLeft >= maxScroll - 4);

    if (isScrollable) {
      const visibleRatio = calScrollBody.clientWidth / calScrollBody.scrollWidth;
      const thumbPct = Math.max(18, visibleRatio * 100);
      const progress = calScrollBody.scrollLeft / maxScroll;
      const maxMove = scrollTrack.clientWidth * (1 - thumbPct / 100);
      scrollThumb.style.width = `${thumbPct}%`;
      scrollThumb.style.transform = `translateX(${progress * maxMove}px)`;
    }
  }

  calScrollBody.addEventListener("scroll", updateHorizontalSync, { passive: true });
  window.addEventListener("resize", updateHorizontalSync);

  // Rendering
  function renderHeader() {
    $("month-title").textContent = `${state.year}년 ${state.month}월`;
    $("demo-badge").classList.toggle("hidden", state.config?.mode !== "demo");
    $("memo-month-label").textContent = `${state.month}월 메모`;
    appShell.classList.toggle("font-large", state.largeFont);
    $("btn-font-normal").classList.toggle("is-active", !state.largeFont);
    $("btn-font-large").classList.toggle("is-active", state.largeFont);
  }

  function renderFilters() {
    const strip = $("filter-strip");
    const items = [{ id: "all", label: "전체", color: "" }, ...state.categories];
    strip.innerHTML = items.map(cat => {
      const active = state.filter === cat.id;
      const dot = cat.color && !active ? `<span class="dot ${getColorClass(cat.color)}"></span>` : "";
      return `
        <button data-filter="${escapeHtml(cat.id)}" class="chip-btn ${active ? "is-active" : ""}" type="button">
          ${dot}
          <span>${escapeHtml(cat.label)}</span>
        </button>
      `;
    }).join("");

    strip.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        state.filter = btn.dataset.filter;
        render();
      });
    });
  }

  function renderMemos() {
    const preview = $("memo-preview");
    const list = $("memo-list");
    if (!state.memos || state.memos.length === 0) {
      preview.textContent = "메모 없음 (눌러서 이달의 메모 추가)";
      list.innerHTML = `<div style="color:var(--text-muted); font-size:12.5px;">등록된 ${state.month}월 메모가 없습니다. 아래 [메모 편집]을 눌러 추가해 보세요.</div>`;
      return;
    }

    preview.textContent = state.memos.map(m => m.text).join(" · ");
    list.innerHTML = state.memos.map(m => {
      const catObj = state.categories.find(c => c.id === m.cat);
      const cls = getColorClass(catObj ? catObj.color : "slate");
      return `
        <div class="memo-item">
          <span class="dot ${cls}"></span>
          <span>${escapeHtml(m.text)}</span>
        </div>
      `;
    }).join("");
  }

  function applyDensity() {
    const w = DENSITY_WIDTHS[state.density] || "700px";
    weekdayTrack.style.minWidth = w;
    calendarWeeks.style.minWidth = w;
    $("view-month").classList.toggle("density-fit", state.density === "fit");

    document.querySelectorAll("[data-density]").forEach(btn => {
      btn.classList.toggle("is-active", btn.dataset.density === state.density);
    });

    requestAnimationFrame(updateHorizontalSync);
  }

  function sortEvents(list) {
    return list.slice().sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      if ((a.startTime || "") !== (b.startTime || "")) {
        return (a.startTime || "").localeCompare(b.startTime || "");
      }
      return (a.title || "").localeCompare(b.title || "");
    });
  }

  function renderCalendarWeeks(filtered) {
    const firstDow = new Date(state.year, state.month - 1, 1).getDay();
    const daysInMonth = new Date(state.year, state.month, 0).getDate();
    const numWeeks = Math.ceil((firstDow + daysInMonth) / 7);

    // Separate single-day vs multi-day events
    const singleByDate = {};
    const multiDay = [];
    for (const ev of filtered) {
      if (ev.endDate > ev.startDate) {
        multiDay.push(ev);
      } else {
        (singleByDate[ev.startDate] ||= []).push(ev);
      }
    }

    let html = "";
    for (let w = 0; w < numWeeks; w++) {
      const weekCells = [];
      for (let d = 0; d < 7; d++) {
        const dayNum = w * 7 + d - firstDow + 1;
        const valid = dayNum >= 1 && dayNum <= daysInMonth;
        weekCells.push({
          dow: d,
          dayNum,
          valid,
          dateStr: valid ? `${state.year}-${pad2(state.month)}-${pad2(dayNum)}` : null
        });
      }

      const validDates = weekCells.filter(c => c.valid);
      const weekFirstDate = validDates[0]?.dateStr;
      const weekLastDate = validDates[validDates.length - 1]?.dateStr;

      // 1) Date number header row
      const headRow = weekCells.map(cell => {
        if (!cell.valid) return `<div class="empty-cell"></div>`;
        const isToday = cell.dateStr === TODAY;
        const holiday = KR_HOLIDAYS[cell.dateStr];
        const numCls = isToday ? "is-today" : (cell.dow === 0 || holiday ? "is-holiday" : (cell.dow === 6 ? "is-sat" : ""));
        return `
          <button data-open-date="${cell.dateStr}" class="day-cell-head ${isToday ? "is-today-col" : ""}" type="button">
            <span class="day-num-wrap">
              <span class="day-num ${numCls}">${cell.dayNum}</span>
              ${isToday && state.density !== "fit" ? `<span class="today-tag">오늘</span>` : ""}
            </span>
            ${holiday ? `<span class="holiday-tag">${escapeHtml(holiday)}</span>` : ""}
          </button>
        `;
      }).join("");

      // 2) Multi-day spanning bars overlapping this week
      let spanRowsHtml = "";
      if (weekFirstDate && weekLastDate) {
        const weekSpans = multiDay.filter(ev => ev.endDate >= weekFirstDate && ev.startDate <= weekLastDate);
        for (const ev of weekSpans) {
          const clipStart = ev.startDate < weekFirstDate ? weekFirstDate : ev.startDate;
          const clipEnd = ev.endDate > weekLastDate ? weekLastDate : ev.endDate;
          const startIdx = weekCells.findIndex(c => c.dateStr === clipStart);
          const endIdx = weekCells.findIndex(c => c.dateStr === clipEnd);
          if (startIdx < 0 || endIdx < 0) continue;
          const cat = resolveEventCategory(ev);
          const colorCls = getColorClass(cat.color);
          const leftArrow = ev.startDate >= weekFirstDate ? "← " : "« ";
          const rightArrow = ev.endDate <= weekLastDate ? " →" : " »";
          spanRowsHtml += `
            <div class="span-row">
              <button data-open-date="${clipStart}" type="button"
                style="grid-column: ${startIdx + 1} / span ${endIdx - startIdx + 1};"
                class="ev-span-bar ${colorCls}">
                ${leftArrow}${escapeHtml(ev.title)}${rightArrow}
              </button>
            </div>
          `;
        }
      }

      // 3) Day events columns (ALL events, full multi-line text, zero truncation!)
      const eventsRow = weekCells.map(cell => {
        if (!cell.valid) return `<div class="empty-cell" style="min-height:76px;"></div>`;
        const isToday = cell.dateStr === TODAY;
        const items = sortEvents(singleByDate[cell.dateStr] || []);

        const blocks = items.map(ev => {
          const cat = resolveEventCategory(ev);
          const colorCls = getColorClass(cat.color);
          const timeText = ev.allDay ? "" : (state.density === "fit" ? ev.startTime : formatKoreanTime(ev.startTime));
          return `
            <div class="ev-block ${colorCls}">
              ${timeText ? `<div class="ev-time">${escapeHtml(timeText)}</div>` : ""}
              <div class="ev-title">${escapeHtml(ev.title)}</div>
            </div>
          `;
        }).join("");

        return `
          <button data-open-date="${cell.dateStr}" class="day-cell-events ${isToday ? "is-today-col" : ""}" type="button">
            ${blocks}
          </button>
        `;
      }).join("");

      const hasToday = weekCells.some(c => c.dateStr === TODAY);
      html += `
        <section class="week-block" ${hasToday ? 'id="week-today"' : ""}>
          <div class="week-grid">${headRow}</div>
          ${spanRowsHtml}
          <div class="week-events-grid">${eventsRow}</div>
        </section>
      `;
    }

    calendarWeeks.innerHTML = html;
    calendarWeeks.querySelectorAll("[data-open-date]").forEach(el => {
      el.addEventListener("click", () => openDaySheet(el.dataset.openDate));
    });
  }

  function formatDateHeadingHtml(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dow = DAY_NAMES[new Date(y, m - 1, d).getDay()];
    const holiday = KR_HOLIDAYS[dateStr];
    return `
      <div class="date-heading">
        <h2>${m}월 ${d}일 (${dow})</h2>
        ${dateStr === TODAY ? '<span class="badge badge-primary">오늘</span>' : ""}
        ${holiday ? `<span class="badge badge-holiday">${escapeHtml(holiday)}</span>` : ""}
      </div>
    `;
  }

  function renderEventCardHtml(ev, showEditButtons) {
    const cat = resolveEventCategory(ev);
    const colorCls = getColorClass(cat.color);
    const timeLabel = formatTimeRange(ev, false);
    return `
      <article class="event-card">
        <div class="card-bar ${colorCls}"></div>
        <div class="card-body">
          <div class="card-top">
            <div class="card-title">${escapeHtml(ev.title)}</div>
          </div>
          <div class="card-meta">
            <strong style="color:var(--text);">${escapeHtml(timeLabel)}</strong>
            <span class="badge badge-tag ${colorCls}">${escapeHtml(cat.label)}</span>
            ${ev.location ? `<span>· ${escapeHtml(ev.location)}</span>` : ""}
          </div>
          ${ev.description ? `<div class="card-desc">${escapeHtml(ev.description)}</div>` : ""}
          ${showEditButtons ? `
            <div class="card-actions">
              <button data-edit-id="${escapeHtml(ev.id)}" class="btn btn-secondary btn-sm" type="button">수정</button>
              <button data-del-id="${escapeHtml(ev.id)}" class="btn btn-danger btn-sm" type="button">삭제</button>
            </div>
          ` : ""}
        </div>
      </article>
    `;
  }

  function renderListView(filtered) {
    const container = $("view-list");
    const firstDateStr = `${state.year}-${pad2(state.month)}-01`;
    const lastDay = new Date(state.year, state.month, 0).getDate();
    const lastDateStr = `${state.year}-${pad2(state.month)}-${pad2(lastDay)}`;

    // Group events by startDate (clipping multi-day start into this month)
    const grouped = new Map();
    const sorted = filtered.slice().sort((a, b) => {
      const da = a.startDate < firstDateStr ? firstDateStr : a.startDate;
      const db = b.startDate < firstDateStr ? firstDateStr : b.startDate;
      if (da !== db) return da.localeCompare(db);
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return (a.startTime || "").localeCompare(b.startTime || "");
    });

    for (const ev of sorted) {
      const key = ev.startDate < firstDateStr ? firstDateStr : (ev.startDate > lastDateStr ? lastDateStr : ev.startDate);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(ev);
    }

    if (grouped.size === 0) {
      container.innerHTML = `<div class="empty-box">표시할 일정이 없습니다.</div>`;
      return;
    }

    let html = "";
    for (const [dateStr, items] of grouped.entries()) {
      const isPast = dateStr < TODAY;
      html += `
        <section data-list-date="${dateStr}" class="list-day-group ${isPast ? "is-past" : ""}">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            ${formatDateHeadingHtml(dateStr)}
            <button data-add-on="${dateStr}" class="pill-mini" type="button">+ 추가</button>
          </div>
          ${items.map(ev => renderEventCardHtml(ev, true)).join("")}
        </section>
      `;
    }
    container.innerHTML = html;

    container.querySelectorAll("[data-add-on]").forEach(btn => {
      btn.addEventListener("click", () => openEventForm(null, btn.dataset.addOn));
    });
    bindCardCrudButtons(container);
  }

  function bindCardCrudButtons(root) {
    root.querySelectorAll("[data-edit-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        const ev = state.events.find(e => e.id === btn.dataset.editId);
        if (ev) {
          closeSheet("day-sheet");
          openEventForm(ev);
        }
      });
    });
    root.querySelectorAll("[data-del-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        const ev = state.events.find(e => e.id === btn.dataset.delId);
        if (ev) handleDeleteEvent(ev);
      });
    });
  }

  function render() {
    renderHeader();
    renderFilters();
    renderMemos();

    const filtered = state.events.filter(matchesFilterAndQuery);
    const isMonth = state.view === "month";

    $("view-month").classList.toggle("hidden", !isMonth);
    $("view-list").classList.toggle("hidden", isMonth);
    $("tab-month").classList.toggle("is-active", isMonth);
    $("tab-list").classList.toggle("is-active", !isMonth);

    if (isMonth) {
      renderCalendarWeeks(filtered);
      applyDensity();
    } else {
      renderListView(filtered);
    }

    const catName = state.filter === "all" ? `${state.month}월 전체` : (state.categories.find(c => c.id === state.filter)?.label || "필터");
    $("footer-count").textContent = `${catName} ${filtered.length}건`;
    $("footer-sync").textContent = state.config?.mode === "demo" ? "데모 모드 (로컬 저장)" : "Google 캘린더 실시간 연동";
  }

  // Sheet helpers
  function openSheet(id) {
    $(id).classList.add("is-open");
  }
  function closeSheet(id) {
    $(id).classList.remove("is-open");
  }

  ["day-sheet", "event-sheet", "memo-sheet", "settings-sheet", "upload-sheet"].forEach(id => {
    $(id).addEventListener("click", (e) => {
      if (e.target === $(id)) closeSheet(id);
    });
  });

  // 1) Day Detail Sheet
  function openDaySheet(dateStr) {
    state.activeSheetDate = dateStr;
    const dayItems = sortEvents(
      state.events
        .filter(matchesFilterAndQuery)
        .filter(ev => ev.startDate <= dateStr && ev.endDate >= dateStr)
    );

    $("day-sheet-header").innerHTML = `
      ${formatDateHeadingHtml(dateStr)}
      <div style="display:flex; gap:6px;">
        <button id="day-sheet-add" class="btn btn-primary btn-sm" type="button">+ 일정 추가</button>
        <button id="day-sheet-close" class="pill-mini" type="button">닫기</button>
      </div>
    `;

    const body = $("day-sheet-body");
    body.innerHTML = dayItems.length === 0
      ? `<div class="empty-box">이 날짜에 등록된 일정이 없습니다.</div>`
      : dayItems.map(ev => renderEventCardHtml(ev, true)).join("");

    $("day-sheet-add").addEventListener("click", () => {
      closeSheet("day-sheet");
      openEventForm(null, dateStr);
    });
    $("day-sheet-close").addEventListener("click", () => closeSheet("day-sheet"));
    bindCardCrudButtons(body);
    openSheet("day-sheet");
  }

  // 2) Add / Edit Event Sheet
  function renderEventCategoryPicker(selectedId) {
    state.selectedFormCat = selectedId || "auto";
    const picker = $("ev-cat-picker");
    const opts = [{ id: "auto", label: "자동 분류", color: "" }, ...state.categories];
    picker.innerHTML = opts.map(cat => {
      const active = state.selectedFormCat === cat.id;
      const dot = cat.color && !active ? `<span class="dot ${getColorClass(cat.color)}"></span>` : "";
      return `
        <button data-pick-cat="${escapeHtml(cat.id)}" class="chip-btn ${active ? "is-active" : ""}" type="button">
          ${dot}
          <span>${escapeHtml(cat.label)}</span>
        </button>
      `;
    }).join("");
    picker.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => renderEventCategoryPicker(btn.dataset.pickCat));
    });
  }

  function openEventForm(existingEvent, presetDate) {
    $("event-form-error").classList.add("hidden");
    const isEdit = Boolean(existingEvent);
    $("event-sheet-title").textContent = isEdit ? "일정 수정" : "새 일정 추가";
    $("btn-delete-event").classList.toggle("hidden", !isEdit);

    const defaultDate = presetDate || (
      TODAY.startsWith(formatMonthKey(state.year, state.month)) ? TODAY : `${state.year}-${pad2(state.month)}-01`
    );

    $("ev-id").value = isEdit ? existingEvent.id : "";
    $("ev-title").value = isEdit ? existingEvent.title : "";
    $("ev-allday").checked = isEdit ? Boolean(existingEvent.allDay) : true;
    $("ev-start-date").value = isEdit ? existingEvent.startDate : defaultDate;
    $("ev-end-date").value = isEdit ? existingEvent.endDate : defaultDate;
    $("ev-start-time").value = isEdit && existingEvent.startTime ? existingEvent.startTime : "10:00";
    $("ev-end-time").value = isEdit && existingEvent.endTime ? existingEvent.endTime : "11:00";
    $("ev-location").value = isEdit ? (existingEvent.location || "") : "";
    $("ev-desc").value = isEdit ? (existingEvent.description || "") : "";

    $("ev-time-row").classList.toggle("hidden", $("ev-allday").checked);
    renderEventCategoryPicker(isEdit ? (existingEvent.category || "auto") : "auto");

    openSheet("event-sheet");
    setTimeout(() => $("ev-title").focus(), 180);
  }

  $("ev-allday").addEventListener("change", () => {
    $("ev-time-row").classList.toggle("hidden", $("ev-allday").checked);
  });

  $("ev-start-date").addEventListener("change", () => {
    if ($("ev-end-date").value < $("ev-start-date").value) {
      $("ev-end-date").value = $("ev-start-date").value;
    }
  });

  $("ev-start-time").addEventListener("change", () => {
    const val = $("ev-start-time").value;
    if (!val) return;
    const [h, m] = val.split(":").map(Number);
    const endH = Math.min(23, h + 1);
    $("ev-end-time").value = `${pad2(endH)}:${pad2(m)}`;
  });

  $("event-sheet-close").addEventListener("click", () => closeSheet("event-sheet"));

  $("event-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("event-form-error");
    errEl.classList.add("hidden");

    const id = $("ev-id").value.trim();
    const title = $("ev-title").value.trim();
    const allDay = $("ev-allday").checked;
    const startDate = $("ev-start-date").value;
    const endDate = $("ev-end-date").value || startDate;
    const startTime = allDay ? "" : $("ev-start-time").value;
    const endTime = allDay ? "" : $("ev-end-time").value;
    const location = $("ev-location").value.trim();
    const description = $("ev-desc").value.trim();
    const category = state.selectedFormCat === "auto" ? "" : state.selectedFormCat;

    if (!title || !startDate) {
      errEl.textContent = "제목과 날짜를 입력해 주세요.";
      errEl.classList.remove("hidden");
      return;
    }
    if (endDate < startDate) {
      errEl.textContent = "종료 날짜가 시작 날짜보다 빠를 수 없습니다.";
      errEl.classList.remove("hidden");
      return;
    }

    const payloadEvent = { id, title, allDay, startDate, endDate, startTime, endTime, location, description, category };
    const saveBtn = $("btn-save-event");
    saveBtn.disabled = true;
    saveBtn.textContent = "저장 중...";

    try {
      if (state.config?.mode === "demo") {
        const mk = "demo_" + formatMonthKey(state.year, state.month);
        if (id) {
          state.events = state.events.map(ev => ev.id === id ? payloadEvent : ev);
        } else {
          payloadEvent.id = "demo-" + Date.now();
          state.events.push(payloadEvent);
        }
        saveMonthCache(mk, { events: state.events, memos: state.memos });
        closeSheet("event-sheet");
        render();
        showToast(id ? "일정을 수정했습니다 (데모)" : "일정을 추가했습니다 (데모)");
      } else {
        const action = id ? "update" : "create";
        await apiCall({ action, event: payloadEvent });
        closeSheet("event-sheet");
        showToast(id ? "일정을 수정했습니다" : "Google 캘린더에 추가했습니다");
        await loadCurrentMonth(true);
      }
    } catch (err) {
      errEl.textContent = err.message || "저장에 실패했습니다.";
      errEl.classList.remove("hidden");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "저장하기";
    }
  });

  async function handleDeleteEvent(ev) {
    if (!confirm(`"${ev.title}" 일정을 삭제할까요?`)) return;
    try {
      if (state.config?.mode === "demo") {
        state.events = state.events.filter(x => x.id !== ev.id);
        saveMonthCache("demo_" + formatMonthKey(state.year, state.month), { events: state.events, memos: state.memos });
        closeSheet("day-sheet");
        closeSheet("event-sheet");
        render();
        showToast("일정을 삭제했습니다 (데모)");
      } else {
        await apiCall({ action: "delete", id: ev.id });
        closeSheet("day-sheet");
        closeSheet("event-sheet");
        showToast("일정을 삭제했습니다");
        await loadCurrentMonth(true);
      }
    } catch (err) {
      showToast(err.message || "삭제에 실패했습니다");
    }
  }

  $("btn-delete-event").addEventListener("click", () => {
    const id = $("ev-id").value;
    const ev = state.events.find(x => x.id === id);
    if (ev) handleDeleteEvent(ev);
  });

  // 3) Monthly Memo Editor Sheet
  function renderMemoEditorRows(items) {
    const box = $("memo-editor-rows");
    const rows = items.length > 0 ? items : [{ cat: state.categories[0]?.id || "family", text: "" }];
    box.innerHTML = rows.map((m, idx) => `
      <div class="memo-edit-row" data-memo-idx="${idx}">
        <select class="select memo-cat-sel" style="padding:8px 6px; font-size:12.5px;">
          ${state.categories.map(c => `<option value="${escapeHtml(c.id)}" ${m.cat === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("")}
        </select>
        <input class="input memo-text-inp" type="text" value="${escapeHtml(m.text)}" placeholder="메모 내용 입력" style="padding:8px 10px; font-size:13.5px;" />
        <button type="button" class="memo-del-btn" style="color:var(--accent-red); font-weight:800;">✕</button>
      </div>
    `).join("");

    box.querySelectorAll(".memo-del-btn").forEach(btn => {
      btn.addEventListener("click", () => btn.closest(".memo-edit-row").remove());
    });
  }

  function readMemoEditorRows() {
    const rows = [];
    $("memo-editor-rows").querySelectorAll(".memo-edit-row").forEach(row => {
      const cat = row.querySelector(".memo-cat-sel").value;
      const text = row.querySelector(".memo-text-inp").value.trim();
      if (text) rows.push({ cat, text });
    });
    return rows;
  }

  $("btn-edit-memo").addEventListener("click", () => {
    $("memo-sheet-title").textContent = `${state.year}년 ${state.month}월 메모 편집`;
    renderMemoEditorRows(state.memos);
    openSheet("memo-sheet");
  });

  $("memo-sheet-close").addEventListener("click", () => closeSheet("memo-sheet"));

  $("btn-add-memo-row").addEventListener("click", () => {
    const current = readMemoEditorRows();
    current.push({ cat: state.categories[0]?.id || "family", text: "" });
    renderMemoEditorRows(current);
  });

  $("btn-save-memo").addEventListener("click", async () => {
    const items = readMemoEditorRows();
    const mk = formatMonthKey(state.year, state.month);
    const btn = $("btn-save-memo");
    btn.disabled = true;
    btn.textContent = "저장 중...";
    try {
      if (state.config?.mode === "demo") {
        state.memos = items;
        saveMonthCache("demo_" + mk, { events: state.events, memos: items });
      } else {
        await apiCall({ action: "saveMemo", monthKey: mk, items });
        state.memos = items;
        saveMonthCache(mk, { events: state.events, memos: items, syncedAt: state.syncedAt });
      }
      closeSheet("memo-sheet");
      render();
      showToast("이달의 메모를 저장했습니다");
    } catch (err) {
      showToast(err.message || "메모 저장 실패");
    } finally {
      btn.disabled = false;
      btn.textContent = "메모 저장하기";
    }
  });

  // 4) Settings & Categories Sheet
  function renderCategoryEditorRows(cats) {
    const box = $("cat-editor-rows");
    box.innerHTML = cats.map((c, idx) => `
      <div class="cat-edit-row" data-cat-id="${escapeHtml(c.id || ("cat_" + idx))}">
        <input class="input cat-label-inp" type="text" value="${escapeHtml(c.label)}" placeholder="이름" style="padding:7px 8px; font-size:12.5px;" />
        <select class="select cat-color-sel" style="padding:7px 4px; font-size:12px;">
          ${COLOR_OPTIONS.map(opt => `<option value="${opt.id}" ${c.color === opt.id ? "selected" : ""}>${opt.label}</option>`).join("")}
        </select>
        <input class="input cat-kw-inp" type="text" value="${escapeHtml((c.keywords || []).join(", "))}" placeholder="키워드 (쉼표 구분)" style="padding:7px 8px; font-size:12.5px;" />
        <button type="button" class="cat-del-btn" style="color:var(--accent-red); font-weight:800;">✕</button>
      </div>
    `).join("");

    box.querySelectorAll(".cat-del-btn").forEach(btn => {
      btn.addEventListener("click", () => btn.closest(".cat-edit-row").remove());
    });
  }

  function readCategoryEditorRows() {
    const cats = [];
    $("cat-editor-rows").querySelectorAll(".cat-edit-row").forEach((row, idx) => {
      const id = row.dataset.catId || `cat_${idx}`;
      const label = row.querySelector(".cat-label-inp").value.trim();
      const color = row.querySelector(".cat-color-sel").value;
      const keywords = row.querySelector(".cat-kw-inp").value.split(",").map(s => s.trim()).filter(Boolean);
      if (label) cats.push({ id, label, color, keywords });
    });
    return cats;
  }

  $("btn-settings").addEventListener("click", () => {
    const emailPart = state.config?.email ? ` (${state.config.email})` : "";
    $("settings-conn-status").textContent = state.config?.mode === "demo"
      ? "현재 데모 모드로 실행 중입니다. Google 캘린더를 연결하려면 아래 [연결 해제 / 변경]을 눌러 주세요."
      : `연결됨 · ${state.config?.calendarName || "Google 캘린더"}${emailPart}`;
    $("btn-copy-share").classList.toggle("hidden", state.config?.mode !== "live");
    renderCategoryEditorRows(state.categories);
    $("bulk-json-input").value = "";
    openSheet("settings-sheet");
  });

  $("settings-sheet-close").addEventListener("click", () => closeSheet("settings-sheet"));

  $("btn-add-cat-row").addEventListener("click", () => {
    const cats = readCategoryEditorRows();
    cats.push({ id: "cat_" + Date.now(), label: "", color: "teal", keywords: [] });
    renderCategoryEditorRows(cats);
  });

  $("btn-save-cats").addEventListener("click", async () => {
    const cats = readCategoryEditorRows();
    if (cats.length === 0) {
      showToast("최소 1개 이상의 분류가 필요합니다");
      return;
    }
    try {
      if (state.config?.mode === "live") {
        await apiCall({ action: "saveCategories", categories: cats });
      }
      saveCategoriesCache(cats);
      render();
      showToast("분류 설정을 저장했습니다");
    } catch (err) {
      showToast(err.message || "분류 저장 실패");
    }
  });

  $("btn-import-json").addEventListener("click", async () => {
    const raw = $("bulk-json-input").value.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
        if (state.config?.mode === "live") {
          await apiCall({ action: "saveCategories", categories: parsed.categories });
        }
        saveCategoriesCache(parsed.categories);
        renderCategoryEditorRows(parsed.categories);
      }
      if (parsed.memos && typeof parsed.memos === "object") {
        for (const [mk, items] of Object.entries(parsed.memos)) {
          if (!Array.isArray(items)) continue;
          if (state.config?.mode === "live") {
            await apiCall({ action: "saveMemo", monthKey: mk, items });
          } else {
            const c = loadMonthCache("demo_" + mk) || buildDemoData(...mk.split("-").map(Number));
            c.memos = items;
            saveMonthCache("demo_" + mk, c);
          }
          if (mk === formatMonthKey(state.year, state.month)) {
            state.memos = items;
          }
        }
      }
      render();
      $("bulk-json-input").value = "";
      showToast("JSON 설정을 모두 적용했습니다");
    } catch (err) {
      showToast("JSON 형식이 올바르지 않습니다: " + err.message);
    }
  });

  $("btn-copy-share").addEventListener("click", async () => {
    if (!state.config?.apiUrl) return;
    const baseUrl = window.location.origin + window.location.pathname;
    const shareUrl = state.config.apiUrl === DEFAULT_API_URL
      ? baseUrl
      : `${baseUrl}#url=${encodeURIComponent(state.config.apiUrl)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("공유 링크 복사 완료 (가족 Google 계정으로 바로 로그인 가능)");
    } catch (_) {
      prompt("아래 링크를 복사해 가족에게 공유하세요:", shareUrl);
    }
  });

  $("btn-disconnect").addEventListener("click", () => {
    closeSheet("settings-sheet");
    const prevUrl = state.config?.apiUrl || DEFAULT_API_URL;
    saveStoredConfig(null);
    showConnectScreen(prevUrl, false);
  });

  // 5) Handwritten Calendar Photo Upload Sheet
  let selectedUploadFile = null;
  let lastUploadedInfo = null;

  function formatFileSize(bytes) {
    if (!bytes) return "";
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  }

  function renderPendingUploads(items) {
    const countEl = $("upload-pending-count");
    const listEl = $("upload-pending-list");
    if (!Array.isArray(items) || items.length === 0) {
      countEl.textContent = "0장";
      listEl.innerHTML = `<div>대기 중인 사진이 없습니다.</div>`;
      return;
    }
    countEl.textContent = `${items.length}장`;
    listEl.innerHTML = items.map(item => `
      <div class="pending-item">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(item.name)}</div>
          <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(item.createdAt || "")}${item.size ? ` · ${formatFileSize(item.size)}` : ""}</div>
        </div>
      </div>
    `).join("");
  }

  async function refreshPendingUploads() {
    $("upload-pending-count").textContent = "확인 중...";
    try {
      const res = await apiCall({ action: "listUploads" });
      renderPendingUploads(res.pending || []);
    } catch (_) {
      $("upload-pending-count").textContent = "-";
      $("upload-pending-list").innerHTML = `<div>목록을 불러오지 못했습니다. (Code.gs 업데이트 후 확인 가능)</div>`;
    }
  }

  function resetUploadForm() {
    selectedUploadFile = null;
    $("upload-file-input").value = "";
    $("upload-preview-img").src = "";
    $("upload-preview-img").classList.add("hidden");
    $("upload-placeholder").classList.remove("hidden");
    $("upload-file-meta").classList.add("hidden");
    $("upload-note").value = "";
    $("upload-error").classList.add("hidden");
    $("upload-done-box").classList.add("hidden");
    $("btn-submit-upload").disabled = true;
    $("btn-submit-upload").textContent = "Google Drive에 업로드하기";
    $("upload-month").value = formatMonthKey(state.year, state.month);
  }

  function openUploadSheet() {
    closeSheet("settings-sheet");
    resetUploadForm();
    openSheet("upload-sheet");
    refreshPendingUploads();
  }

  function encodeHighResJpeg(file, maxSide = 3200, quality = 0.92) {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth;
          let h = img.naturalHeight;
          const longest = Math.max(w, h);
          if (longest > maxSide) {
            const scale = maxSide / longest;
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          URL.revokeObjectURL(objUrl);
          const base64 = dataUrl.split(",")[1];
          resolve({ base64, width: w, height: h, mimeType: "image/jpeg" });
        } catch (err) {
          URL.revokeObjectURL(objUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error("이미지 파일을 읽을 수 없습니다. JPEG/PNG 사진을 선택해 주세요."));
      };
      img.src = objUrl;
    });
  }

  $("btn-open-upload-memo").addEventListener("click", openUploadSheet);
  $("btn-open-upload-settings").addEventListener("click", openUploadSheet);
  $("upload-sheet-close").addEventListener("click", () => closeSheet("upload-sheet"));

  $("upload-file-input").addEventListener("change", () => {
    const file = $("upload-file-input").files && $("upload-file-input").files[0];
    $("upload-error").classList.add("hidden");
    $("upload-done-box").classList.add("hidden");
    if (!file) {
      selectedUploadFile = null;
      $("btn-submit-upload").disabled = true;
      return;
    }
    selectedUploadFile = file;
    const previewUrl = URL.createObjectURL(file);
    const imgEl = $("upload-preview-img");
    imgEl.onload = () => URL.revokeObjectURL(previewUrl);
    imgEl.src = previewUrl;
    imgEl.classList.remove("hidden");
    $("upload-placeholder").classList.add("hidden");
    $("upload-file-meta").textContent = `선택됨: ${file.name} (${formatFileSize(file.size)})`;
    $("upload-file-meta").classList.remove("hidden");
    $("btn-submit-upload").disabled = false;
  });

  $("btn-submit-upload").addEventListener("click", async () => {
    if (!selectedUploadFile) return;
    const btn = $("btn-submit-upload");
    const errEl = $("upload-error");
    errEl.classList.add("hidden");
    $("upload-done-box").classList.add("hidden");
    btn.disabled = true;

    try {
      btn.textContent = "고화질 이미지 최적화 중...";
      const encoded = await encodeHighResJpeg(selectedUploadFile, 3200, 0.92);

      btn.textContent = "Google Drive에 업로드 중...";
      const monthKey = $("upload-month").value || formatMonthKey(state.year, state.month);
      const note = $("upload-note").value.trim();

      const res = await apiCall({
        action: "uploadPhoto",
        dataBase64: encoded.base64,
        mimeType: encoded.mimeType,
        monthKey,
        note
      });

      lastUploadedInfo = { monthKey, fileName: res.file?.name || "", note };
      $("upload-done-desc").textContent =
        `저장 파일: ${res.file?.name || "완료"} (${encoded.width}×${encoded.height}) · Google Drive calendar-inbox 폴더에 저장되었습니다.`;
      $("upload-done-box").classList.remove("hidden");
      renderPendingUploads(res.pending || []);

      // Reset file selection so another photo can be uploaded cleanly if needed
      selectedUploadFile = null;
      $("upload-file-input").value = "";
      showToast("달력 사진을 Drive에 업로드했습니다");
    } catch (err) {
      errEl.textContent = err.message || "업로드에 실패했습니다. 잠시 후 다시 시도해 주세요.";
      errEl.classList.remove("hidden");
      btn.disabled = false;
    } finally {
      btn.textContent = "Google Drive에 업로드하기";
    }
  });

  $("btn-copy-request").addEventListener("click", async () => {
    const mk = lastUploadedInfo?.monthKey || formatMonthKey(state.year, state.month);
    const notePart = lastUploadedInfo?.note ? ` (참고: ${lastUploadedInfo.note})` : "";
    const msg = `Google Drive calendar-inbox에 올라온 ${mk} 손글씨 달력 사진 확인해서 일정이랑 월간 메모 정리해줘${notePart}`;
    try {
      await navigator.clipboard.writeText(msg);
      showToast("반영 요청 문구를 복사했습니다");
    } catch (_) {
      prompt("아래 문구를 복사해 전달하세요:", msg);
    }
  });

  // Main UI Event Listeners
  $("btn-prev-month").addEventListener("click", () => {
    state.month -= 1;
    if (state.month < 1) { state.month = 12; state.year -= 1; }
    loadCurrentMonth(false);
  });

  $("btn-next-month").addEventListener("click", () => {
    state.month += 1;
    if (state.month > 12) { state.month = 1; state.year += 1; }
    loadCurrentMonth(false);
  });

  $("btn-today").addEventListener("click", async () => {
    const needMonthChange = state.year !== todayY || state.month !== todayM;
    state.year = todayY;
    state.month = todayM;
    if (needMonthChange) await loadCurrentMonth(false);
    else render();

    requestAnimationFrame(() => {
      if (state.view === "month") {
        const el = $("week-today");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
        // Horizontally scroll to today's weekday column
        const dow = new Date(todayY, todayM - 1, Number(TODAY.split("-")[2])).getDay();
        const targetX = (dow / 6) * Math.max(0, calScrollBody.scrollWidth - calScrollBody.clientWidth);
        calScrollBody.scrollTo({ left: targetX, behavior: "smooth" });
      } else {
        const el = document.querySelector(`[data-list-date="${TODAY}"]`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  $("btn-font-normal").addEventListener("click", () => {
    state.largeFont = false;
    savePrefs();
    render();
  });

  $("btn-font-large").addEventListener("click", () => {
    state.largeFont = true;
    savePrefs();
    render();
  });

  $("btn-month-sync").addEventListener("click", () => loadCurrentMonth(true));
  $("btn-settings-sync").addEventListener("click", async () => {
    closeSheet("settings-sheet");
    await loadCurrentMonth(true);
  });
  $("btn-fab-add").addEventListener("click", () => openEventForm(null));

  $("tab-month").addEventListener("click", () => { state.view = "month"; savePrefs(); render(); });
  $("tab-list").addEventListener("click", () => { state.view = "list"; savePrefs(); render(); });

  document.querySelectorAll("[data-density]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.density = btn.dataset.density;
      savePrefs();
      render();
    });
  });

  $("pan-left").addEventListener("click", () => calScrollBody.scrollTo({ left: 0, behavior: "smooth" }));
  $("pan-right").addEventListener("click", () => calScrollBody.scrollTo({ left: calScrollBody.scrollWidth, behavior: "smooth" }));

  const searchBox = $("search-box");
  const searchInput = $("search-input");
  const searchClear = $("search-clear");

  $("btn-search-toggle").addEventListener("click", () => {
    const open = searchBox.classList.toggle("hidden") === false;
    if (open) searchInput.focus();
    else {
      state.query = "";
      searchInput.value = "";
      searchClear.classList.add("hidden");
      render();
    }
  });

  searchInput.addEventListener("input", () => {
    state.query = searchInput.value;
    searchClear.classList.toggle("hidden", !state.query);
    if (state.query && state.view === "month") state.view = "list";
    render();
  });

  searchClear.addEventListener("click", () => {
    state.query = "";
    searchInput.value = "";
    searchClear.classList.add("hidden");
    render();
  });

  $("memo-toggle").addEventListener("click", () => {
    state.memoOpen = !state.memoOpen;
    $("memo-body").classList.toggle("hidden", !state.memoOpen);
    $("memo-chevron").style.transform = state.memoOpen ? "rotate(180deg)" : "";
  });

  // Connect / Google Sign-In Gate Logic
  let activeProbeUrl = "";

  function handleSessionExpired(message) {
    const prevUrl = state.config?.apiUrl || "";
    saveStoredConfig(null);
    showConnectScreen(prevUrl, false, message);
  }

  function showConnectScreen(prefillUrl, fromShareLink, noticeMsg) {
    mainApp.classList.add("hidden");
    connectScreen.classList.remove("hidden");
    $("connect-error").classList.add("hidden");
    $("google-login-area").classList.add("hidden");
    $("pin-form").classList.add("hidden");
    $("connect-hint").classList.toggle("hidden", !fromShareLink);
    if (noticeMsg) {
      $("connect-error").textContent = noticeMsg;
      $("connect-error").classList.remove("hidden");
    }
    if (prefillUrl) {
      $("input-api-url").value = prefillUrl;
      probeServer(prefillUrl);
    }
    $("input-pin").value = "";
  }

  function enterMainApp() {
    connectScreen.classList.add("hidden");
    mainApp.classList.remove("hidden");
    loadCurrentMonth(false);
  }

  function waitForGoogleGsi(timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.id) {
        resolve(window.google.accounts.id);
        return;
      }
      const start = Date.now();
      const timer = setInterval(() => {
        if (window.google && window.google.accounts && window.google.accounts.id) {
          clearInterval(timer);
          resolve(window.google.accounts.id);
        } else if (Date.now() - start > timeoutMs) {
          clearInterval(timer);
          reject(new Error("Google 로그인 스크립트를 불러오지 못했습니다. 네트워크를 확인해 주세요."));
        }
      }, 120);
    });
  }

  async function renderGoogleSignIn(clientId, apiUrl) {
    const area = $("google-login-area");
    const slot = $("google-btn-slot");
    const status = $("google-login-status");
    area.classList.remove("hidden");
    status.classList.add("hidden");
    slot.innerHTML = `<span style="font-size:12px; color:var(--text-muted);">Google 로그인 버튼 준비 중...</span>`;

    try {
      const gsi = await waitForGoogleGsi();
      slot.innerHTML = "";
      gsi.initialize({
        client_id: clientId,
        ux_mode: "popup",
        callback: (resp) => handleGoogleCredential(apiUrl, resp)
      });
      const isDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      gsi.renderButton(slot, {
        type: "standard",
        theme: isDark ? "filled_black" : "outline",
        size: "large",
        text: "signin_with",
        shape: "pill",
        locale: "ko",
        width: 280
      });
    } catch (err) {
      slot.innerHTML = "";
      $("connect-error").textContent = err.message;
      $("connect-error").classList.remove("hidden");
    }
  }

  async function handleGoogleCredential(apiUrl, response) {
    const errEl = $("connect-error");
    const status = $("google-login-status");
    errEl.classList.add("hidden");
    if (!response || !response.credential) {
      errEl.textContent = "Google 로그인 응답을 받지 못했습니다. 다시 시도해 주세요.";
      errEl.classList.remove("hidden");
      return;
    }

    status.textContent = "허용된 가족 계정인지 확인 중...";
    status.classList.remove("hidden");

    try {
      const res = await apiCall(
        { action: "googleLogin", idToken: response.credential },
        { apiUrl, mode: "live" }
      );
      const newCfg = {
        apiUrl,
        mode: "live",
        sessionToken: res.sessionToken,
        email: res.email || "",
        calendarName: res.calendarName || "가족 캘린더"
      };
      saveStoredConfig(newCfg);
      if (Array.isArray(res.categories) && res.categories.length > 0) {
        saveCategoriesCache(res.categories);
      }
      showToast(`${res.email || "Google 계정"}으로 로그인했습니다`);
      enterMainApp();
    } catch (err) {
      errEl.textContent = err.message || "Google 로그인 인증에 실패했습니다.";
      errEl.classList.remove("hidden");
    } finally {
      status.classList.add("hidden");
    }
  }

  async function probeServer(apiUrl) {
    const cleanUrl = String(apiUrl || "").trim();
    if (!cleanUrl) return;
    activeProbeUrl = cleanUrl;
    const errEl = $("connect-error");
    const loadingEl = $("probe-loading");
    const btn = $("btn-probe");
    errEl.classList.add("hidden");
    loadingEl.classList.remove("hidden");
    $("google-login-area").classList.add("hidden");
    $("pin-form").classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "확인 중";

    try {
      const cfg = await apiCall({ action: "publicConfig" }, { apiUrl: cleanUrl, mode: "live" });
      if (activeProbeUrl !== cleanUrl) return;

      loadingEl.classList.add("hidden");
      const hasGoogle = Boolean(cfg.googleClientId);
      const hasPin = Boolean(cfg.pinEnabled);

      $("pin-form").classList.toggle("hidden", !hasPin);

      if (hasGoogle) {
        await renderGoogleSignIn(cfg.googleClientId, cleanUrl);
      } else {
        $("google-login-area").classList.add("hidden");
      }

      if (!hasGoogle && !hasPin) {
        errEl.textContent = "Apps Script 스크립트 속성에 GOOGLE_CLIENT_ID 및 ALLOWED_EMAILS를 설정해 주세요.";
        errEl.classList.remove("hidden");
      }
    } catch (err) {
      loadingEl.classList.add("hidden");
      $("google-login-area").classList.add("hidden");
      $("pin-form").classList.add("hidden");
      errEl.textContent = err.message || "웹 앱 주소에 연결할 수 없습니다. 배포 설정을 확인해 주세요.";
      errEl.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "확인";
    }
  }

  $("probe-form").addEventListener("submit", (e) => {
    e.preventDefault();
    probeServer($("input-api-url").value);
  });

  $("pin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const apiUrl = $("input-api-url").value.trim() || DEFAULT_API_URL;
    const pin = $("input-pin").value.trim();
    const errEl = $("connect-error");
    const btn = $("btn-pin-login");
    errEl.classList.add("hidden");

    btn.disabled = true;
    btn.textContent = "연결 확인 중...";

    try {
      const probeCfg = { apiUrl, pin, mode: "live" };
      const res = await apiCall({ action: "ping" }, probeCfg);
      probeCfg.calendarName = res.calendarName || "가족 캘린더";
      saveStoredConfig(probeCfg);
      if (Array.isArray(res.categories) && res.categories.length > 0) {
        saveCategoriesCache(res.categories);
      }
      showToast("가족 캘린더에 연결되었습니다");
      enterMainApp();
    } catch (err) {
      errEl.textContent = err.message || "연결에 실패했습니다. 암호를 확인해 주세요.";
      errEl.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "암호로 연결하기";
    }
  });

  // Bootstrap
  function init() {
    loadPrefs();
    loadCategoriesCache();

    // Support share link: https://.../#url=<encoded_apps_script_url>
    let shareUrl = "";
    if (window.location.hash && window.location.hash.startsWith("#url=")) {
      shareUrl = decodeURIComponent(window.location.hash.slice(5));
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }

    const stored = loadStoredConfig();
    const hasValidLiveAuth = Boolean(stored && stored.mode === "live" && stored.apiUrl && (stored.sessionToken || stored.pin));

    if (shareUrl && (!hasValidLiveAuth || stored.apiUrl !== shareUrl)) {
      showConnectScreen(shareUrl, true);
    } else if (hasValidLiveAuth) {
      state.config = stored;
      enterMainApp();
    } else {
      const targetUrl = shareUrl || (stored && stored.apiUrl) || DEFAULT_API_URL;
      showConnectScreen(targetUrl, Boolean(shareUrl));
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  init();
})();
