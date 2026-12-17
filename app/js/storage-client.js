/**
 * Kursi Arabisht — Shtresa e të Dhënave (Supabase + Cache Lokal + Modaliteti Provë)
 */

import { formatIllustrationName } from "./sync-parser.js";
import { formatLocalDateKey } from "./srs.js";
import { translateAuthError } from "./i18n-sq.js";

const WORDS_CACHE_KEY = "kursi_arabisht_words_cache_v5";
const AUDIO_ASSET_VERSION = "6";
const DEMO_STORE_KEY = "kursi_arabisht_demo_store_v2";
const PENDING_SYNC_PREFIX = "kursi_arabisht_pending_sync_v1_";
const DEMO_LOCAL_IMAGES = new Set([1, 2, 3]);

function readPendingQueue(profileId) {
  if (!profileId || typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${PENDING_SYNC_PREFIX}${profileId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePendingQueue(profileId, queue) {
  if (!profileId || typeof localStorage === "undefined") return;
  try {
    if (!queue || queue.length === 0) {
      localStorage.removeItem(`${PENDING_SYNC_PREFIX}${profileId}`);
    } else {
      localStorage.setItem(`${PENDING_SYNC_PREFIX}${profileId}`, JSON.stringify(queue));
    }
  } catch {
    // ignore
  }
}

function isNetworkFailure(err) {
  const msg = String(err?.message ?? err ?? "").toLowerCase();
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return (
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("internet") ||
    msg.includes("load failed") ||
    msg.includes("offline")
  );
}

export const PROFILE_COLORS = [
  { id: "gold", hex: "#D0AD6B", label: "Ar antik" },
  { id: "teal", hex: "#2A7A7B", label: "Bregdetar" },
  { id: "terracotta", hex: "#C25943", label: "Terakotë" },
  { id: "indigo", hex: "#5B6FA8", label: "Indigo" },
  { id: "olive", hex: "#6F8A5B", label: "Ulliri" },
  { id: "plum", hex: "#8B5E83", label: "Kumbull" },
];

export function getConfig() {
  const cfg = window.KURSI_CONFIG || {};
  return {
    supabaseUrl: String(cfg.SUPABASE_URL || "").trim().replace(/\/+$/, ""),
    supabaseAnonKey: String(cfg.SUPABASE_ANON_KEY || "").trim(),
    newCardsPerSession: Number(cfg.NEW_CARDS_PER_SESSION) || 15,
    maxProfilesPerAccount: Number(cfg.MAX_PROFILES_PER_ACCOUNT) || 6,
  };
}

export function isSupabaseConfigured() {
  const { supabaseUrl, supabaseAnonKey } = getConfig();
  return Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith("https://"));
}

async function fetchFallbackWords() {
  const res = await fetch("./data/fallback-words.json", { cache: "no-store" });
  if (!res.ok) throw new Error("Nuk u gjet kopja lokale e fjalorit.");
  return res.json();
}

export async function loadCognatesMap() {
  try {
    const res = await fetch("./data/cognates-sq.json");
    if (!res.ok) return {};
    return await res.json();
  } catch {
    return {};
  }
}

function readCachedWords() {
  try {
    const raw = localStorage.getItem(WORDS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedWords(words) {
  try {
    localStorage.setItem(WORDS_CACHE_KEY, JSON.stringify(words));
  } catch {
    // ignore
  }
}

function formatAudioFilename(wordId) {
  return `${String(wordId).padStart(3, "0")}.mp3`;
}

function attachSupabaseMediaUrls(word, supabaseUrl) {
  let imageUrl = null;
  if (word.image_path) {
    const v = word.image_updated_at ? `?v=${encodeURIComponent(word.image_updated_at)}` : "";
    imageUrl = `${supabaseUrl}/storage/v1/object/public/illustrations/${encodeURIComponent(word.image_path)}${v}`;
  }

  let audioUrl = `./audio/${formatAudioFilename(word.id)}?v=${AUDIO_ASSET_VERSION}`;
  if (word.audio_path) {
    const v = word.audio_updated_at ? `?v=${encodeURIComponent(word.audio_updated_at)}` : "";
    audioUrl = `${supabaseUrl}/storage/v1/object/public/audio/${encodeURIComponent(word.audio_path)}${v}`;
  }

  return { ...word, imageUrl, audioUrl };
}

function attachDemoMediaUrls(word) {
  return {
    ...word,
    imageUrl: DEMO_LOCAL_IMAGES.has(word.id)
      ? `./illustrations/${formatIllustrationName(word.id)}`
      : null,
    audioUrl: `./audio/${formatAudioFilename(word.id)}?v=${AUDIO_ASSET_VERSION}`,
  };
}

function getLast7DateKey() {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return formatLocalDateKey(d);
}

/**
 * Klienti i prodhimit (Supabase).
 */
export function createSupabaseBackend() {
  const { supabaseUrl, supabaseAnonKey } = getConfig();
  if (!window.supabase?.createClient) {
    throw new Error("Libraria Supabase nuk u ngarkua.");
  }

  const client = window.supabase.createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return {
    isDemo: false,

    async getSession() {
      const { data, error } = await client.auth.getSession();
      if (error) throw new Error(translateAuthError(error));
      return data.session;
    },

    onAuthStateChange(callback) {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        callback(event, session);
      });
      return () => data.subscription.unsubscribe();
    },

    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw new Error(translateAuthError(error));
      return data;
    },

    async signUp(email, password, classCode) {
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { class_code: classCode.trim() },
        },
      });
      if (error) throw new Error(translateAuthError(error));
      return data;
    },

    async resendConfirmation(email) {
      const { error } = await client.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw new Error(translateAuthError(error));
    },

    async requestPasswordReset(email) {
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (error) throw new Error(translateAuthError(error));
    },

    async updatePassword(newPassword) {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) throw new Error(translateAuthError(error));
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      if (error) throw new Error(translateAuthError(error));
    },

    async loadWords() {
      try {
        const { data, error } = await client
          .from("words")
          .select(
            "id, ligjerata, njesia, arabisht, leximi, shqip, kategoria, image_path, image_updated_at, audio_path, audio_updated_at"
          )
          .eq("is_active", true)
          .order("id", { ascending: true });

        if (error) throw error;

        if (Array.isArray(data) && data.length > 0) {
          const enriched = data.map((w) => attachSupabaseMediaUrls(w, supabaseUrl));
          writeCachedWords(enriched);
          return { words: enriched, fromFallback: false };
        }
      } catch {
        // Kalo te kopja e fundit e ruajtur
      }

      const cached = readCachedWords();
      if (cached) {
        return { words: cached, fromFallback: true };
      }

      const fallback = await fetchFallbackWords();
      return {
        words: fallback.map((w) => ({
          ...w,
          imageUrl: null,
          audioUrl: `./audio/${formatAudioFilename(w.id)}?v=${AUDIO_ASSET_VERSION}`,
        })),
        fromFallback: true,
      };
    },

    async listProfiles() {
      const { data, error } = await client
        .from("learner_profiles")
        .select("id, display_name, accent_color, created_at")
        .order("created_at", { ascending: true });
      if (error) throw new Error(translateAuthError(error));
      return data ?? [];
    },

    async createProfile(displayName, accentColor) {
      const { data: sessionData } = await client.auth.getSession();
      const accountId = sessionData?.session?.user?.id;
      if (!accountId) throw new Error("Sesioni ka skaduar. Hyr përsëri.");

      const { data, error } = await client
        .from("learner_profiles")
        .insert({
          account_id: accountId,
          display_name: displayName.trim(),
          accent_color: accentColor || PROFILE_COLORS[0].hex,
        })
        .select("id, display_name, accent_color, created_at")
        .single();

      if (error) throw new Error(translateAuthError(error));
      return data;
    },

    async updateProfile(profileId, displayName, accentColor) {
      const { data, error } = await client
        .from("learner_profiles")
        .update({
          display_name: displayName.trim(),
          accent_color: accentColor || PROFILE_COLORS[0].hex,
        })
        .eq("id", profileId)
        .select("id, display_name, accent_color, created_at")
        .single();

      if (error) throw new Error(translateAuthError(error));
      return data;
    },

    async deleteProfile(profileId) {
      const { error } = await client
        .from("learner_profiles")
        .delete()
        .eq("id", profileId);
      if (error) throw new Error(translateAuthError(error));
    },

    async loadAllProfilesSummary() {
      const [progRes, daysRes] = await Promise.all([
        client
          .from("card_progress")
          .select("profile_id, repetitions, interval_days, due_at, last_reviewed_at"),
        client
          .from("study_days")
          .select("profile_id, study_date, reviews_count")
          .gte("study_date", getLast7DateKey()),
      ]);

      const nowMs = Date.now();
      const map = new Map();
      for (const row of progRes.data ?? []) {
        if (!row.last_reviewed_at) continue;
        const entry = map.get(row.profile_id) || { learned: 0, due: 0 };
        if (row.repetitions >= 1) entry.learned++;
        const dueMs = row.due_at ? new Date(row.due_at).getTime() : 0;
        if (row.interval_days === 0 || dueMs <= nowMs) entry.due++;
        map.set(row.profile_id, entry);
      }

      const uniqueDays = new Set();
      let weeklyReviews = 0;
      for (const d of daysRes.data ?? []) {
        uniqueDays.add(d.study_date);
        weeklyReviews += Number(d.reviews_count || 0);
      }

      return {
        byProfile: map,
        familyWeekly: {
          activeDays: uniqueDays.size,
          totalReviews: weeklyReviews,
        },
      };
    },

    async loadProfileData(profileId) {
      const [progRes, daysRes] = await Promise.all([
        client
          .from("card_progress")
          .select(
            "word_id, repetitions, interval_days, stability, lapses, due_at, last_reviewed_at, updated_at, is_starred, personal_note"
          )
          .eq("profile_id", profileId),
        client
          .from("study_days")
          .select("study_date, reviews_count")
          .eq("profile_id", profileId)
          .order("study_date", { ascending: false }),
      ]);

      if (progRes.error) throw new Error(translateAuthError(progRes.error));
      if (daysRes.error) throw new Error(translateAuthError(daysRes.error));

      const progressMap = new Map();
      for (const row of progRes.data ?? []) {
        progressMap.set(row.word_id, row);
      }

      const studyDateKeys = (daysRes.data ?? []).map((r) => r.study_date);
      return { progressMap, studyDateKeys };
    },

    async adjustStudyDay(profileId, studyDateKey, delta) {
      if (!studyDateKey || !delta) return 0;
      const { data, error } = await client.rpc("adjust_study_day_reviews", {
        p_profile_id: profileId,
        p_study_date: studyDateKey,
        p_delta: delta,
      });
      if (!error) return Number(data ?? 0);

      // Fallback në rast se RPC nuk gjendet ende
      const { data: existingDay } = await client
        .from("study_days")
        .select("reviews_count")
        .eq("profile_id", profileId)
        .eq("study_date", studyDateKey)
        .maybeSingle();

      const nextCount = (existingDay?.reviews_count ?? 0) + delta;
      if (nextCount <= 0) {
        await client
          .from("study_days")
          .delete()
          .eq("profile_id", profileId)
          .eq("study_date", studyDateKey);
        return 0;
      }
      await client.from("study_days").upsert(
        {
          profile_id: profileId,
          study_date: studyDateKey,
          reviews_count: nextCount,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "profile_id,study_date" }
      );
      return nextCount;
    },

    getPendingSyncCount(profileId) {
      return readPendingQueue(profileId).length;
    },

    async flushPendingSync(profileId) {
      const queue = readPendingQueue(profileId);
      if (queue.length === 0) return { flushed: 0, remaining: 0 };

      let flushed = 0;
      const remaining = [];
      for (let i = 0; i < queue.length; i++) {
        const op = queue[i];
        try {
          if (op.type === "review") {
            await this.saveCardReview(profileId, op.wordId, op.nextState, op.todayKey, {
              skipQueueOnOffline: true,
            });
          } else if (op.type === "restore") {
            await this.restoreCardProgress(profileId, op.wordId, op.previousRow, op.todayKey, {
              skipQueueOnOffline: true,
            });
          } else if (op.type === "meta") {
            await this.saveCardMeta(profileId, op.wordId, op.existingRow, op.patch, {
              skipQueueOnOffline: true,
            });
          } else if (op.type === "practice_day") {
            await this.recordPracticeSession(profileId, op.todayKey, op.delta, {
              skipQueueOnOffline: true,
            });
          }
          flushed++;
        } catch (err) {
          if (isNetworkFailure(err)) {
            remaining.push(...queue.slice(i));
            break;
          }
          // Gabim jo-rrjeti (p.sh. rresht i fshirë): mos blloko radhën e mbetur
        }
      }

      writePendingQueue(profileId, remaining);
      return { flushed, remaining: remaining.length };
    },

    async recordPracticeSession(profileId, todayKey, delta = 1, { skipQueueOnOffline = false } = {}) {
      try {
        await this.adjustStudyDay(profileId, todayKey, delta);
        return { queued: false };
      } catch (err) {
        if (!skipQueueOnOffline && isNetworkFailure(err)) {
          const q = readPendingQueue(profileId);
          q.push({ type: "practice_day", todayKey, delta, ts: Date.now() });
          writePendingQueue(profileId, q);
          return { queued: true };
        }
        throw new Error(translateAuthError(err));
      }
    },

    async saveCardReview(profileId, wordId, nextState, todayKey, { skipQueueOnOffline = false } = {}) {
      try {
        const { error: progErr } = await client.from("card_progress").upsert(
          {
            profile_id: profileId,
            word_id: wordId,
            repetitions: nextState.repetitions,
            interval_days: nextState.interval_days,
            stability: nextState.stability,
            lapses: nextState.lapses,
            due_at: nextState.due_at,
            last_reviewed_at: nextState.last_reviewed_at,
            updated_at: nextState.updated_at,
            is_starred: Boolean(nextState.is_starred),
            personal_note: nextState.personal_note ?? null,
          },
          { onConflict: "profile_id,word_id" }
        );
        if (progErr) throw progErr;

        await this.adjustStudyDay(profileId, todayKey, 1);
        return { queued: false };
      } catch (err) {
        if (!skipQueueOnOffline && isNetworkFailure(err)) {
          const q = readPendingQueue(profileId);
          q.push({ type: "review", wordId, nextState, todayKey, ts: Date.now() });
          writePendingQueue(profileId, q);
          return { queued: true };
        }
        throw new Error(translateAuthError(err));
      }
    },

    async restoreCardProgress(
      profileId,
      wordId,
      previousRow,
      todayKey = null,
      { skipQueueOnOffline = false } = {}
    ) {
      try {
        if (!previousRow) {
          const { error } = await client
            .from("card_progress")
            .delete()
            .eq("profile_id", profileId)
            .eq("word_id", wordId);
          if (error) throw error;
        } else {
          const { error } = await client.from("card_progress").upsert(
            {
              profile_id: profileId,
              word_id: wordId,
              repetitions: previousRow.repetitions ?? 0,
              interval_days: previousRow.interval_days ?? 0,
              stability: previousRow.stability ?? 1.8,
              lapses: previousRow.lapses ?? 0,
              due_at: previousRow.due_at ?? new Date().toISOString(),
              last_reviewed_at: previousRow.last_reviewed_at ?? null,
              updated_at: new Date().toISOString(),
              is_starred: Boolean(previousRow.is_starred),
              personal_note: previousRow.personal_note ?? null,
            },
            { onConflict: "profile_id,word_id" }
          );
          if (error) throw error;
        }

        if (todayKey) {
          await this.adjustStudyDay(profileId, todayKey, -1);
        }
        return { queued: false };
      } catch (err) {
        if (!skipQueueOnOffline && isNetworkFailure(err)) {
          const q = readPendingQueue(profileId);
          q.push({ type: "restore", wordId, previousRow, todayKey, ts: Date.now() });
          writePendingQueue(profileId, q);
          return { queued: true };
        }
        throw new Error(translateAuthError(err));
      }
    },

    async saveCardMeta(profileId, wordId, existingRow, patch, { skipQueueOnOffline = false } = {}) {
      const row = {
        profile_id: profileId,
        word_id: wordId,
        repetitions: existingRow?.repetitions ?? 0,
        interval_days: existingRow?.interval_days ?? 0,
        stability: existingRow?.stability ?? 1.8,
        lapses: existingRow?.lapses ?? 0,
        due_at: existingRow?.due_at ?? new Date().toISOString(),
        last_reviewed_at: existingRow?.last_reviewed_at ?? null,
        is_starred: patch.is_starred !== undefined ? Boolean(patch.is_starred) : Boolean(existingRow?.is_starred),
        personal_note: patch.personal_note !== undefined ? patch.personal_note : (existingRow?.personal_note ?? null),
        updated_at: new Date().toISOString(),
      };

      try {
        const { error } = await client
          .from("card_progress")
          .upsert(row, { onConflict: "profile_id,word_id" });
        if (error) throw error;
        return row;
      } catch (err) {
        if (!skipQueueOnOffline && isNetworkFailure(err)) {
          const q = readPendingQueue(profileId);
          q.push({ type: "meta", wordId, existingRow, patch, ts: Date.now() });
          writePendingQueue(profileId, q);
          return row;
        }
        throw new Error(translateAuthError(err));
      }
    },
  };
}

