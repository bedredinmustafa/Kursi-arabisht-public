# Kursi Arabisht — Research Report & Feature Roadmap

**Benchmarking:** Anki / AnkiDroid · WaniKani · Drops · Memrise · Quizlet · AlifBee · Kaleela · Busuu Arabic  
**Goal:** Identify the highest-impact design, UI, audio, and testing best practices we can adopt into **Kursi Arabisht** while keeping its calm **Deep Slate-Navy / Warm Parchment** aesthetic, strict **Albanian & Arabic** language rule, weekly Google Sheet + Drive workflow, and **$0 free-tier** Supabase + Netlify architecture.

> Everything recommended below is **original design/implementation** (zero Anki code), requires **no changes to your Google Sheet columns**, and fits comfortably within **$0/month** free tiers.

---

## 1. Benchmark Comparison: What to Borrow & What to Avoid

| App | Best Ideas to Adopt for *Kursi Arabisht* | Pitfalls to Avoid |
| --- | --- | --- |
| **WaniKani** | • **Named Mastery Stages** (*E re → Në mësim → E njohur → E zotëruar → E rrënjosur*)<br>• **Wrap-Up button** (*Përfundo me 5*) to end long sessions cleanly<br>• **Review Forecast** (`+12 nesër`, `+24 këtë javë`)<br>• **Extra Study** (*Gabimet e fundit*, *Fjalët e zotëruara*) with zero SRS penalty<br>• **Guided mini-lessons** (5–8 new words introduced gently before SRS testing) | • No native Undo button (causes frustration on accidental taps)<br>• Scary "review avalanches" after missing a few days — always cap sessions & offer a calm *Pushim* (Pause) toggle |
| **Anki / AnkiDroid** | • **Instant 1-tap Undo** (*Zhbëj* / `Z` key)<br>• **Leech / Hard Words tracking** (*Fjalët e vështira* when missed ≥ 4 times)<br>• **Non-destructive Cram / Pre-Exam Mode** (*Përsëritje e lirë* without messing up SRS dates)<br>• **Editorial Activity Heatmap** (12-week calendar grid in gold/parchment tones)<br>• **Instant Searchable Dictionary / Card Browser** (*Fjalori*)<br>• **Sibling burying** (when adding `Shqip → Arabisht`, don't show both directions on the same day) | • Cluttered 50-setting menus<br>• Showing raw intervals (`1d`, `2.3m`) on buttons by default (makes learners game the algorithm instead of answering honestly — keep optional!) |
| **Drops (Arabic)** | • **Visual-first association** pairing our painterly PNGs with crisp audio<br>• **Thumb-zone mobile ergonomics** (keep primary actions in lower 40% of screen)<br>• **Optional 5-minute sprint** framing for busy days | • Forcing weird icons onto abstract words *(we already solved this with our centered large-text cards!)*<br>• Locking users out after 5 minutes |
| **Memrise (Arabic)** | • **Listening-First Mode** (*Dëgjim* — hear Arabic audio without seeing text)<br>• **1-tap "Mark as Difficult" / Star** + **"Already Know This"** (*E di tashmë*) skip for learners who already know a word | • Relying *only* on multiple-choice (trains passive recognition, not active recall)<br>• Strict Arabic keyboard typing on phones (hamza/diacritic typos frustrate learners) |
| **Quizlet** | • **Calm Matching Grid** (*Lidh çiftet* — 5–6 tap-to-match pairs)<br>• **Starred-only study filter** (*Vetëm të ruajturat*) | • Stressful ticking countdown clocks and arcade sound buzzers<br>• Replacing true SRS with plain Know/Still Learning sorting |
| **AlifBee & Kaleela** | • **Tashkeel (vowel marks) toggle** (beginner vocalized → real-world unvoweled Arabic)<br>• **Progressive transliteration (`Leximi`) fade-out** so students stop leaning on Latin script<br>• **Dedicated Singular ↔ Broken Plural drills** (huge win for our 31 `(ج: ...)` words!) | • Rigid lesson locking (students in a live weekly class need free access to any *Ligjërata* / *Njësia*) |

---

## 2. Deep Dive: Audio / Read-Aloud Architecture (Best Quality at $0/month)

### Why NOT to rely on the browser's built-in Web Speech API (`speechSynthesis`)
- **iOS Safari & Android Chrome** have inconsistent Arabic voices, frequently fail silently on first tap, or sound robotic and mispronounce Arabic short vowels (*tashkeel*).
- **Desktop Firefox** often has **zero** Arabic voices installed.

### Recommended Architecture: Pre-Generated Neural Arabic MP3s in Supabase Storage (`audio/001.mp3`)
Works **identically** to our PNG illustration sync! When `sync-fjalori` runs every 6 hours, it hashes each word's `Arabisht` column and synthesizes an MP3 **only for new or edited words**, storing it permanently in a public Supabase Storage bucket (`audio`).

| Provider | Free Tier | Arabic MSA & *Tashkeel* Quality | Recommendation |
| --- | --- | --- | --- |
| **Microsoft Azure Neural TTS** (`ar-SA-HamedNeural` / `ar-SA-ZariyahNeural`) | **500,000 chars/month forever free** | **Best-in-class** for formal MSA + respects explicit *tashkeel* + supports SSML `<break>` pauses | **Top Choice (Production)** |
| **Google Cloud TTS** (`ar-XA` WaveNet / Neural2) | 1M–4M chars/month free | Good, though occasionally guesses vowels on isolated words | Solid backup (already have Google Cloud project) |
| **ElevenLabs** | 10k credits/mo (non-commercial) | Natural speech, weak on isolated vocalized words | Not recommended for single-word drills |

**Why this stays $0 forever:**
- All **236 current words** = ~5,000 characters total (**1%** of one month of Azure's free tier). Even at 1,000 words, weekly updates use < 1,000 chars/week.
- Storage: 1,000 words at 48–64 kbps mono MP3 ≈ **~15 MB** (only **1.5%** of Supabase's 1 GB free storage).
- Bandwidth: 5 GB free CDN egress ≈ **330,000 audio plays/month**, plus browser caching makes repeat plays cost **0 bytes**.

### Smart Audio Handling for Multi-Part Words & UX
- **Clean SSML pauses** automatically added during sync so TTS never reads `ج` awkwardly:
  - `حاسوب (ج: حواسيب)` → speaks singular → `550ms` natural pause → speaks plural.
  - `السلام عليكم / وعليكم السلام` → speaks greeting → `600ms` pause → speaks reply.
- **Normal (`1.0×`) + Slow (`0.75×`) buttons using ONE audio file:** Uses native `audio.playbackRate = 0.75` with `preservesPitch = true` (zero extra storage cost!).
- **Auto-play toggle** in the header (easy to mute in quiet rooms) + tap the Arabic word or press `R` to replay.
- **Hands-Free Listening Loop (*Lexim automatik*):** Plays a whole *Ligjërata* hands-free (Arabic → 2s pause → shows Albanian → next word) for walking or commuting.

---

## 3. Recommended Testing & Quiz Modes

All modes filter cleanly by **`Njësia`**, **`Ligjërata`**, **`Kategoria`**, **`Të ruajturat`**, or **`Fjalët e vështira`**:

1. **Përsëritje SRS (Core Flashcards — Upgrade):**
   - Add **Direction switch** (`Arabisht → Shqip` / `Shqip → Arabisht`, with sibling spacing so both directions don't spoil each other on the same day).
   - Add **1-tap Undo (`Zhbëj`)** and **Wrap-Up (`Përfundo me 5`)** so sessions never feel punishing.
   - Add **Star (`★`)** to bookmark tricky words for pre-class review.
2. **Kuiz me Zgjedhje (Smart 4-Option Multiple Choice):**
   - Picks 3 wrong answers from the **same `Kategoria`** (or same `Njësia`) and matches word vs. phrase length, so students genuinely test recall rather than guessing by length.
3. **Kuiz Dëgjimi (Listening Quiz — Audio → Illustration + Shqip):**
   - Plays Arabic audio (with `0.75×` slow button), hides the Arabic text, and shows 4 illustrated/Albanian choices. Reveals the Arabic script + `Leximi` right after answering!
4. **Lidh Çiftet (Calm Matching Grid — 5–6 Pairs):**
   - Tap-to-pair two columns (Arabic ↔ Albanian or Illustration). Tapping any Arabic tile plays its pronunciation. No stressful ticking timer — soft gold glow on match.
5. **Gjej Shumësin (Arabic Broken-Plural Drill):**
   - Automatically powered by all **31+ entries** containing `(ج: ...)` — shows singular (`حاسوب`) + illustration and asks the learner to pick the correct plural (`حواسيب`) from 4 real Arabic plurals!
6. **Përsëritje e Lirë (Pre-Exam Cram Mode):**
   - Practice any lecture, starred words, or hard words **without** altering your SRS schedule.

---

## 4. Arabic-Specific & UX Quality-of-Life Upgrades

- **Tashkeel (Vowel Marks) Toggle (`تَشْكِيل`):** Client-side toggle (Full vowels / Keep Shadda `ّ` / Unvoweled real-world Arabic) with fixed line-height so the card never jumps.
- **Transliteration (`Leximi`) Toggle:** 3-way option — *Gjithmonë* (always visible), *Prek për ta parë* (blurred until tapped), or *Fshehur* (hidden) — helps learners graduate off Latin transliteration.
- **Instant Searchable Dictionary (`Fjalori` tab):** 0ms client-side search across all 236+ words that forgives Albanian `ë/e`, `ç/c` AND matches Arabic without needing diacritics (`كتاب` finds `كِتَابٌ`). Tap any row to hear audio, see its illustration, or star it.
- **Named Mastery Stages + Per-Lecture Progress Bars:** Replace raw counts with calm editorial mastery bars per *Njësia* / *Ligjërata* (*E re → Në mësim → E njohur → E zotëruar → E rrënjosur*).
- **Calm Retention (Anti-Anxiety Streak):** Weekly rhythm dots (e.g., 4 days/week goal), quiet 12-week gold/parchment heatmap, and automatic **1–2 grace days/week** (*Ditë pushimi*) so missing a busy evening never wipes out motivation.
- **Guided Mini-Lessons (*Mësim i ri*):** Introduce 5 unseen words gently (illustration + audio + meaning) followed by a quick check before they enter SRS reviews.

---

## 5. Suggested Step-by-Step Build Order (Next Sessions)

| Step | Feature Bundle | Effort | Extra Cost |
| --- | --- | --- | --- |
| **Phase 1 — Audio & Polish** | Neural Arabic read-aloud (`001.mp3` auto-synced to Supabase Storage) + `1.0×` / `0.75×` slow buttons + auto-play toggle + **1-tap Undo (`Zhbëj`)** + **Star (`★`)** | Medium | **$0/mo** |
| **Phase 2 — Testing Modes** | **Smart Multiple Choice**, **Listening Quiz** (audio → illustrated cards), **Calm Matching Grid (*Lidh çiftet*)**, and **Pre-Exam Cram Mode** | Medium | **$0/mo** |
| **Phase 3 — Arabic Depth** | **Bidirectional study (`Shqip → Arabisht`)**, **`Leximi` fade/blur toggle**, **Tashkeel toggle**, and **Broken-Plural Drill (*Gjej shumësin*)** | Small–Med | **$0/mo** |
| **Phase 4 — Dictionary & Mastery** | **Instant `Fjalori` Dictionary search**, **Per-Unit Mastery Bars**, **Hard Words Clinic (*Fjalët e vështira*)**, **Wrap-Up button**, and **Review Forecast + Heatmap** | Medium | **$0/mo** |


---

# Part II — Critical Review & Fresh Brainstorm

Two additional agents reviewed Part I against the **actual 236-word dataset** (`fallback-words.json`) and live codebase (`components.js`, `main.js`, `srs.js`, `01_schema_and_rls.sql`):
- **Agent A (Minimalist Product Critic):** Fought against feature bloat and audited hidden data/maintenance traps.
- **Agent B (Learner Experience Brainstormer):** Looked beyond flashcard apps (Duolingo, LingoDeer, Babbel, Pimsleur, Clozemaster, LingQ, Write It! Arabic, Forest) for ideas learners genuinely love.

---

## 6. Critical Real-Data Catches (Why Reviewing Saved Us Time!)

Auditing the real 236 words uncovered **4 traps** that would have caused bugs or extra weekly work if we had built Part I blindly:

1. **83.5% of your current words have NO short vowels (*tashkeel*):**
   - Only ~10 words contain short vowels (`fatha/damma/kasra/sukun`), and the rest are mostly unvoweled (`حاسوب`, `كتاب (ج: كتب)`).
   - **Impact 1:** A **Tashkeel toggle** would appear broken on ~85–90% of cards unless you manually add vowels to every row in Google Sheets. **Verdict: Cut for now.**
   - **Impact 2:** Blindly sending unvoweled words into neural TTS risks mispronunciations (e.g., `كتب` alone can be read *kataba* "he wrote" instead of *kutub* "books"!). **Solution:** Vocalize/spot-check the TTS input text (or use `Leximi` to verify) AND allow optional teacher recordings (`audio/001.mp3`) in Drive to override any word.
2. **Avoid adding a 5th cloud vendor (Microsoft Azure) if possible:**
   - You already have Supabase, Brevo, Google Cloud, and Netlify. Generating MP3s via your existing **Google Cloud** project (or an offline/Gemini batch script) avoids opening yet another billing account.
3. **Only 28 `(ج: ...)` entries exist — while 73 entries (31%) are slash-pairs:**
   - A standalone *Broken-Plural Drill* is too narrow on its own. If we build pattern drills later, combining **Opposites, Gender (`-ة`), Plurals, and Verb Tenses** covers 100+ words instead of 28.
4. **Tiny categories & a hidden bug in `Fillo nga e para`:**
   - 7 of your 25 `Kategoria` values have ≤ 3 words (so any Multiple Choice distractor logic must fall back to same `Njësia` + similar phrase length).
   - Today, clicking **`Fillo nga e para`** (`practice_all`) still overwrites SRS intervals in Supabase — fixing that 5-line check gives us **Non-Destructive Pre-Exam Practice** immediately!

---

## 7. Critic vs. Brainstormer: Keep vs. Wait vs. Cut

| Verdict | Features | Why |
| --- | --- | --- |
| **MUST-BUILD (Lean Core)** | • **Pre-generated Arabic Audio** (`001.mp3`) + `0.75×` slow button (card back) + tap-to-replay + quiet mute toggle<br>• **1-tap Undo (`Zhbëj` / `Z`)** toast after rating<br>• **Non-destructive Pre-Exam Practice** (fix `practice_all`)<br>• **Instant `Fjalori` Search Tab** (forgiving `ë/e`, `ç/c` & unvoweled Arabic — keeps app to just **2 tabs: `Studim` \| `Fjalori`**)<br>• **`Leximi` blur/tap-to-peek toggle** inside a quiet `⚙` popover<br>• **Star (`★`) + Hard Words** (`lapses >= 3`, already tracked in Postgres!) as filter options<br>• **Listening-First Mode (`Dëgjim`)** right inside the existing 2-button card<br>• **Invisible 1 grace day/week** in streak math + gentle daily cap (~25 due cards) | Maximum learning impact while preserving the serene, 2-button (`Përsërit` / `E di`) sanctuary feel. Zero extra nav clutter, zero DB bloat. |
| **MAYBE LATER (Test With Real Families First)** | • **Calm 4-Option Multiple Choice** (great if younger kids want a quiz)<br>• **3-tier Per-Lecture Mastery Bar** inside `Fjalori` / lecture picker<br>• **`Shqip → Arabisht` toggle** (free-practice only — *never* double the SRS database!)<br>• **Calm Matching Grid (*Lidh çiftet*)** — Critic warns it can become "study theater" on tiny phone screens; Brainstormer notes kids/parents enjoy it as a cozy evening change of pace. **Decision for you next time!** | Valuable only if your students or kids actively ask for extra variety. |
| **CUT (Bloat or Bad Fit)** | • **Tashkeel 3-way toggle** (data mismatch)<br>• **Review Forecast (`+24 nesër`) & 12-week Heatmap** (feels like a work inbox)<br>• **Standalone Broken-Plural Drill** (too few words)<br>• **Guided Mini-Lessons** (students already learn words live in your class!)<br>• **"Already Know This" 3rd button** (breaks 2-button simplicity)<br>• **5-Minute Timer, Pause/Vacation button, Sibling Burying** | Adds UI clutter, cognitive friction, or teacher maintenance overhead with little real benefit. |

---

## 8. Fresh Brainstorm: 10 Ideas Learners Love in Other Apps (Tailored to *Kursi Arabisht*)

Ideas inspired by **Duolingo Stories, LingoDeer, Babbel, Pimsleur, LingQ/Readlang, Write It! Arabic, Clozemaster, and Forest** — all requiring **zero Google Sheet changes** and **$0/month**:

1. ***Këtë Javë në Klasë* (Weekly Lecture Spotlight):** Automatically highlights the newest `Ligjërata` (e.g., `Ligjërata 17`) with a calm gold readiness ring (*"9 / 14 fjalë të njohura"*) and 1-tap start — rolls forward automatically whenever you add `018 Ligjërata 18`!
2. ***Ura e Kujtesës* (Albanian–Arabic Memory Bridges):** Your 236 words already contain **30+ natural Albanian cognates** (`صبر/sabër`, `دفتر/defter`, `قلم/kalem`, `سجّادة/sexhade`, `جامع/xhami`, `أقارب/akraba`, `ساعة/sahat`, `مطبخ/mutfak`, `معك حق/ke hak`, plus `عمّ/عمّة` vs `خال/خالة` matching Albanian *Xhaxha/Hallë* vs *Dajë/Teze*!). A quiet gold whisper line on the card back (*`✦ Lidhje me shqipen: "defter"`*) creates instant "aha!" memory hooks.
3. ***Kopshti Familjar* (Shared Household Olive/Pomegranate Branch):** Turns your 6-profile family screen (`Kush po studion sot?`) into something heartfelt — a delicate painterly SVG branch where a gold leaf blooms whenever *any* family member finishes a session, with zero competitive leaderboards or toxic streaks.
4. ***Dëgjo & Përsërit* (Pimsleur-Style Commute Mode):** Hands-free audio loop with a **3-second anticipation pause** (*"Thuaje me zë..."*) before the Arabic voice confirms — lets adults practice aloud while walking, driving, or cooking (works with car Bluetooth via Media Session API).
5. ***Biseda e Shkurtër* (Call-and-Response Mini-Dialogues):** Inspired by Duolingo Stories (their most-loved feature) — calm parchment dialogue bubbles built from greetings & Q&As already in your sheet (`السلام عليكم ↔ وعليكم السلام`, `كيف حالك؟ → بخير الحمد لله`, `مبارك البيت الجديد → بارك الله فيك`).
6. ***Fletorja e Kaligrafisë* (Calm Finger-Tracing Canvas):** Inspired by *Write It! Arabic* — a subtle `✎` icon on the card back opens a minimalist gold/sepia ink tracing pad over a faint `Amiri` guide, with a 1-tap *"Fshih udhëzuesin"* toggle. Kids and visual learners love it.
7. ***Çiftet e Gjalla* (Living Pattern Pairs):** Auto-splits the **73 slash-pairs + 28 plurals** already in your sheet into quick 60-second drills for Opposites (`كبير ↔ صغير`), Gender (`طالب ↔ طالبة`), Plurals (`كتاب ↔ كتب`), and Past→Present verbs (`كتب → يكتب`).
8. ***Fjalë-për-Fjalë* (Tap-to-Decode Multi-Word Phrases):** Inspired by LingQ/Readlang — inside phrases like `مبارك البيت الجديد` or `غرفة الضيوف`, words already in the deck get a subtle dotted gold underline; tap any word to peek its meaning inline.
9. ***Shënimi im* (Personal Mnemonic Note per Card):** A quiet 1-line personal note field on the card back (*"Sajjādah = sexhadeja e gjyshes"*) synced per learner profile.
10. ***Fletushka e Javës* + True Offline PWA (`sw.js`):**
    - **1-tap Printable Lecture Sheet** (`@media print` — 1 clean page per lecture for binders or the fridge).
    - **Shareable "Fjala e Ditës" PNG** (export a painterly card image for your class WhatsApp/Viber group).
    - **Service Worker (`sw.js`)** so the app, illustrations, and played audio work **100% offline** on flights, road trips, or weak mobile signal.

---

## 9. Recommended Starting Menu for Our Next Session

When we pick this back up, you can simply pick **2–3 favorites** from this short list:
1. **Arabic Read-Aloud Audio** (`001.mp3` synced to Supabase Storage + `0.75×` slow + quiet mute)
2. **Calm Core Polish** (1-tap Undo `Zhbëj`, non-destructive `Fillo nga e para`, `Leximi` blur toggle, invisible grace-day streak)
3. **Instant `Fjalori` Search Tab** + **Star (`★`) / Hard Words** filter
4. **Weekly Lecture Spotlight (*Këtë javë në klasë*)** + **Albanian Cognate Hooks (*Ura e Kujtesës*)**
5. **Testing / Practice Mode(s):** Listening-First (`Dëgjim`), Smart Multiple Choice, Pimsleur Commute Audio, Mini-Dialogues, or Calligraphy Tracing
6. **Family Touch:** Shared Family Growth Branch (*Kopshti Familjar*) + True Offline PWA (`sw.js`)
