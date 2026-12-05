/**
 * Family Calendar - Google Apps Script Backend
 *
 * [Script Properties 설정 (프로젝트 설정 → 스크립트 속성)]
 *   CALENDAR_ID : 연동할 Google Calendar ID (예: family...@group.calendar.google.com 또는 primary)
 *   ACCESS_PIN  : 가족 공용 접속 암호 (예: 8자리 이상 영문+숫자 권장)
 *
 * [웹 앱 배포 설정 (배포 → 새 배포 → 웹 앱)]
 *   다음 사용자 권한으로 실행 : 나 (본인 Google 계정)
 *   액세스 권한이 있는 사용자 : 모든 사용자 (앱 내부에서 ACCESS_PIN 검증)
 */

var DISPLAY_TZ = "Asia/Seoul";
var TAG_REGEX = /(?:^|\n)#cal-tag:([a-z0-9_-]+)\s*$/i;

function doGet() {
  return jsonResponse({
    ok: true,
    service: "family-calendar-api",
    version: "1.0.0"
  });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var body = JSON.parse(raw);

    var props = PropertiesService.getScriptProperties();
    var expectedPin = props.getProperty("ACCESS_PIN");
    var calendarId = props.getProperty("CALENDAR_ID") || "primary";

    if (!expectedPin) {
      return jsonResponse({
        ok: false,
        error: "server_not_configured",
        message: "Apps Script 스크립트 속성에 ACCESS_PIN이 설정되지 않았습니다."
      });
    }

    if (!constantTimeEqual(String(body.pin || ""), String(expectedPin))) {
      return jsonResponse({
        ok: false,
        error: "unauthorized",
        message: "암호가 올바르지 않습니다."
      });
    }

    var cal = CalendarApp.getCalendarById(calendarId);
    if (!cal) {
      return jsonResponse({
        ok: false,
        error: "calendar_not_found",
        message: "CALENDAR_ID에 해당하는 캘린더를 찾을 수 없습니다."
      });
    }

    var action = body.action || "list";

    if (action === "ping") {
      return jsonResponse({
        ok: true,
        calendarName: cal.getName(),
        categories: loadCategories(props)
      });
    }

    if (action === "list") {
      var year = Number(body.year);
      var month = Number(body.month); // 1-12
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

function listMonthEvents(cal, year, month) {
  var scriptTz = Session.getScriptTimeZone();
  var firstDateStr = year + "-" + pad2(month) + "-01";
  var lastDay = new Date(year, month, 0).getDate();
  var lastDateStr = year + "-" + pad2(month) + "-" + pad2(lastDay);

  // Pad query range by 2 days on both ends so timezone offsets never clip events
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
    // Google Calendar all-day end date is exclusive; convert to inclusive YYYY-MM-DD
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
    // If an event ends at 00:00 of the next day, keep endDate on startDate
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
