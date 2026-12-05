/**
 * Family Calendar - Google Apps Script Backend (Google Sign-In + 90-day Session Token)
 *
 * [Script Properties 설정 (프로젝트 설정 → 스크립트 속성)]
 *   CALENDAR_ID      : 연동할 Google Calendar ID (예: family...@group.calendar.google.com 또는 primary)
 *   GOOGLE_CLIENT_ID : Google Cloud OAuth 2.0 웹 클라이언트 ID (xxx.apps.googleusercontent.com)
 *   ALLOWED_EMAILS   : 접속 허용 Google 이메일 (쉼표 구분, 예: user1@gmail.com,user2@gmail.com)
 *   ACCESS_PIN       : (선택) 암호 로그인도 함께 쓸 경우에만 설정
 *   SESSION_SECRET   : (자동 생성) 최초 로그인 시 자동 발급되어 저장됩니다
 *
 * [웹 앱 배포 설정 (배포 → 새 배포 → 웹 앱)]
 *   다음 사용자 권한으로 실행 : 나 (본인 Google 계정)
 *   액세스 권한이 있는 사용자 : 모든 사용자 (내부에서 Google ID 토큰 + ALLOWED_EMAILS 검증)
 */

var DISPLAY_TZ = "Asia/Seoul";
var SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
var TAG_REGEX = /(?:^|\n)#cal-tag:([a-z0-9_-]+)\s*$/i;

function doGet() {
  var props = PropertiesService.getScriptProperties();
  return jsonResponse({
    ok: true,
    service: "family-calendar-api",
    version: "2.0.0",
    googleClientId: (props.getProperty("GOOGLE_CLIENT_ID") || "").trim(),
    pinEnabled: Boolean((props.getProperty("ACCESS_PIN") || "").trim())
  });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var body = JSON.parse(raw);
    var action = body.action || "list";
    var props = PropertiesService.getScriptProperties();

    // 1) Public config lookup (returns only OAuth Client ID & auth modes, zero private data)
    if (action === "publicConfig") {
      return jsonResponse({
        ok: true,
        googleClientId: (props.getProperty("GOOGLE_CLIENT_ID") || "").trim(),
        pinEnabled: Boolean((props.getProperty("ACCESS_PIN") || "").trim())
      });
    }

    var calendarId = (props.getProperty("CALENDAR_ID") || "primary").trim();

    // 2) Google ID Token login -> verify via Google tokeninfo + ALLOWED_EMAILS -> issue 90-day session token
    if (action === "googleLogin") {
      var loginResult = handleGoogleLogin(props, String(body.idToken || ""));
      var loginCal = CalendarApp.getCalendarById(calendarId);
      if (!loginCal) {
        return jsonResponse({
          ok: false,
          error: "calendar_not_found",
          message: "CALENDAR_ID에 해당하는 캘린더를 찾을 수 없습니다."
        });
      }
      return jsonResponse({
        ok: true,
        sessionToken: loginResult.sessionToken,
        email: loginResult.email,
        name: loginResult.name,
        expiresAt: loginResult.expiresAt,
        calendarName: loginCal.getName(),
        categories: loadCategories(props)
      });
    }

    // 3) Authenticate all other actions via 90-day sessionToken OR optional ACCESS_PIN
    var authUser = authenticateRequest(props, body);
    if (!authUser.ok) {
      return jsonResponse(authUser);
    }

    var cal = CalendarApp.getCalendarById(calendarId);
    if (!cal) {
      return jsonResponse({
        ok: false,
        error: "calendar_not_found",
        message: "CALENDAR_ID에 해당하는 캘린더를 찾을 수 없습니다."
      });
    }

    if (action === "ping") {
      return jsonResponse({
        ok: true,
        email: authUser.email || "",
        calendarName: cal.getName(),
        categories: loadCategories(props)
      });
    }

    if (action === "list") {
      var year = Number(body.year);
      var month = Number(body.month);
      if (!year || !month || month < 1 || month > 12) {
        return jsonResponse({ ok: false, error: "invalid_month" });
      }
      var monthKey = year + "-" + pad2(month);
      var events = listMonthEvents(cal, year, month);
      return jsonResponse({
        ok: true,
        monthKey: monthKey,
        calendarName: cal.getName(),
        events: events,
        memos: loadMemos(props, monthKey),
        categories: loadCategories(props),
        syncedAt: new Date().toISOString()
      });
    }

    if (action === "create") {
      var created = createCalendarEvent(cal, body.event || {});
      return jsonResponse({ ok: true, event: created });
    }

    if (action === "update") {
      var updated = updateCalendarEvent(cal, body.event || {});
      return jsonResponse({ ok: true, event: updated });
    }

    if (action === "delete") {
      deleteCalendarEvent(cal, body.id);
      return jsonResponse({ ok: true, deletedId: body.id });
    }

    if (action === "saveMemo") {
      var mk = String(body.monthKey || "");
      if (!/^\d{4}-\d{2}$/.test(mk)) {
        return jsonResponse({ ok: false, error: "invalid_month_key" });
      }
      var items = Array.isArray(body.items) ? body.items : [];
      props.setProperty("MEMO_" + mk, JSON.stringify(items));
      return jsonResponse({ ok: true, monthKey: mk, memos: items });
    }

    if (action === "saveCategories") {
      var cats = Array.isArray(body.categories) ? body.categories : [];
      props.setProperty("CATEGORIES_JSON", JSON.stringify(cats));
      return jsonResponse({ ok: true, categories: cats });
    }

    return jsonResponse({ ok: false, error: "unknown_action" });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: "server_error",
      message: String(err && err.message ? err.message : err)
    });
  }
}

