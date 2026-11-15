with open('src/lib/data.ts', 'r', encoding='utf-8') as f:
    content = f.read()

start_marker = '// ---------- Master PTN Seluruh Indonesia ----------'
end_marker = 'export const PRODI_LIST: JurusanPTN[] = buildProdi();'

assert start_marker in content, 'start_marker not found'
assert end_marker in content, 'end_marker not found'

replacement = """// ---------- Master PTN Seluruh Indonesia (Sumber Resmi SNPMB: https://snpmb.id/snbp/daya-tampung-snbp) ----------
export const PTN_LIST: PTN[] = SNPMB_PTN as PTN[];

export type PTNTier = 1 | 2 | 3 | 4;

/**
 * Klasterisasi Tingkat Keketatan & Reputasi PTN Nasional:
 * - Tier 1: Flagship Top Nasional (Persaingan Ekstrem Nasional, Passing Grade 93.5 - 96.5)
 * - Tier 2: PTN Unggulan Nasional (Sangat Favorit, Passing Grade 88.5 - 93.0)
 * - Tier 3: PTN Favorit Regional (Passing Grade 83.0 - 88.5)
 * - Tier 4: PTN Daerah, Politeknik & PTKIN Terdekat (Paling Ramah / Safety Net Kuat)
 */
export function getPtnTier(ptnId: string): PTNTier {
  const ptnLower = ptnId.toLowerCase();
  if (["ui", "itb", "ugm", "stan", "stis"].includes(ptnLower)) return 1;
  if (["unair", "its", "undip", "unpad", "ub", "ipb", "uns", "polban"].includes(ptnLower)) return 2;
  if (
    [
      "unsoed", "upi", "unj", "uny", "unnes", "upnvj", "upnyk", "upnjatim",
      "untirta", "usu", "unhas", "unand", "unsri", "unila", "pnj", "polines",
      "polinema", "pens", "ppns", "uinsgd", "uinjkt", "uinsuka", "ipdn",
      "stin", "poltekssn", "stmkg", "um", "unesa", "unej", "unud",
    ].includes(ptnLower)
  ) {
    return 3;
  }
  return 4;
}

// ---------- Master Program Studi Seluruh Indonesia (Sumber Resmi SNPMB BPPP Kemdikbudristek) ----------
export const PRODI_LIST: JurusanPTN[] = SNPMB_PRODI as JurusanPTN[];"""

idx_start = content.index(start_marker)
idx_end = content.index(end_marker) + len(end_marker)

new_content = content[:idx_start] + replacement + content[idx_end:]

with open('src/lib/data.ts', 'w', encoding='utf-8') as f:
    f.write(new_content)

print('Successfully patched src/lib/data.ts with official SNPMB data!')

