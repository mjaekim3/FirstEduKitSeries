"use client"
import { useState } from "react"
import { HIFS_DEPT_GROUPS, HIFS_GRADES, HIFS_CLASSES, HIFS_SUBJECT_ITEMS, HIFS_DUTIES, HOMEROOM_ROLES, adminOnly, needsDuty, RANKS, TEACHER_TYPES, SUBJECTS, isTeacherRank, needsSubject } from "@/lib/hifs"

const SCHOOL_TYPES = ["국립", "공립", "사립", "국제학교", "대안학교", "학원", "기타"]
const LEVELS = ["초", "중", "고"]
const REFERRALS = ["동료 추천", "SNS", "검색", "기타"]

const input = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "border-accent bg-accent text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`

// 렌더 바깥에 둬야 입력할 때마다 칸이 다시 만들어져 포커스가 풀리지 않음
function Field({ label, need, count, children }: { label: string; need?: boolean; count?: string[]; children: React.ReactNode }) {
  return (
    <div className="space-y-2 border-t border-gray-100 pt-4">
      <div className="flex items-baseline justify-between gap-2 text-sm font-medium text-gray-700">
        <span>{label}{need && <span className="text-red-500"> *</span>}</span>
        {!!count?.length && <span className="text-xs font-semibold text-accent">{count.length}개 선택{count.length > 1 ? ` · ${count[0]} 외 ${count.length - 1}` : ` · ${count[0]}`}</span>}
      </div>
      {children}
    </div>
  )
}
// 크기가 같은 칸으로 나열 (긴 이름도 줄이 맞게)
function Tiles({ items, value, onChange, cols = 3 }: { items: { v: string; sub?: string }[]; value: string[]; onChange: (v: string[]) => void; cols?: 2 | 3 }) {
  return (
    <div className={`grid gap-2 ${cols === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
      {items.map(({ v, sub }) => {
        const on = value.includes(v)
        return (
          <button key={v} type="button" onClick={() => onChange(on ? value.filter(x => x !== v) : [...value, v])}
            className={`rounded-lg border px-3 py-2 text-left text-sm leading-tight ${on ? "border-accent bg-accent text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>
            <div className="font-medium">{on && "✓ "}{v}</div>
            {sub && <div className={`text-xs ${on ? "text-white/80" : "text-gray-400"}`}>{sub}</div>}
          </button>
        )
      })}
    </div>
  )
}