/* ==================== Auth & Session Helpers ==================== */

function handleGoogleLogin(props, idToken) {
  var clientId = (props.getProperty("GOOGLE_CLIENT_ID") || "").trim();
  var allowed = parseAllowedEmails(props.getProperty("ALLOWED_EMAILS") || "");

  if (!clientId) {
    throw new Error("Apps Script 스크립트 속성에 GOOGLE_CLIENT_ID가 설정되지 않았습니다.");
  }
  if (allowed.length === 0) {
    throw new Error("Apps Script 스크립트 속성에 ALLOWED_EMAILS가 설정되지 않았습니다.");
  }
  if (!idToken) {
    throw new Error("Google 로그인 토큰이 비어 있습니다.");
  }

  var resp = UrlFetchApp.fetch(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken),
    { muteHttpExceptions: true }
  );
  if (resp.getResponseCode() !== 200) {
    throw new Error("Google 로그인 토큰 검증에 실패했습니다. 다시 시도해 주세요.");
  }

  var info = JSON.parse(resp.getContentText());
  var verified = info.email_verified === true || info.email_verified === "true";
  var email = String(info.email || "").trim().toLowerCase();
  var expMs = Number(info.exp || 0) * 1000;

  if (String(info.aud || "").trim() !== clientId) {
    throw new Error("허용되지 않은 OAuth 클라이언트 토큰입니다.");
  }
  if (!verified || !email) {
    throw new Error("인증된 이메일 정보를 확인할 수 없습니다.");
  }
  if (expMs <= Date.now()) {
    throw new Error("만료된 로그인 토큰입니다. 다시 로그인해 주세요.");
  }
  if (allowed.indexOf(email) === -1) {
    throw new Error("허용되지 않은 Google 계정입니다 (" + email + ").");
  }

  var secret = getOrCreateSessionSecret(props);
  var expiresAt = Date.now() + SESSION_TTL_MS;
  var sessionToken = issueSessionToken(email, expiresAt, secret);

  return {
    sessionToken: sessionToken,
    email: email,
    name: String(info.name || email),
    expiresAt: new Date(expiresAt).toISOString()
  };
}

function authenticateRequest(props, body) {
  // Prefer signed sessionToken from Google Sign-In
  var token = String(body.sessionToken || "").trim();
  if (token) {
    var secret = props.getProperty("SESSION_SECRET") || "";
    var allowed = parseAllowedEmails(props.getProperty("ALLOWED_EMAILS") || "");
    var verified = verifySessionToken(token, secret, allowed);
    if (verified.ok) return verified;
    return {
      ok: false,
      error: "session_expired",
      message: verified.message || "세션이 만료되었습니다. Google 계정으로 다시 로그인해 주세요."
    };
  }

  // Optional fallback: ACCESS_PIN (only if configured in Script Properties)
  var expectedPin = (props.getProperty("ACCESS_PIN") || "").trim();
  if (expectedPin && body.pin) {
    if (constantTimeEqual(String(body.pin), expectedPin)) {
      return { ok: true, email: "" };
    }
    return { ok: false, error: "unauthorized", message: "암호가 올바르지 않습니다." };
  }

  return {
    ok: false,
    error: "session_expired",
    message: "로그인이 필요합니다. Google 계정으로 로그인해 주세요."
  };
}

