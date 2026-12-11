#!/usr/bin/env node
/**
 * showtime-kora — إشعارات الأهداف (Web Push)
 * ------------------------------------------------------------------
 * بيشتغل من GitHub Actions كل ٥ دقايق:
 *   1. يقرأ المباريات الحية من data/schedule.json
 *   2. يجيب النتيجة اللحظية من ESPN
 *   3. يقارن بالحالة المحفوظة في data/push-state.json
 *   4. أي هدف جديد → يبعت إشعار للمشتركين (من Firestore: push_subs)
 *
 * الأسرار المطلوبة: VAPID_PUBLIC / VAPID_PRIVATE
 * التشغيل اليدوي: node push-goals.mjs --test
 */
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const webpush = require("web-push");

const VAPID_PUBLIC = process.env.VAPID_PUBLIC;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "mailto:admin@showtimekora.top";
const FB_KEY = "AIzaSyBaCSKjngxUrCPjzMSJmpEtqPxkG-n1jK4";
const FB_PROJECT = "showtime-kora";
const SCHEDULE = "data/schedule.json";
const STATE = "data/push-state.json";
const TEST = process.argv.includes("--test");

if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
  console.error("محتاج VAPID_PUBLIC و VAPID_PRIVATE في الأسرار");
  process.exit(1);
}
webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

/* ---------------- helpers ---------------- */
const norm = (s) => String(s || "")
  .replace(/[\u064B-\u0652\u0640]/g, "")
  .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
  .replace(/[^\p{L}\p{N}]+/gu, "")
  .toLowerCase();

async function jget(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "showtime-kora-push/1.0" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
}

async function loadSubs() {
  const out = [];
  let page = "";
  for (let i = 0; i < 20; i++) {
    const url = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents/push_subs?key=${FB_KEY}&pageSize=300` + (page ? `&pageToken=${page}` : "");
    const j = await jget(url);
    for (const d of j.documents || []) {
      const f = d.fields || {};
      if (f.on && f.on.booleanValue === false) continue;
      const endpoint = f.endpoint && f.endpoint.stringValue;
      const p256dh = f.p256dh && f.p256dh.stringValue;
      const auth = f.auth && f.auth.stringValue;
      if (!endpoint || !p256dh || !auth) continue;
      const teams = (f.teams && f.teams.arrayValue && f.teams.arrayValue.values || [])
        .map((v) => v.stringValue).filter(Boolean);
      out.push({ endpoint, keys: { p256dh, auth }, teams });
    }
    page = j.nextPageToken;
    if (!page) break;
  }
  return out;
}

async function sendAll(subs, payload, onlyTeams) {
  let ok = 0, gone = 0, fail = 0;
  const want = (onlyTeams || []).map(norm).filter(Boolean);
  for (const s of subs) {
    if (want.length) {
      const mine = (s.teams || []).map(norm).filter(Boolean);
      if (mine.length && !mine.some((t) => want.includes(t))) continue;
    }
    try {
      await webpush.sendNotification(s, JSON.stringify(payload), { TTL: 900, urgency: "high" });
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) gone++; else { fail++; console.error("push fail", e.statusCode, String(e.body || e.message).slice(0, 120)); }
    }
  }
  return { ok, gone, fail };
}

/* ---------------- live scores ---------------- */
function ymd(d) { return d.toISOString().slice(0, 10).replace(/-/g, ""); }

async function liveScores(matches) {
  const bySlug = new Map();
  for (const m of matches) {
    if (!m.eslug || !m.eid) continue;
    if (!bySlug.has(m.eslug)) bySlug.set(m.eslug, new Set());
    bySlug.get(m.eslug).add(String(m.eid));
  }
  const now = Date.now();
  const days = [ymd(new Date(now - 864e5)), ymd(new Date(now)), ymd(new Date(now + 864e5))];
  const out = new Map();
  for (const [slug, ids] of bySlug) {
    for (const d of days) {
      let j;
      try { j = await jget(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${d}`); }
      catch (e) { continue; }
      for (const ev of j.events || []) {
        const id = String(ev.id);
        if (!ids.has(id)) continue;
        const comp = (ev.competitions || [])[0] || {};
        const cs = comp.competitors || [];
        const home = cs.find((c) => c.homeAway === "home") || {};
        const away = cs.find((c) => c.homeAway === "away") || {};
        out.set(id, {
          h: parseInt(home.score, 10) || 0,
          a: parseInt(away.score, 10) || 0,
          state: (comp.status && comp.status.type && comp.status.type.state) || "pre",
          detail: (comp.status && comp.status.type && comp.status.type.detail) || "",
          homeName: (home.team && (home.team.displayName || home.team.name)) || "",
          awayName: (away.team && (away.team.displayName || away.team.name)) || ""
        });
      }
    }
  }
  return out;
}

/* ---------------- main ---------------- */
async function main() {
  const sched = JSON.parse(await readFile(SCHEDULE, "utf8"));
  let state = { matches: {} };
  try { state = JSON.parse(await readFile(STATE, "utf8")); } catch (e) { state = { matches: {} }; }
  state.matches = state.matches || {};

  const now = Date.now();
  const all = [];
  for (const list of Object.values(sched.competitions || {})) {
    for (const m of list || []) all.push(m);
  }
  const live = all.filter((m) => {
    const t = new Date(m.time).getTime();
    if (isNaN(t)) return false;
    return !m.ended && now >= t - 15 * 6e4 && now <= t + 210 * 6e4;
  });

  console.log(`مباريات في النافذة: ${live.length}`);
  if (!live.length) { await writeFile(STATE, JSON.stringify(state, null, 0), "utf8"); return; }

  const scores = await liveScores(live);
  const subs = await loadSubs();
  console.log(`اشتراكات: ${subs.length} · نتايج جاية: ${scores.size}`);

  let goals = 0;
  for (const m of live) {
    const id = String(m.eid);
    const s = scores.get(id);
    if (!s || s.state === "pre") continue;
    const prev = state.matches[id];
    if (!prev) { state.matches[id] = { h: s.h, a: s.a }; continue; } // أول مرة: نسجّل من غير إشعار
    const dh = s.h - prev.h, da = s.a - prev.a;
    if (dh <= 0 && da <= 0) continue;

    const homeAr = m.home, awayAr = m.away;
    const teamsScored = [];
    if (dh > 0) teamsScored.push(homeAr);
    if (da > 0) teamsScored.push(awayAr);

    for (const team of teamsScored) {
      const payload = {
        title: "هدف! " + team,
        body: `${homeAr} ${s.h} - ${s.a} ${awayAr}`,
        tag: `goal-${id}-${s.h}-${s.a}`,
        url: "/"
      };
      if (TEST) { console.log("TEST payload:", JSON.stringify(payload)); continue; }
      const r = await sendAll(subs, payload, [homeAr, awayAr]);
      console.log(`هدف ${team} (${homeAr} ${s.h}-${s.a} ${awayAr}) → ok=${r.ok} gone=${r.gone} fail=${r.fail}`);
      goals++;
    }
    state.matches[id] = { h: s.h, a: s.a };
  }

  // نظّف الحالة القديمة (أكتر من ٣ أيام)
  for (const k of Object.keys(state.matches)) {
    const m = all.find((x) => String(x.eid) === k);
    if (m && Date.now() - new Date(m.time).getTime() > 3 * 864e5) delete state.matches[k];
  }
  state.updated = new Date().toISOString();
  await writeFile(STATE, JSON.stringify(state, null, 0), "utf8");
  console.log(`أهداف جديدة اتبعتت: ${goals}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
