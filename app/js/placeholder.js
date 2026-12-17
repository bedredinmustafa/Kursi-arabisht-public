/**
 * Kursi Arabisht — Zëvendësues grafik tematik kur mungon ilustrimi PNG
 * ---------------------------------------------------------------------------
 * Përdor ngjyrat e temës (ar antik + blu prusian / pergamenë e ngrohtë)
 * pa asnjë tekst brenda ilustrimit.
 */

const MOTIFS = {
  libri: `<path d="M58 84c14-8 30-8 42 0v42c-12-7-28-7-42 0V84Zm84 0c-14-8-30-8-42 0v42c12-7 28-7 42 0V84Z" fill="var(--ph-fill)" stroke="var(--ph-gold)" stroke-width="2.2" stroke-linejoin="round"/><path d="M100 84v44m0-40c5 16 2 30 6 42" stroke="var(--ph-gold)" stroke-width="2" stroke-linecap="round"/>`,
  klasa: `<path d="M62 126l38-58 38 58H62Z" fill="var(--ph-fill)" stroke="var(--ph-gold)" stroke-width="2.2" stroke-linejoin="round"/><circle cx="100" cy="108" r="10" fill="none" stroke="var(--ph-gold)" stroke-width="2"/>`,
  shprehje: `<path d="M114 70a28 28 0 1 0 22 44 22 22 0 1 1-22-44Z" fill="var(--ph-fill)" stroke="var(--ph-gold)" stroke-width="2.2" stroke-linejoin="round"/><path d="M126 78l2.5 5 5.5.8-4 3.8 1 5.4-5-2.6-5 2.6 1-5.4-4-3.8 5.5-.8 2.5-5Z" fill="var(--ph-gold)"/>`,
  folje: `<path d="M70 100a30 30 0 0 1 52-20m8 20a30 30 0 0 1-52 20" fill="none" stroke="var(--ph-gold)" stroke-width="2.4" stroke-linecap="round"/><path d="M116 74l8 7-10 3M84 126l-8-7 10-3" fill="none" stroke="var(--ph-gold)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="100" cy="100" r="8" fill="var(--ph-fill)" stroke="var(--ph-gold)" stroke-width="2"/>`,
  default: `<path d="M100 66l9 22 23 2-18 15 6 23-20-12-20 12 6-23-18-15 23-2 9-22Z" fill="var(--ph-fill)" stroke="var(--ph-gold)" stroke-width="2" stroke-linejoin="round"/>`,
};

function selectMotif(kategoria) {
  const k = String(kategoria ?? "").toLowerCase();
  if (k.includes("libr") || k.includes("studim")) return MOTIFS.libri;
  if (k.includes("klas") || k.includes("shtëpi") || k.includes("orend")) return MOTIFS.klasa;
  if (k.includes("shpreh") || k.includes("përshënd") || k.includes("lamtumir")) return MOTIFS.shprehje;
  if (k.includes("folje")) return MOTIFS.folje;
  return MOTIFS.default;
}

export function renderPlaceholderSvg(kategoria, size = 200) {
  const motif = selectMotif(kategoria);
  return `
    <svg class="illustration-placeholder" width="${size}" height="${size}" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="phGlow" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stop-color="var(--ph-glow)" stop-opacity="0.32" />
          <stop offset="70%" stop-color="var(--ph-glow)" stop-opacity="0.06" />
          <stop offset="100%" stop-color="var(--ph-glow)" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="86" fill="url(#phGlow)" />
      <circle cx="100" cy="100" r="68" fill="none" stroke="var(--ph-gold)" stroke-opacity="0.38" stroke-width="1.2" stroke-dasharray="4 5" />
      <circle cx="100" cy="100" r="58" fill="var(--ph-medallion)" stroke="var(--ph-gold)" stroke-opacity="0.55" stroke-width="1.4" />
      <path d="M100 32l4 8-4 4-4-4 4-8Zm0 136l4-8-4-4-4 4 4 8ZM32 100l8-4 4 4-4 4-8-4Zm136 0l-8-4-4 4 4 4 8-4Z" fill="var(--ph-gold)" fill-opacity="0.55"/>
      ${motif}
    </svg>
  `;
}