function getOrCreateSessionSecret(props) {
  var secret = props.getProperty("SESSION_SECRET");
  if (!secret) {
    secret = Utilities.getUuid() + "-" + Utilities.getUuid();
    props.setProperty("SESSION_SECRET", secret);
  }
  return secret;
}

function issueSessionToken(email, expMs, secret) {
  var payloadJson = JSON.stringify({ email: email, exp: expMs });
  var payloadB64 = base64UrlEncode(Utilities.newBlob(payloadJson).getBytes());
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, secret);
  var sigB64 = base64UrlEncode(sigBytes);
  return payloadB64 + "." + sigB64;
}

function verifySessionToken(token, secret, allowedEmails) {
  if (!secret) return { ok: false, message: "세션 키가 초기화되지 않았습니다." };
  var parts = token.split(".");
  if (parts.length !== 2) return { ok: false, message: "유효하지 않은 세션 토큰입니다." };

  var payloadB64 = parts[0];
  var sigB64 = parts[1];
  var expectedSig = base64UrlEncode(Utilities.computeHmacSha256Signature(payloadB64, secret));
  if (!constantTimeEqual(sigB64, expectedSig)) {
    return { ok: false, message: "세션 서명이 일치하지 않습니다." };
  }

  var payload;
  try {
    var decoded = Utilities.newBlob(base64UrlDecode(payloadB64)).getDataAsString();
    payload = JSON.parse(decoded);
  } catch (_) {
    return { ok: false, message: "세션 파싱 오류입니다." };
  }

  if (!payload || !payload.email || Number(payload.exp || 0) <= Date.now()) {
    return { ok: false, message: "로그인 세션이 만료되었습니다." };
  }

  var email = String(payload.email).trim().toLowerCase();
  if (allowedEmails.length > 0 && allowedEmails.indexOf(email) === -1) {
    return { ok: false, message: "접근 권한이 해제된 계정입니다." };
  }

  return { ok: true, email: email };
}

function parseAllowedEmails(raw) {
  return String(raw || "")
    .split(",")
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(Boolean);
}

function base64UrlEncode(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
}

function base64UrlDecode(str) {
  var padded = str;
  while (padded.length % 4 !== 0) padded += "=";
  return Utilities.base64DecodeWebSafe(padded);
}

/* ==================== Calendar CRUD Helpers ==================== */

function listMonthEvents(cal, year, month) {
  var scriptTz = Session.getScriptTimeZone();
  var firstDateStr = year + "-" + pad2(month) + "-01";
  var lastDay = new Date(year, month, 0).getDate();
  var lastDateStr = year + "-" + pad2(month) + "-" + pad2(lastDay);

  var queryStart = new Date(year, month - 1, -1, 0, 0, 0);
  var queryEnd = new Date(year, month, 2, 23, 59, 59);
  var rawEvents = cal.getEvents(queryStart, queryEnd);

  var result = [];
  for (var i = 0; i < rawEvents.length; i++) {
    var ev = serializeEvent(rawEvents[i], scriptTz);
    if (ev.endDate >= firstDateStr && ev.startDate <= lastDateStr) {
      result.push(ev);
    }
  }
  return result;
}

function serializeEvent(ev, scriptTz) {
  var isAllDay = ev.isAllDayEvent();
  var startDate, endDate, startTime = "", endTime = "";

  if (isAllDay) {
    var s = ev.getAllDayStartDate();
    var e = ev.getAllDayEndDate();
    startDate = Utilities.formatDate(s, scriptTz, "yyyy-MM-dd");
    var eInc = new Date(e.getTime() - 12 * 3600 * 1000);
    endDate = Utilities.formatDate(eInc, scriptTz, "yyyy-MM-dd");
    if (endDate < startDate) endDate = startDate;
  } else {
    var st = ev.getStartTime();
    var et = ev.getEndTime();
    startDate = Utilities.formatDate(st, DISPLAY_TZ, "yyyy-MM-dd");
    endDate = Utilities.formatDate(et, DISPLAY_TZ, "yyyy-MM-dd");
    startTime = Utilities.formatDate(st, DISPLAY_TZ, "HH:mm");
    endTime = Utilities.formatDate(et, DISPLAY_TZ, "HH:mm");
    if (endTime === "00:00" && endDate > startDate) {
      var prev = new Date(et.getTime() - 60 * 1000);
      endDate = Utilities.formatDate(prev, DISPLAY_TZ, "yyyy-MM-dd");
      endTime = "24:00";
    }
  }

  var parsed = extractTag(ev.getDescription() || "");

  return {
    id: ev.getId(),
    title: ev.getTitle() || "(제목 없음)",
    allDay: isAllDay,
    startDate: startDate,
    endDate: endDate,
    startTime: startTime,
    endTime: endTime,
    description: parsed.cleanDescription,
    location: ev.getLocation() || "",
    category: parsed.tag || ""
  };
}

