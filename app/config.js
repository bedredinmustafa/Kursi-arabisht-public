/**
 * KONFIGURIMI I KURSI ARABISHT
 * ---------------------------------------------------------------------------
 * Lidhur automatikisht me projektin tuaj Supabase "kursi-arabisht".
 * Çelësi publik (publishable key) është i sigurt për shfletuesin;
 * e gjithë siguria garantohet nga rregullat RLS dhe hook-u i kodit të klasës.
 */
window.KURSI_CONFIG = {
  SUPABASE_URL: "https://tpbcjbsjhtwzmmpydcao.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_w6OxvKFJKn82F1UivbJK9g_hhLH4_oJ",

  // Numri maksimal i fjalëve të reja për një sesion studimi
  NEW_CARDS_PER_SESSION: 15,

  // Numri maksimal i profileve të nxënësve për një llogari
  MAX_PROFILES_PER_ACCOUNT: 6
};