/**
 * Klienti lokal i provës (aktivizohet vetëm kur Supabase nuk është konfiguruar ende).
 */
export function createDemoBackend() {
  function readStore() {
    try {
      const raw = localStorage.getItem(DEMO_STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {
      profiles: [
        {
          id: "demo-profile-1",
          display_name: "Nxënësi",
          accent_color: PROFILE_COLORS[0].hex,
          created_at: new Date().toISOString(),
        },
      ],
      progressByProfile: {},
      studyDaysByProfile: {},
      studyDayCountsByProfile: {},
    };
  }

  function ensureDemoDayCounts(store, profileId) {
    if (!store.studyDayCountsByProfile) store.studyDayCountsByProfile = {};
    if (!store.studyDayCountsByProfile[profileId]) {
      const counts = {};
      for (const dk of store.studyDaysByProfile?.[profileId] || []) {
        counts[dk] = 1;
      }
      store.studyDayCountsByProfile[profileId] = counts;
    }
    return store.studyDayCountsByProfile[profileId];
  }

  function adjustDemoDayCount(store, profileId, dayKey, delta) {
    if (!dayKey || !delta) return;
    const counts = ensureDemoDayCounts(store, profileId);
    const next = (Number(counts[dayKey]) || 0) + delta;
    if (next <= 0) {
      delete counts[dayKey];
    } else {
      counts[dayKey] = next;
    }
    store.studyDaysByProfile[profileId] = Object.keys(counts).sort().reverse();
  }

  function writeStore(store) {
    try {
      localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
    } catch {
      // ignore
    }
  }

  return {
    isDemo: true,

    async getSession() {
      return { user: { id: "demo-account", email: "prove@kursiarabisht.local" } };
    },

    onAuthStateChange() {
      return () => {};
    },

    async signOut() {},

    async loadWords() {
      const words = await fetchFallbackWords();
      return { words: words.map(attachDemoMediaUrls), fromFallback: false };
    },

    async listProfiles() {
      return readStore().profiles;
    },

    async createProfile(displayName, accentColor) {
      const store = readStore();
      if (store.profiles.length >= 6) {
        throw new Error("Mund të krijoni maksimumi 6 profile nxënësish për një llogari.");
      }
      const profile = {
        id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        display_name: displayName.trim(),
        accent_color: accentColor || PROFILE_COLORS[0].hex,
        created_at: new Date().toISOString(),
      };
      store.profiles.push(profile);
      writeStore(store);
      return profile;
    },

    async updateProfile(profileId, displayName, accentColor) {
      const store = readStore();
      const target = store.profiles.find((p) => p.id === profileId);
      if (target) {
        target.display_name = displayName.trim();
        target.accent_color = accentColor || target.accent_color;
        writeStore(store);
      }
      return target;
    },

    async deleteProfile(profileId) {
      const store = readStore();
      store.profiles = store.profiles.filter((p) => p.id !== profileId);
      delete store.progressByProfile[profileId];
      delete store.studyDaysByProfile[profileId];
      if (store.studyDayCountsByProfile) delete store.studyDayCountsByProfile[profileId];
      writeStore(store);
    },

    getPendingSyncCount() {
      return 0;
    },

    async flushPendingSync() {
      return { flushed: 0, remaining: 0 };
    },

    async loadAllProfilesSummary() {
      const store = readStore();
      const nowMs = Date.now();
      const map = new Map();
      const uniqueDays = new Set();
      let totalReviews = 0;
      const since = getLast7DateKey();

      for (const p of store.profiles) {
        const rows = Object.values(store.progressByProfile[p.id] || {});
        let learned = 0;
        let due = 0;
        for (const row of rows) {
          if (!row.last_reviewed_at) continue;
          if (row.repetitions >= 1) learned++;
          const dueMs = row.due_at ? new Date(row.due_at).getTime() : 0;
          if (row.interval_days === 0 || dueMs <= nowMs) due++;
        }
        map.set(p.id, { learned, due });

        const counts = ensureDemoDayCounts(store, p.id);
        for (const [dayKey, count] of Object.entries(counts)) {
          if (dayKey >= since && Number(count) > 0) {
            uniqueDays.add(dayKey);
            totalReviews += Number(count);
          }
        }
      }
      return {
        byProfile: map,
        familyWeekly: { activeDays: uniqueDays.size, totalReviews },
      };
    },

    async loadProfileData(profileId) {
      const store = readStore();
      const rawProg = store.progressByProfile[profileId] || {};
      const progressMap = new Map();
      for (const [wid, val] of Object.entries(rawProg)) {
        progressMap.set(Number(wid), val);
      }
      const counts = ensureDemoDayCounts(store, profileId);
      const studyDateKeys = Object.keys(counts)
        .filter((k) => Number(counts[k]) > 0)
        .sort()
        .reverse();
      return { progressMap, studyDateKeys };
    },

    async recordPracticeSession(profileId, todayKey, delta = 1) {
      const store = readStore();
      adjustDemoDayCount(store, profileId, todayKey, delta);
      writeStore(store);
      return { queued: false };
    },

    async saveCardReview(profileId, wordId, nextState, todayKey) {
      const store = readStore();
      if (!store.progressByProfile[profileId]) {
        store.progressByProfile[profileId] = {};
      }
      store.progressByProfile[profileId][String(wordId)] = {
        word_id: wordId,
        ...nextState,
      };
      adjustDemoDayCount(store, profileId, todayKey, 1);
      writeStore(store);
      return { queued: false };
    },

    async restoreCardProgress(profileId, wordId, previousRow, todayKey = null) {
      const store = readStore();
      if (!store.progressByProfile[profileId]) store.progressByProfile[profileId] = {};
      if (!previousRow) {
        delete store.progressByProfile[profileId][String(wordId)];
      } else {
        store.progressByProfile[profileId][String(wordId)] = previousRow;
      }
      if (todayKey) {
        adjustDemoDayCount(store, profileId, todayKey, -1);
      }
      writeStore(store);
      return { queued: false };
    },

    async saveCardMeta(profileId, wordId, existingRow, patch) {
      const store = readStore();
      if (!store.progressByProfile[profileId]) {
        store.progressByProfile[profileId] = {};
      }
      const row = {
        word_id: wordId,
        repetitions: existingRow?.repetitions ?? 0,
        interval_days: existingRow?.interval_days ?? 0,
        stability: existingRow?.stability ?? 1.8,
        lapses: existingRow?.lapses ?? 0,
        due_at: existingRow?.due_at ?? new Date().toISOString(),
        last_reviewed_at: existingRow?.last_reviewed_at ?? null,
        is_starred: patch.is_starred !== undefined ? Boolean(patch.is_starred) : Boolean(existingRow?.is_starred),
        personal_note: patch.personal_note !== undefined ? patch.personal_note : (existingRow?.personal_note ?? null),
        updated_at: new Date().toISOString(),
      };
      store.progressByProfile[profileId][String(wordId)] = row;
      writeStore(store);
      return row;
    },
  };
}
