import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { getProfile, notifyAdmin, sbHeaders, sbTable } from "@/lib/profile"
import { School, fromKakao, neisByCode, upsertSchool } from "@/lib/schools"
import { HIFS_DEPTS, HIFS_GRADES, HIFS_CLASSES, HIFS_SUBJECTS, HIFS_DUTIES, HOMEROOM_ROLES, adminOnly, needsDuty, hifsSummary, RANKS, TEACHER_TYPES, SUBJECTS, isTeacherRank, needsSubject, otherSummary } from "@/lib/hifs"

const SCHOOL_TYPES = ["국립", "공립", "사립", "국제학교", "대안학교", "학원", "기타"]
const LEVELS = ["초", "중", "고"]
const str = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!)

// 카카오 학교 정보: 글자는 길이 제한, 좌표는 숫자만
function sanitize(o: Record<string, unknown>): Partial<School> {
  const out: Record<string, unknown> = {}
  for (const k of ["name", "region", "district", "address", "phone", "homepage", "kind"]) out[k] = str(o[k], 200)
  for (const k of ["lat", "lng"]) out[k] = typeof o[k] === "number" && isFinite(o[k] as number) ? o[k] : null
  return out as Partial<School>
}

export async function POST(req: NextRequest) {
  const email = (await auth())?.user?.email
  if (!email) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 })
  const b = await req.json().catch(() => ({}))
  if (!b.consent) return NextResponse.json({ error: "개인정보 수집에 동의해 주세요" }, { status: 400 })

  let row: Record<string, unknown>
  if (b.affiliation === "hifs") {
    const name = str(b.name, 40)
    const departments = (Array.isArray(b.departments) ? b.departments : []).filter((d: unknown) => HIFS_DEPTS.includes(d as string))
    const grades = departments.includes("학년부") ? (Array.isArray(b.grades) ? b.grades.map(Number).filter((g: number) => HIFS_GRADES.includes(g)) : []) : []
    const admin = adminOnly(departments)
    const nd = needsDuty(departments)
    // 직책은 여러 개 가능 (예: 기획 + 학과장) → "기획·학과장"으로 저장
    const duties = (Array.isArray(b.duty) ? b.duty : [b.duty]).map((d: unknown) => str(d, 40))
      .filter((d: string) => (HIFS_DUTIES.includes(d) && d !== "기타") || d.startsWith("기타: "))
    const duty = !nd ? null : duties.length ? duties.join("·") : ""
    const homeroom_role = !nd ? null : HOMEROOM_ROLES.includes(b.homeroom_role) ? b.homeroom_role : ""
    const cg = Number(b.class_grade), cn = Number(b.class_no)
    const class_room = homeroom_role === "담임" || homeroom_role === "부담임" ? (HIFS_GRADES.includes(cg) && HIFS_CLASSES.includes(cn) ? `${cg}-${cn}` : "") : null
    const subjects = admin ? [] : (Array.isArray(b.subjects) ? b.subjects : [])
      .map((x: unknown) => (x === "기타" ? (str(b.subjects_etc, 40) ? `기타: ${str(b.subjects_etc, 40)}` : "") : x))
      .filter((x: unknown) => typeof x === "string" && ((HIFS_SUBJECTS.includes(x) && x !== "기타") || x.startsWith("기타: ")))
    if (!name || !departments.length || (departments.includes("학년부") && !grades.length) || duty === "" || homeroom_role === "" || class_room === "" || (!admin && !subjects.length))
      return NextResponse.json({ error: "모든 칸을 채워 주세요" }, { status: 400 })
    const h = { departments, grades, duty, homeroom_role, class_room, subjects }
    row = { affiliation: "hifs", name, ...h, grade: grades[0] ?? null, homeroom: homeroom_role == null ? null : homeroom_role === "담임",
      teacher_type: null, subject: hifsSummary(h), school: "HIFS", school_type: "대안학교", levels: null, position: null, referral: null, school_code: "HIFS", region: "경기도" }
  } else if (b.affiliation === "other") {
    const school = str(b.school), type = str(b.school_type), position = str(b.position), referral = str(b.referral)
    const levels = Array.isArray(b.levels) ? b.levels.filter((l: unknown) => LEVELS.includes(l as string)) : []
    const okType = SCHOOL_TYPES.includes(type) && type !== "기타" || type.startsWith("기타: ")
    // 직위·교원 종류·부장·담임·과목 (법정 교원 구분 기준)
    const inList = (v: string, list: string[]) => (list.includes(v) && v !== "기타") || v.startsWith("기타: ")
    const rankBase = position.startsWith("기타: ") ? "기타" : position
    const teacher = isTeacherRank(rankBase)
    const teacher_type = teacher ? str(b.teacher_type) : null
    const odut = teacher ? (b.duty === "부장" || b.duty === "부장 아님" ? b.duty : "") : null
    const ohome = teacher ? (typeof b.homeroom === "boolean" ? b.homeroom : undefined) : null
    const osubs = needsSubject(rankBase, teacher_type ?? "") ? (Array.isArray(b.subjects) ? b.subjects : [])
      .map((x: unknown) => (x === "기타" ? (str(b.subjects_etc, 40) ? `기타: ${str(b.subjects_etc, 40)}` : "") : x))
      .filter((x: unknown) => typeof x === "string" && (SUBJECTS.includes(x) && x !== "기타" || x.startsWith("기타: "))) : []
    if (!inList(position, RANKS) || (teacher && (!inList(teacher_type!, TEACHER_TYPES) || odut === "" || ohome === undefined)) || (needsSubject(rankBase, teacher_type ?? "") && !osubs.length))
      return NextResponse.json({ error: "모든 칸을 채워 주세요 (기타는 직접 적어 주세요)" }, { status: 400 })
    if (!school || !okType || !levels.length || !referral)
      return NextResponse.json({ error: "모든 칸을 채워 주세요 (기타는 직접 적어 주세요)" }, { status: 400 })
    // 고른 학교 정보는 schools 표에 따로 저장 (NEIS는 서버에서 다시 조회해 검증)
    const code = str(b.school_code, 30)
    let sc: School | null = null
    if (code.startsWith("kakao:") && b.school_info) sc = { ...fromKakao({}), ...sanitize(b.school_info), code, source: "kakao" }
    else if (code) sc = await neisByCode(code)
    if (sc) await upsertSchool(sc)
    const o = { position, teacher_type, duty: odut, homeroom: ohome ?? null, subjects: osubs }
    row = { affiliation: "other", name: null, departments: null, grade: null, grades: null, homeroom_role: null, class_room: null, ...o, subject: otherSummary(o), school, school_type: type, levels, referral,
      school_code: sc?.code ?? null, region: sc?.region ?? null }
  } else return NextResponse.json({ error: "소속을 골라 주세요" }, { status: 400 })

  const before = await getProfile(email)
  const r = await fetch(`${sbTable}?email=eq.${encodeURIComponent(email)}`, {
    method: "PATCH", headers: sbHeaders,
    body: JSON.stringify({ ...row, consent_at: new Date().toISOString(), onboarded_at: new Date().toISOString() }),
  })
  if (!r.ok) return NextResponse.json({ error: "저장하지 못했어요. 잠시 후 다시 해 주세요" }, { status: 500 })

  // 새로 HIFS 교사 승인을 요청한 경우에만 관리자에게 메일
  if (row.affiliation === "hifs" && !(before?.affiliation === "hifs" && before.approved)) {
    const who = `${esc(row.name as string)} / ${esc(row.subject as string)}`
    await notifyAdmin(`[FEK] HIFS 승인 요청: ${row.name}`,
      `<p><b>${who}</b> (${esc(email)}) 님이 HIFS 교사 승인을 기다리고 있어요.</p>
<p><a href="https://supabase.com/dashboard/project/pukympuccioavfwlqioj/editor">Supabase에서 승인하기</a> → approved_users → approved를 TRUE로</p>`)
  }
  return NextResponse.json({ ok: true })
}
