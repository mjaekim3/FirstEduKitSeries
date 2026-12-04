import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { getProfile, notifyAdmin, sbHeaders, sbTable } from "@/lib/profile"

const SCHOOL_TYPES = ["국립", "공립", "사립", "국제학교", "대안학교", "학원", "기타"]
const LEVELS = ["초", "중", "고"]
const str = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!)

export async function POST(req: NextRequest) {
  const email = (await auth())?.user?.email
  if (!email) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (!b.consent) return NextResponse.json({ error: "개인정보 수집에 동의해 주세요" }, { status: 400 })

  const subject = str(b.subject)
  let row: Record<string, unknown>
  if (b.affiliation === "hifs") {
    const name = str(b.name, 40)
    if (!name || !subject) return NextResponse.json({ error: "이름과 담당을 적어 주세요" }, { status: 400 })
    row = { affiliation: "hifs", name, subject, school: "HIFS", school_type: "대안학교", levels: null, position: null, referral: null, school_code: null, region: null }
  } else if (b.affiliation === "other") {
    const school = str(b.school), type = str(b.school_type), position = str(b.position), referral = str(b.referral)
    const levels = Array.isArray(b.levels) ? b.levels.filter((l: unknown) => LEVELS.includes(l as string)) : []
    const okType = SCHOOL_TYPES.includes(type) && type !== "기타" || type.startsWith("기타: ")
    if (!school || !okType || !levels.length || !subject || !position || !referral)
      return NextResponse.json({ error: "모든 칸을 채워 주세요 (기타는 직접 적어 주세요)" }, { status: 400 })
    row = { affiliation: "other", name: null, school, school_type: type, levels, subject, position, referral,
      school_code: str(b.school_code, 20) || null, region: str(b.region, 20) || null }
  } else return NextResponse.json({ error: "소속을 골라 주세요" }, { status: 400 })

  const before = await getProfile(email)
  const r = await fetch(`${sbTable}?email=eq.${encodeURIComponent(email)}`, {
    method: "PATCH", headers: sbHeaders,
    body: JSON.stringify({ ...row, consent_at: new Date().toISOString(), onboarded_at: new Date().toISOString() }),
  })
  if (!r.ok) return NextResponse.json({ error: "저장하지 못했어요. 잠시 후 다시 해 주세요" }, { status: 500 })

  // 새로 HIFS 교사 승인을 요청한 경우에만 관리자에게 메일
  if (row.affiliation === "hifs" && !(before?.affiliation === "hifs" && before.approved)) {
    const who = `${esc(row.name as string)} / ${esc(subject)}`
    await notifyAdmin(`[FEK] HIFS 승인 요청: ${row.name}`,
      `<p><b>${who}</b> (${esc(email)}) 님이 HIFS 교사 승인을 기다리고 있어요.</p>
<p><a href="https://supabase.com/dashboard/project/pukympuccioavfwlqioj/editor">Supabase에서 승인하기</a> → approved_users → approved를 TRUE로</p>`)
  }
  return NextResponse.json({ ok: true })
}
