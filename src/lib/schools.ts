// 학교 정보 변환·저장 (NEIS / 카카오 → schools 표)
import { sbHeaders, sbReady } from "@/lib/profile"

export type School = {
  code: string; source: "neis" | "kakao"; name: string; region: string; district: string; address: string
  lat: number | null; lng: number | null; phone: string; homepage: string; found: string; kind: string; coedu: string
}

const REGION: Record<string, string> = { 서울: "서울특별시", 부산: "부산광역시", 대구: "대구광역시", 인천: "인천광역시", 광주: "광주광역시", 대전: "대전광역시", 울산: "울산광역시", 경기: "경기도", 충북: "충청북도", 충남: "충청남도", 전남: "전라남도", 경북: "경상북도", 경남: "경상남도" }

export const fromNeis = (r: Record<string, string>): School => ({
  code: r.SD_SCHUL_CODE, source: "neis", name: r.SCHUL_NM, region: r.LCTN_SC_NM,
  district: (r.ORG_RDNMA || "").split(" ")[1] || "", address: r.ORG_RDNMA || "",
  lat: null, lng: null, phone: r.ORG_TELNO || "", homepage: r.HMPG_ADRES || "",
  found: r.FOND_SC_NM || "", kind: r.SCHUL_KND_SC_NM || "", coedu: r.COEDU_SC_NM || "",
})

export const fromKakao = (d: Record<string, string>): School => {
  const parts = (d.address_name || "").split(" ")
  return {
    code: `kakao:${d.id}`, source: "kakao", name: d.place_name, region: REGION[parts[0]] ?? parts[0] ?? "",
    district: parts[1] || "", address: d.road_address_name || d.address_name || "",
    lat: Number(d.y) || null, lng: Number(d.x) || null, phone: d.phone || "", homepage: d.place_url || "",
    found: "", kind: (d.category_name || "").split(" > ").pop() || "", coedu: "",
  }
}

export async function neisByCode(code: string): Promise<School | null> {
  const key = process.env.NEIS_API_KEY
  if (!key) return null
  try {
    const d = await (await fetch(`https://open.neis.go.kr/hub/schoolInfo?KEY=${key}&Type=json&SD_SCHUL_CODE=${encodeURIComponent(code)}`)).json()
    const r = d.schoolInfo?.[1]?.row?.[0]
    return r ? fromNeis(r) : null
  } catch { return null }
}

export async function upsertSchool(s: School) {
  if (!sbReady()) return
  const base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) + "/rest/v1/schools?on_conflict=code"
  await fetch(base, {
    method: "POST", headers: { ...sbHeaders, Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([{ ...s, updated_at: new Date().toISOString() }]),
  }).catch(() => {})
}