function Chips({ list, value, multi, onChange }: { list: string[]; value: string | string[]; multi?: boolean; onChange: (v: string | string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {list.map(x => {
        const on = multi ? (value as string[]).includes(x) : value === x
        return <button key={x} type="button" className={chip(on)} aria-pressed={on}
          onClick={() => onChange(multi ? (on ? (value as string[]).filter(v => v !== x) : [...(value as string[]), x]) : on ? "" : x)}>{on && "✓ "}{x}</button>
      })}
    </div>
  )
}

export default function Onboarding() {
  const [aff, setAff] = useState<"hifs" | "other" | null>(null)
  const [f, setF] = useState({ name: "", school: "", school_type: "", levels: [] as string[], subject: "", position: "", referral: "", school_type_etc: "", position_etc: "", referral_etc: "", school_code: "", region: "", consent: false, departments: [] as string[], duties: [] as string[], grades: [] as string[], homeroom_role: "", class_grade: "", class_no: "", grade: "", duty: "", homeroom: "", subjects: [] as string[], subjects_etc: "", duty_etc: "", teacher_type: "", teacher_type_etc: "" })
  // 학교 검색 (NEIS)
  type School = { code: string; name: string; region: string; district: string; address: string; lat: number | null; lng: number | null; phone: string; homepage: string; found: string; kind: string; source: "neis" | "kakao" }
  const [q, setQ] = useState("")
  const [found, setFound] = useState<School[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [manual, setManual] = useState(false)
  const [picked, setPicked] = useState<School | null>(null)
  const search = async () => {
    if (q.trim().length < 2) return
    setSearching(true); setErr("")
    const d = await fetch(`/api/schools?q=${encodeURIComponent(q.trim())}`).then(r => r.json()).catch(() => ({ error: "학교 검색에 실패했어요" }))
    setSearching(false)
    if (d.error) setErr(d.error); else setFound(d.schools)
  }
  const pick = (sc: School) => {
    const lv = ({ 초등학교: ["초"], 중학교: ["중"], 고등학교: ["고"] } as Record<string, string[]>)[sc.kind] ?? []
    setPicked(sc); setFound(null)
    // NEIS는 설립 구분을 그대로, 카카오는 분류 이름으로 짐작 (모르면 직접 고르게 비워둠)
    const type = sc.source === "neis"
      ? (["국립", "공립", "사립"].includes(sc.found) ? sc.found : "")
      : ["대안학교", "국제학교", "학원"].find(t => sc.kind.includes(t) || (t === "학원" && sc.kind.includes("학원"))) ?? ""
    setF(p => ({ ...p, school: sc.name, school_code: sc.code, region: sc.region, levels: lv, school_type: type, school_type_etc: "" }))
  }
  const unpick = () => { setPicked(null); setF(p => ({ ...p, school: "", school_code: "", region: "", levels: [], school_type: "", school_type_etc: "" })) }
  const [err, setErr] = useState("")
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: unknown) => setF(p => ({ ...p, [k]: v }))

  // "기타"를 고르면 직접 적는 칸
  const etc = (v: string, k: string) => v === "기타" && (
    <input className={`${input} mt-2`} value={(f as Record<string, unknown>)[k] as string} onChange={e => set(k, e.target.value)} placeholder="직접 적어 주세요" />
  )
  const withEtc = (v: string, t: string) => (v === "기타" ? (t.trim() ? `기타: ${t.trim()}` : "") : v)

  const submit = async () => {
    setBusy(true); setErr("")
    const r = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ affiliation: aff, ...f, grades: f.grades.map(g => parseInt(g)), duty: aff === "hifs" ? f.duties.map(d => withEtc(d, f.duty_etc)) : f.duty, homeroom: f.homeroom === "" ? null : f.homeroom === "담임", school_type: withEtc(f.school_type, f.school_type_etc), school_info: picked, position: withEtc(f.position, f.position_etc), teacher_type: withEtc(f.teacher_type, f.teacher_type_etc), referral: withEtc(f.referral, f.referral_etc) }) })
    const d = await r.json().catch(() => ({}))
    if (r.ok) location.href = "/"
    else { setErr(d.error || "저장하지 못했어요"); setBusy(false) }
  }

  return (
    <div className="min-h-screen flex items-start justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md sm:max-w-xl space-y-5 rounded-2xl bg-white p-6 sm:p-8 shadow-md">
        <div>
          <h1 className="text-lg font-bold text-gray-800">처음 오셨네요! 소속을 알려 주세요</h1>
          <p className="text-sm text-gray-500">한 번만 물어볼게요.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {([["hifs", "🏫 HIFS 교사", "모든 앱 (승인 후 이용)"], ["other", "📚 HIFS 외 교사", "공개 앱 바로 이용"]] as const).map(([v, t, s]) => (
            <button key={v} type="button" onClick={() => setAff(v)}
              className={`rounded-xl border-2 p-4 text-left ${aff === v ? "border-accent bg-accent-soft" : "border-gray-200 hover:border-gray-300"}`}>
              <div className="font-semibold text-gray-800">{t}</div>
              <div className="text-xs text-gray-500">{s}</div>
            </button>
          ))}
        </div>

        {aff === "hifs" && <>
          <Field label="이름" need><input className={input} value={f.name} onChange={e => set("name", e.target.value)} placeholder="홍길동" /></Field>
          <Field label="부서 (여러 개 가능)" need count={f.departments}>
            {HIFS_DEPT_GROUPS.map(g => (
              <div key={g.title}>
                <div className="pb-1 text-xs text-gray-400">{g.title}</div>
                <Tiles items={g.items.map(v => ({ v }))} value={f.departments} onChange={v => set("departments", v)} />
              </div>
            ))}
            {f.departments.includes("학년부") && (
              <div className="pt-2"><div className="pb-1 text-xs text-gray-500">학년 (여러 개 가능)</div>
                <Chips list={HIFS_GRADES.map(g => `${g}학년`)} value={f.grades} multi onChange={v => set("grades", v)} /></div>
            )}
          </Field>
          {!adminOnly(f.departments) && <>
            {needsDuty(f.departments) && <>
            <Field label="직책 (여러 개 가능)" need count={f.duties}><Chips list={HIFS_DUTIES} value={f.duties} multi onChange={v => set("duties", v)} />{f.duties.includes("기타") && etc("기타", "duty_etc")}</Field>
            <Field label="담임" need>
              <Chips list={HOMEROOM_ROLES} value={f.homeroom_role} onChange={v => set("homeroom_role", v)} />
              {(f.homeroom_role === "담임" || f.homeroom_role === "부담임") && (
                <div className="flex items-center gap-2 pt-2 text-sm">
                  <select className={input} value={f.class_grade} onChange={e => set("class_grade", e.target.value)}>
                    <option value="">학년</option>{HIFS_GRADES.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <span>-</span>
                  <select className={input} value={f.class_no} onChange={e => set("class_no", e.target.value)}>
                    <option value="">반</option>{HIFS_CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              )}
            </Field>
            </>}
            <Field label="교과목 (여러 개 가능)" need count={f.subjects}>
              <Tiles items={HIFS_SUBJECT_ITEMS} value={f.subjects} onChange={v => set("subjects", v)} cols={2} />
              {f.subjects.includes("기타") && <input className={`${input} mt-2`} value={f.subjects_etc} onChange={e => set("subjects_etc", e.target.value)} placeholder="직접 적어 주세요" />}
            </Field>
          </>}
        </>}

        {aff === "other" && <>
          {!manual ? (
            <Field label="학교" need>
              {picked ? (
                <div className="flex items-center justify-between rounded-lg border border-accent bg-accent-soft px-3 py-2 text-sm">
                  <span><b>{picked.name}</b> · {[picked.region, picked.found, picked.kind].filter(Boolean).join(" · ")}</span>
                  <button type="button" onClick={unpick} className="text-xs text-gray-500 underline">변경</button>
                </div>
              ) : (<>
                <div className="flex gap-2">
                  <input className={input} value={q} onChange={e => setQ(e.target.value)} placeholder="학교 이름 입력 후 엔터 (예: 서이초)"
                    onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); search() } }} />
                  <button type="button" onClick={search} className="shrink-0 rounded-lg bg-gray-800 px-3 text-sm text-white">{searching ? "..." : "검색"}</button>
                </div>
                {found && (
                  <div className="max-h-52 overflow-y-auto rounded-lg border border-gray-200">
                    {found.length === 0 && <p className="p-3 text-sm text-gray-500">검색 결과가 없어요.</p>}
                    {found.map(sc => (
                      <button key={sc.code} type="button" onClick={() => pick(sc)} className="block w-full border-b border-gray-100 px-3 py-2 text-left text-sm hover:bg-gray-50">
                        <b>{sc.name}</b> <span className="text-gray-500">· {[sc.region, sc.found, sc.kind].filter(Boolean).join(" · ")}</span>
                        <div className="text-xs text-gray-400">{sc.address}</div>
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" onClick={() => { setManual(true); unpick() }} className="text-xs text-gray-500 underline">목록에 없어요 (학원·국제학교 등) → 직접 입력</button>
              </>)}
              {picked && (picked.source === "kakao" || !f.school_type) && (
                <div className="space-y-1 pt-2">
                  <div className="text-xs text-gray-500">학교 유형</div>
                  <Chips list={SCHOOL_TYPES} value={f.school_type} onChange={v => set("school_type", v)} />{etc(f.school_type, "school_type_etc")}
                </div>
              )}
              {picked && (picked.source === "kakao" || !["초등학교", "중학교", "고등학교"].includes(picked.kind)) && (
                <div className="space-y-1 pt-2">
                  <div className="text-xs text-gray-500">학교급 (여러 개 가능)</div>
                  <Chips list={LEVELS} value={f.levels} multi onChange={v => set("levels", v)} />
                </div>
              )}
            </Field>
          ) : (<>
            <Field label="학교 이름" need><input className={input} value={f.school} onChange={e => set("school", e.target.value)} placeholder="예: ○○어학원" /></Field>
            <Field label="학교 유형" need><Chips list={SCHOOL_TYPES} value={f.school_type} onChange={v => set("school_type", v)} />{etc(f.school_type, "school_type_etc")}</Field>
            <Field label="학교급 (여러 개 가능)" need count={f.levels}><Chips list={LEVELS} value={f.levels} multi onChange={v => set("levels", v)} /></Field>
            <button type="button" onClick={() => setManual(false)} className="text-xs text-gray-500 underline">← 학교 검색으로 돌아가기</button>
          </>)}
          <Field label="직위" need><Chips list={RANKS} value={f.position} onChange={v => set("position", v)} />{etc(f.position, "position_etc")}</Field>
          {isTeacherRank(f.position) && <>
            <Field label="교원 종류" need><Chips list={TEACHER_TYPES} value={f.teacher_type} onChange={v => set("teacher_type", v)} />{etc(f.teacher_type, "teacher_type_etc")}</Field>
            <Field label="부장" need><Chips list={["부장", "부장 아님"]} value={f.duty} onChange={v => set("duty", v)} /></Field>
            <Field label="담임" need><Chips list={["담임", "비담임"]} value={f.homeroom} onChange={v => set("homeroom", v)} /></Field>
          </>}
          {needsSubject(f.position, f.teacher_type) && (
            <Field label="담당 과목 (여러 개 가능)" need count={f.subjects}>
              <Chips list={SUBJECTS} value={f.subjects} multi onChange={v => set("subjects", v)} />
              {f.subjects.includes("기타") && <input className={`${input} mt-2`} value={f.subjects_etc} onChange={e => set("subjects_etc", e.target.value)} placeholder="직접 적어 주세요" />}
            </Field>
          )}
          <Field label="어떻게 알게 되셨어요?" need><Chips list={REFERRALS} value={f.referral} onChange={v => set("referral", v)} />{etc(f.referral, "referral_etc")}</Field>
        </>}

        {aff && <>
          <label className="flex items-start gap-2 text-xs text-gray-600">
            <input type="checkbox" className="mt-0.5" checked={f.consent} onChange={e => set("consent", e.target.checked)} />
            <span>(필수) 서비스 운영·개선과 이용 통계를 위해 이메일과 위 정보를 수집하는 데 동의합니다. 정보는 국내(서울) 서버에 보관되며, 탈퇴를 요청하면 지체 없이 삭제합니다.</span>
          </label>
          {err && <p className="text-sm text-red-500">{err}</p>}
          <button type="button" disabled={busy || !f.consent} onClick={submit}
            className="w-full rounded-lg bg-accent py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40">
            {busy ? "저장 중..." : aff === "hifs" ? "승인 요청하고 시작하기" : "시작하기"}
          </button>
        </>}
      </div>
    </div>
  )
}
