import { NextRequest, NextResponse } from "next/server"

// NEIS 학교기본정보로 학교 이름 검색 (키는 서버에만)
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 30)
  const key = process.env.NEIS_API_KEY
  if (q.length < 2) return NextResponse.json({ schools: [] })
  if (!key) return NextResponse.json({ error: "학교 검색 키가 설정되지 않았어요" }, { status: 500 })
  const url = `https://open.neis.go.kr/hub/schoolInfo?KEY=${key}&Type=json&pIndex=1&pSize=30&SCHUL_NM=${encodeURIComponent(q)}`
  try {
    const d = await (await fetch(url, { next: { revalidate: 86400 } })).json()
    const rows: Record<string, string>[] = d.schoolInfo?.[1]?.row ?? []
    return NextResponse.json({
      schools: rows.map(r => ({
        code: r.SD_SCHUL_CODE, name: r.SCHUL_NM, region: r.LCTN_SC_NM,
        found: r.FOND_SC_NM, kind: r.SCHUL_KND_SC_NM, addr: r.ORG_RDNMA,
      })),
    })
  } catch {
    return NextResponse.json({ error: "학교 검색에 실패했어요. 잠시 후 다시 해 주세요" }, { status: 502 })
  }
}
