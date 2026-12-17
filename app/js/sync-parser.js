/**
 * Kursi Arabisht — Parser i pastër për tabelën "Fjalori" dhe emrat e ilustrimeve.
 * Përdoret si referencë e testueshme (unit tests) e të njëjtës logjikë me sync-fjalori.
 */

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  const clean = String(text ?? "").replace(/^\uFEFF/, "");

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function parseFjaloriCsv(csvText) {
  const trimmed = String(csvText ?? "").trim();
  if (!trimmed || trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
    throw new Error("Përgjigjja nga Google Sheets nuk është CSV e vlefshme.");
  }

  const rows = parseCsv(trimmed);
  if (rows.length < 2) {
    throw new Error("Tabela Fjalori nuk përmban rreshta fjalësh.");
  }

  const headerMap = new Map();
  rows[0].forEach((h, idx) => headerMap.set(normalizeHeader(h), idx));

  const required = ["id", "ligjerata", "njesia", "arabisht", "leximi", "shqip", "kategoria"];
  for (const col of required) {
    if (!headerMap.has(col)) {
      throw new Error(`Mungon kolona e detyrueshme në tabelë: ${col}`);
    }
  }

  const seenIds = new Set();
  const words = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (key) => (r[headerMap.get(key)] ?? "").trim();

    const rawId = get("id");
    if (!rawId) continue;

    const idNum = Number(rawId);
    if (!Number.isInteger(idNum) || idNum <= 0) {
      throw new Error(`ID e pavlefshme në rreshtin ${i + 1}: ${rawId}`);
    }
    if (seenIds.has(idNum)) {
      throw new Error(`ID e dyfishtë në tabelë: ${idNum}`);
    }

    const arabisht = get("arabisht");
    const shqip = get("shqip");
    if (!arabisht || !shqip) continue;

    seenIds.add(idNum);
    words.push({
      id: idNum,
      ligjerata: get("ligjerata"),
      njesia: get("njesia"),
      arabisht,
      leximi: get("leximi"),
      shqip,
      kategoria: get("kategoria"),
    });
  }

  if (words.length === 0) {
    throw new Error("Nuk u gjet asnjë fjalë e vlefshme në tabin Fjalori.");
  }

  return words;
}

export function formatIllustrationName(wordId) {
  return `${String(wordId).padStart(3, "0")}.png`;
}

export function parseIllustrationFilename(filename) {
  const match = String(filename ?? "").trim().match(/^0*(\d+)\.png$/i);
  if (!match) return null;
  const wordId = Number(match[1]);
  if (!Number.isInteger(wordId) || wordId <= 0) return null;
  return { wordId, storageName: formatIllustrationName(wordId) };
}

/**
 * Pastron prefiksin numerik të ligjëratës për distinktivin e kartelës:
 * "001 Ligjërata 1" -> "Ligjërata 1"
 */
export function formatLectureBadge(ligjerata) {
  return String(ligjerata ?? "").replace(/^\s*\d+\s+/, "").trim();
}