function createCalendarEvent(cal, data) {
  var title = String(data.title || "").trim();
  if (!title) throw new Error("일정 제목을 입력해 주세요.");

  var allDay = Boolean(data.allDay);
  var startDate = String(data.startDate || "");
  var endDate = String(data.endDate || startDate);
  var description = embedTag(String(data.description || ""), String(data.category || ""));
  var location = String(data.location || "");
  var opts = { description: description, location: location };

  var ev;
  if (allDay) {
    var sObj = parseScriptDate(startDate);
    if (endDate > startDate) {
      var eExclusive = addDays(parseScriptDate(endDate), 1);
      ev = cal.createAllDayEvent(title, sObj, eExclusive, opts);
    } else {
      ev = cal.createAllDayEvent(title, sObj, opts);
    }
  } else {
    var st = new Date(startDate + "T" + (data.startTime || "09:00") + ":00+09:00");
    var et = new Date(endDate + "T" + (data.endTime || "10:00") + ":00+09:00");
    if (et.getTime() <= st.getTime()) {
      et = new Date(st.getTime() + 60 * 60 * 1000);
    }
    ev = cal.createEvent(title, st, et, opts);
  }

  return serializeEvent(ev, Session.getScriptTimeZone());
}

function updateCalendarEvent(cal, data) {
  var id = String(data.id || "");
  if (!id) throw new Error("수정할 일정 ID가 없습니다.");

  var ev = cal.getEventById(id);
  if (!ev) throw new Error("일정을 찾을 수 없습니다.");

  var title = String(data.title || "").trim();
  if (!title) throw new Error("일정 제목을 입력해 주세요.");

  var allDay = Boolean(data.allDay);
  var startDate = String(data.startDate || "");
  var endDate = String(data.endDate || startDate);
  var description = embedTag(String(data.description || ""), String(data.category || ""));
  var location = String(data.location || "");

  ev.setTitle(title);
  ev.setDescription(description);
  ev.setLocation(location);

  if (allDay) {
    var sObj = parseScriptDate(startDate);
    if (endDate > startDate) {
      var eExclusive = addDays(parseScriptDate(endDate), 1);
      ev.setAllDayDates(sObj, eExclusive);
    } else {
      ev.setAllDayDate(sObj);
    }
  } else {
    var st = new Date(startDate + "T" + (data.startTime || "09:00") + ":00+09:00");
    var et = new Date(endDate + "T" + (data.endTime || "10:00") + ":00+09:00");
    if (et.getTime() <= st.getTime()) {
      et = new Date(st.getTime() + 60 * 60 * 1000);
    }
    ev.setTime(st, et);
  }

  return serializeEvent(ev, Session.getScriptTimeZone());
}

function deleteCalendarEvent(cal, id) {
  if (!id) throw new Error("삭제할 일정 ID가 없습니다.");
  var ev = cal.getEventById(String(id));
  if (!ev) throw new Error("이미 삭제되었거나 존재하지 않는 일정입니다.");
  ev.deleteEvent();
}

function loadMemos(props, monthKey) {
  var raw = props.getProperty("MEMO_" + monthKey);
  if (!raw) return [];
  try {
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function loadCategories(props) {
  var raw = props.getProperty("CATEGORIES_JSON");
  if (!raw) return null;
  try {
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch (_) {
    return null;
  }
}

function extractTag(desc) {
  var match = desc.match(TAG_REGEX);
  if (!match) return { tag: "", cleanDescription: desc.trim() };
  return {
    tag: match[1],
    cleanDescription: desc.replace(TAG_REGEX, "").trim()
  };
}

function embedTag(desc, tag) {
  var clean = desc.replace(TAG_REGEX, "").trim();
  if (!tag || tag === "auto") return clean;
  return clean ? (clean + "\n#cal-tag:" + tag) : ("#cal-tag:" + tag);
}

function parseScriptDate(dateStr) {
  var parts = dateStr.split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0);
}

function addDays(dateObj, days) {
  return new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + days, 0, 0, 0);
}

function pad2(n) {
  return n < 10 ? "0" + n : String(n);
}

function constantTimeEqual(a, b) {
  var maxLen = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < maxLen; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
