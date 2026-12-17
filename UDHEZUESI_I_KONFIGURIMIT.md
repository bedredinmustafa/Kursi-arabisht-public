# Udhëzuesi i Konfigurimit — Kursi Arabisht (Hap pas Hapi)

Ky udhëzues është shkruar në gjuhë të thjeshtë, hap pas hapi, **pa pasur nevojë për njohuri programimi**. Pasi ta kryeni këtë konfigurim **një herë të vetme (~25 minuta)**, nuk do t'ju duhet ta prekni më kodin: çdo javë mjafton të shtoni fjalë të reja në Google Sheets dhe ilustrime (`004.png`, `005.png`...) në Google Drive, dhe aplikacioni përditësohet vetë.

---

## Përmbledhje e Kostove

| Shërbimi | Kostoja | Çfarë mbulon plani falas |
| --- | --- | --- |
| **Netlify** (faqja e uebit) | **0 €/muaj** | Adresë falas `emri-juaj.netlify.app`, HTTPS automatik, 100 GB trafik/muaj. |
| **Supabase** (llogaritë, baza e të dhënave, fotot) | **0 €/muaj** | 500 MB bazë të dhënash, 1 GB hapësirë për ilustrime (~3,000 foto PNG), deri 50,000 përdorues. *Shënim:* Projektet falas ndalen pas 7 ditësh pa asnjë aktivitet, por sinkronizimi ynë automatik çdo 6 orë e mban projektin aktiv. |
| **Google Cloud API Key** (për leximin e Drive) | **0 €/muaj** | Kuotë falas shumë më e madhe se nevojat e sinkronizimit. |
| **Custom SMTP (Gmail App Password ose Brevo)** | **0 €/muaj** | Gmail: ~500 email/ditë falas. Brevo: 300 email/ditë falas. |
| **Domen personal** *(opsional)* | **~10–15 €/vit** | Vetëm nëse dëshironi adresë tuajën si `kursiarabisht.com` dhe email si `noreply@kursiarabisht.com`. Nuk është i detyrueshëm. |

---

## Hapi 1: Krijo bazën e të dhënave dhe sigurinë në Supabase (~7 minuta)

