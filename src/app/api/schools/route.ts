import { NextRequest, NextResponse } from "next/server"
import { School, fromNeis, fromKakao } from "@/lib/schools"

// NEIS 학교기본정보로 학교 이름 검색 (키는 서버에만)
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 30)
  const key = process.env.NEIS_API_KEY
  if (q.length < 2) return NextResponse.json({ schools: [] })
  if (!key) return NextResponse.json({ error: "학교 검색 키가 설정되지 않았어요" }, { status: 500 })
  const [neis, kakao] = await Promise.all([searchNeis(q, key), searchKakao(q)])
  if (!neis && !kakao) return NextResponse.json({ error: "학교 검색에 실패했어요. 잠시 후 다시 해 주세요" }, { status: 502 })
  // 카카오 결과 중 NEIS와 이름이 같은 곳은 빼기 (NEIS 정보가 더 정확)
  const names = (neis ?? []).map(s => s.name)
  return NextResponse.json({ schools: [...(neis ?? []), ...(kakao ?? []).filter(s => !names.some(n => s.name.startsWith(n)))], ...(kakao ? {} : { kakaoError }) })
}


async function searchNeis(q: string, key: string): Promise<School[] | null> {
  try {
    const url = `https://open.neis.go.kr/hub/schoolInfo?KEY=${key}&Type=json&pIndex=1&pSize=30&SCHUL_NM=${encodeURIComponent(q)}`
    const d = await (await fetch(url, { next: { revalidate: 86400 } })).json()
    const rows: Record<string, string>[] = d.schoolInfo?.[1]?.row ?? []
    return rows.map(fromNeis)
  } catch { return null }
}

// 카카오 장소 검색 (NEIS에 없는 대안학교·학원·국제학교용)
let kakaoError = ""
async function searchKakao(q: string): Promise<School[] | null> {
  const key = process.env.KAKAO_REST_API_KEY
  if (!key) return []
  try {
    const r = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?size=15&query=${encodeURIComponent(q)}`, {
      headers: { Authorization: `KakaoAK ${key}` }, next: { revalidate: 86400 },
    })
    if (!r.ok) { kakaoError = `${r.status} ${(await r.text()).slice(0, 200)}`; console.error("kakao search", kakaoError); return null }
    const docs: Record<string, string>[] = (await r.json()).documents ?? []
    return docs
      // 학교·학원만 (교무실·행정실 같은 학교부속시설, 평생교육원 등은 제외)
      .filter(d => { const c = d.category_name || ""; return c.startsWith("교육") && !c.includes("학교부속시설") && (c.includes("학교") || c.includes("학원")) })
      .map(fromKakao)
  } catch { return null }
}
