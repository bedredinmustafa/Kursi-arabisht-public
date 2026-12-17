# Kursi Arabisht — Kartelat

Aplikacion uebi dhe celular me kartela mësimore të ilustruara për shqipfolës që mësojnë gjuhën arabe.

## Struktura e Projektit

- **`app/`** — Aplikacioni i gatshëm për publikim në Netlify (HTML, CSS, JavaScript modular, pa nevojë për build).
- **`supabase/`** — Skedarët SQL (skema, rregullat RLS, fjalori fillestar, orari i sinkronizimit), funksioni `sync-fjalori` dhe shabllonet e email-eve në gjuhën shqipe.
- **`tests/`** — Teste automatike për motorin e përsëritjes me hapësira kohore (`srs.js`), parserin e fjalorit (`sync-parser.js`) dhe tekstet në shqip (`i18n-sq.js`).
- **`UDHEZUESI_I_KONFIGURIMIT.md`** — Udhëzues i plotë hap pas hapi në gjuhën shqipe për konfigurimin falas në Supabase, Custom SMTP (Gmail / Brevo) dhe Netlify.

## Ekzekutimi i Testeve

```bash
node --test tests/*.test.mjs
```