1. Hapni [supabase.com](https://supabase.com), klikoni **Start your project** dhe krijoni një llogari falas (p.sh. me Google).
2. Klikoni **New project**:
   - **Name:** `kursi-arabisht`
   - **Database Password:** vendosni një fjalëkalim të fortë dhe ruajeni në një vend të sigurt.
   - **Region:** zgjidhni rajonin më të afërt (p.sh. **Central EU — Frankfurt**).
   - Klikoni **Create new project** dhe prisni ~2 minuta derisa projekti të jetë gati.
3. **Krijoni tabelat, rregullat e sigurisë (RLS) dhe kodin e klasës:**
   - Në menynë majtas klikoni **SQL Editor** → **New query**.
   - Hapni skedarin `supabase/01_schema_and_rls.sql` nga ky projekt dhe kopjoni të gjithë përmbajtjen.
   - **E RËNDËSISHME:** Te rreshti 22, zëvendësoni `'VENDOS_KODIN_E_KLASES'` me **kodin e klasës** që dëshironi t'u jepni nxënësve (p.sh. `'KODI-JUAJ-2026'`).
   - Ngjiteni (Paste) në SQL Editor dhe klikoni **Run**. Duhet të shfaqet `Success`.
4. **Ngarkoni 236 fjalët fillestare:**
   - Klikoni sërish **New query** në SQL Editor.
   - Kopjoni gjithë përmbajtjen e skedarit `supabase/02_seed_words.sql`, ngjiteni dhe klikoni **Run**.
5. **Aktivizoni kontrollin e Kodit të Klasës gjatë regjistrimit:**
   - Në menynë majtas shkoni te **Authentication** → **Hooks**.
   - Gjeni **Before User Created** (ose klikoni **Add hook** → **Before User Created**).
   - Zgjidhni **Postgres function** → schema `public` → funksioni `validate_class_code_hook`.
   - Klikoni **Save** / **Enable**.
   - *Çfarë bën kjo?* Askush nuk mund të krijojë llogari nëse nuk shkruan saktë kodin e klasës — as edhe nëse provon ta anashkalojë formularin nga shfletuesi.
6. **Sigurohuni që konfirmimi i emailit të jetë aktiv:**
   - Shkoni te **Authentication** → **Providers** → **Email**.
   - Sigurohuni që **Enable Email provider** dhe **Confirm email** të jenë të dyja të ndezura (**ON**), pastaj klikoni **Save**.

---

## Hapi 2: Vendos Custom SMTP dhe Email-et në Shqip (~5 minuta)

Kjo siguron që nxënësit të marrin emailin e konfirmimit dhe të rivendosjes së fjalëkalimit në **gjuhën shqipe**, pa kufizimin prej 2 email-esh në orë të Supabase.

### Opsioni A (Rekomanduar për fillim — Më i lehti): Gmail me "App Password" (0 €)

1. Hyni në llogarinë tuaj të Google te [myaccount.google.com/security](https://myaccount.google.com/security).
2. Sigurohuni që **2-Step Verification** (Verifikimi me 2 hapa) të jetë i aktivizuar.
3. Në shiritin e kërkimit lart te Google Account kërkoni **App passwords** (ose hapni [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)).
4. Shkruani emrin `Kursi Arabisht` dhe klikoni **Create**.
5. Google do t'ju shfaqë një **fjalëkalim 16-shkronjësh** (p.sh. `abcd efgh ijkl mnop`). Kopjojeni pa hapësira.
6. Kthehuni në **Supabase** → **Project Settings** (rrota e dhëmbëzuar majtas poshtë) → **Authentication** (ose **Authentication → SMTP Settings**).
7. Ndizni **Enable Custom SMTP** dhe plotësoni:
   - **Sender email:** adresa juaj e Gmail (p.sh. `emrijuaj@gmail.com`)
   - **Sender name:** `Kursi Arabisht`
   - **Host:** `smtp.gmail.com`
   - **Port number:** `465`
   - **Username:** adresa juaj e Gmail (p.sh. `emrijuaj@gmail.com`)
   - **Password:** fjalëkalimi 16-shkronjësh (App Password) që kopjuat më sipër
   - **Minimum interval per user:** `60` sekonda
8. Klikoni **Save**.

### Opsioni B (Për zgjerim ose kur të keni domen personal): Brevo (0 € — 300 email/ditë)

*Mund të kaloni te Brevo kurdo më vonë brenda 2 minutash, pa ndryshuar asnjë rresht kodi.*

1. Krijoni një llogari falas te [brevo.com](https://www.brevo.com).
2. Te Brevo shkoni te **Senders, Domains & Dedicated IPs** dhe verifikoni domenin tuaj (ose emailin tuaj).
3. Shkoni te **SMTP & API** → **SMTP** → klikoni **Generate a new SMTP key**.
4. Në **Supabase** → **Enable Custom SMTP** vendosni:
   - **Sender email:** `noreply@domeni-juaj.com` (ose emaili i verifikuar në Brevo)
   - **Sender name:** `Kursi Arabisht`
   - **Host:** `smtp-relay.brevo.com`
   - **Port number:** `587`
   - **Username:** emaili juaj i login-it në Brevo (ose SMTP Login që shfaq Brevo)
   - **Password:** çelësi SMTP që gjeneruat te Brevo
5. Klikoni **Save**.

### Vendosni tekstet e email-eve në gjuhën shqipe (E DETYRUESHME)

1. Në Supabase shkoni te **Authentication** → **Email Templates**.
2. Për secilin nga 3 shabllonet më poshtë, ndryshoni **Subject** (Subjektin) dhe kopjoni kodin HTML nga dosja `supabase/templates/`:
   - **Confirm signup:**
     - **Subject:** `Konfirmo llogarinë tënde — Kursi Arabisht`
     - **Message Body:** kopjoni përmbajtjen e `supabase/templates/confirm-signup.html`
   - **Reset password:**
     - **Subject:** `Rivendos fjalëkalimin — Kursi Arabisht`
     - **Message Body:** kopjoni përmbajtjen e `supabase/templates/reset-password.html`
   - **Change email address:**
     - **Subject:** `Konfirmo adresën e re të emailit — Kursi Arabisht`
     - **Message Body:** kopjoni përmbajtjen e `supabase/templates/change-email.html`
3. Klikoni **Save** pas secilit shabllon.

---

## Hapi 3: Aktivizo Sinkronizimin Automatik (Google Sheet + Drive Ilustrime) (~8 minuta)

Ky hap bën që çdo 6 orë Supabase të lexojë vetë fjalët e reja nga tabi **Fjalori** dhe të kopjojë çdo foto të re (`001.png`, `002.png`...) nga dosja **Fjalori Illustrations** në depon e aplikacionit (pa lidhje direkte me Drive).

### 3.1. Merrni një çelës falas Google API Key (vetëm lexim për Drive)

1. Hapni [console.cloud.google.com](https://console.cloud.google.com) dhe hyni me llogarinë tuaj të Google.
2. Lart klikoni selektorin e projekteve → **New Project** → emërtojeni `Kursi Arabisht Sync` → **Create**.
3. Pasi të zgjidhet projekti, shkoni majtas te **APIs & Services** → **Library**.
4. Kërkoni **Google Drive API**, klikojeni dhe shtypni **Enable**.
5. Shkoni te **APIs & Services** → **Credentials** → **+ Create Credentials** → **API key**.
6. Kopjoni çelësin që shfaqet (p.sh. `AIzaSy...`).
7. *(Rekomanduar për siguri)* Klikoni emrin e çelësit → te **API restrictions** zgjidhni **Restrict key** → shënoni vetëm **Google Drive API** → **Save**.

### 3.2. Publikoni funksionin `sync-fjalori` në Supabase

1. Në Supabase, në menynë majtas klikoni **Edge Functions**.
2. Klikoni **Deploy a new function** → **Via Editor** (në shfletues, pa terminal!).
3. Emërtojeni funksionin saktësisht: `sync-fjalori`.
4. Fshini kodin shembull në editor dhe kopjoni-ngjitni të gjithë përmbajtjen e skedarit `supabase/functions/sync-fjalori/index.ts`.
5. Klikoni **Deploy function**.
6. Shkoni te **Edge Functions** → **Secrets** dhe shtoni këto 2 sekrete:
   - `SYNC_SECRET` → shpikni një fjalëkalim të gjatë të rastësishëm (p.sh. `kursi-sync-849201-arabisht`) dhe ruajeni.
   - `GOOGLE_API_KEY` → çelësi `AIzaSy...` që morët në hapin 3.1.
   - Vendosni `GOOGLE_SHEET_ID` dhe `GOOGLE_DRIVE_FOLDER_IDS` në Supabase Edge Function Secrets (ID-të e fletës tuaj Google Sheets dhe dosjes tuaj Google Drive).
7. **Testoni sinkronizimin e parë:**
   - Hapni funksionin `sync-fjalori` → tab-i **Test** (ose **Invoke**).
   - Te **Headers** shtoni: `x-sync-secret` me vlerën e `SYNC_SECRET`.
   - Klikoni **Send Request**. Duhet të kthejë `"ok": true`, `"words_synced": 236`, `"images_copied": 3`!

### 3.3. Aktivizoni orarin automatik (çdo 6 orë)

1. Në Supabase, shikoni URL-në e projektit tuaj (te **Project Settings** → **API** → **Project URL**, p.sh. `https://abcdefghijklmno.supabase.co`). Kodi `abcdefghijklmno` është **PROJECT_REF** juaj.
2. Hapni **SQL Editor** → **New query**.
3. Kopjoni përmbajtjen e `supabase/03_sync_schedule.sql`.
4. Zëvendësoni:
   - `PROJECT_REF_I_JUAJ` me kodin tuaj të projektit Supabase
   - `FJALEKALIMI_I_SYNC` me të njëjtin `SYNC_SECRET` që vendosët në hapin 3.2
5. Klikoni **Run**. Tani sinkronizimi punon automatikisht çdo 6 orë!

---

## Hapi 4: Publiko Aplikacionin Falas në Netlify (~3 minuta)

1. Në Supabase shkoni te **Project Settings** → **API** dhe kopjoni dy vlera:
   - **Project URL** (p.sh. `https://abcdefghijklmno.supabase.co`)
   - **anon public** key (çelësi i gjatë që fillon me `eyJ...`)
2. Hapni skedarin `app/config.js` në kompjuterin tuaj (me TextEdit ose çdo editor teksti) dhe vendosni ato dy vlera brenda thonjëzave:
   ```js
   SUPABASE_URL: "https://abcdefghijklmno.supabase.co",
   SUPABASE_ANON_KEY: "eyJ...",
   ```
   Ruajeni skedarin.
3. Krijoni një llogari falas në [app.netlify.com](https://app.netlify.com).
4. Hapni [app.netlify.com/drop](https://app.netlify.com/drop) (ose te paneli i Netlify klikoni **Add new site** → **Deploy manually**).
5. **Tërhiqni dhe lëshoni (Drag & Drop)** vetëm dosjen **`app`** brenda kutisë në Netlify.
6. Brenda ~10 sekondash faqja juaj do të jetë live! *(Te **Site configuration → Change site name** mund ta ndryshoni emrin në p.sh. `kursi-arabisht.netlify.app`.)*
7. **Hapi i fundit shumë i rëndësishëm (lidhja e adresës për email-et):**
   - Kopjoni adresën tuaj të Netlify (p.sh. `https://kursi-arabisht.netlify.app`).
   - Kthehuni në **Supabase** → **Authentication** → **URL Configuration**.
   - Te **Site URL** vendosni `https://kursi-arabisht.netlify.app`.
   - Te **Redirect URLs** klikoni **Add URL** dhe shtoni `https://kursi-arabisht.netlify.app/**`.
   - Klikoni **Save**.

**Urime! Aplikacioni është plotësisht gati për nxënësit tuaj.** 🎉

---

## Puna e Përjavshme & Ndryshimi i Kodit të Klasës

### Shtimi i fjalëve dhe ilustrimeve çdo javë
- Shtoni rreshta të rinj në tabin **Fjalori** të Google Sheet duke u dhënë gjithmonë një **ID të re unike** (mos ndryshoni ID-të e fjalëve ekzistuese, sepse ato lidhin fjalën me progresin dhe foton).
- Ngarkoni fotot PNG pa sfond në dosjen **Fjalori Illustrations** me emrin sipas ID-së (`004.png`, `005.png`, ..., `237.png`).
- **Kaq!** Brenda 6 orësh fjalët dhe fotot shfaqen automatikisht në aplikacion, pa pasur nevojë ta ri-ngarkoni faqen në Netlify.

### Si ta ndryshoni kodin e klasës më vonë (p.sh. për një grup të ri)
Hapni **Supabase** → **SQL Editor** → **New query**, ekzekutoni këtë rresht me kodin e ri dhe klikoni **Run**:

```sql
UPDATE private_config.app_settings
SET value = 'KODI_I_RI_KETU', updated_at = now()
WHERE key = 'class_code';
```

Nxënësit ekzistues vazhdojnë të hyjnë normalisht; kodi i ri vlen vetëm për regjistrimet e reja.
