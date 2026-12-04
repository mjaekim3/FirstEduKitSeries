import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { getProfile, notifyAdmin, sbHeaders, sbTable } from "@/lib/profile"

const SCHOOL_TYPES = ["공립", "사립", "국제학교", "대안학교", "학원", "기타"]
const LEVELS = ["초", "중", "고"]
const str = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!)

export async function POST(req: NextRequest) {
  const email = (await auth())?.user?.email
  if (!email) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (!b.consent) return NextResponse.json({ error: "개인정보 수집에 동의해 주세요" }, { status: 400 })

  const common = { subject: str(b.subject) || null, position: str(b.position) || null, referral: str(b.referral) || null }
  let row: Record<string, unknown>
  if (b.affiliation === "hifs") {
    const name = str(b.name, 40)
    if (!name) return NextResponse.json({ error: "이름을 적어 주세요" }, { status: 400 })
    row = { affiliation: "hifs", name, school: "HIFS", school_type: "대안학교", levels: null, ...common }
  } else if (b.affiliation === "other") {
    const school = str(b.school), type = str(b.school_type)
    const levels = Array.isArray(b.levels) ? b.levels.filter((l: unknown) => LEVELS.includes(l as string)) : []
    if (!school || !SCHOOL_TYPES.includes(type) || !levels.length)
      return NextResponse.json({ error: "학교 이름, 학교 유형, 학교급을 채워 주세요" }, { status: 400 })
    row = { affiliation: "other", name: str(b.name, 40) || null, school, school_type: type, levels, ...common }
  } else return NextResponse.json({ error: "소속을 골라 주세요" }, { status: 400 })

  const before = await getProfile(email)
  const r = await fetch(`${sbTable}?email=eq.${encodeURIComponent(email)}`, {
    method: "PATCH", headers: sbHeaders,
    body: JSON.stringify({ ...row, consent_at: new Date().toISOString(), onboarded_at: new Date().toISOString() }),
  })
  if (!r.ok) return NextResponse.json({ error: "저장하지 못했어요. 잠시 후 다시 해 주세요" }, { status: 500 })

  // 새로 HIFS 교사 승인을 요청한 경우에만 관리자에게 메일
  if (row.affiliation === "hifs" && !(before?.affiliation === "hifs" && before.approved)) {
    const who = `${esc(row.name as string)}${common.subject ? ` / ${esc(common.subject)}` : ""}${common.position ? ` / ${esc(common.position)}` : ""}`
    await notifyAdmin(`[FEK] HIFS 승인 요청: ${row.name}`,
      `<p><b>${who}</b> (${esc(email)}) 님이 HIFS 교사 승인을 기다리고 있어요.</p>
<p><a href="https://supabase.com/dashboard/project/pukympuccioavfwlqioj/editor">Supabase에서 승인하기</a> → approved_users → approved를 TRUE로</p>`)
  }
  return NextResponse.json({ ok: true })
}
