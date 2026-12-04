"use client"
import { useState } from "react"

const SCHOOL_TYPES = ["공립", "사립", "국제학교", "대안학교", "학원", "기타"]
const LEVELS = ["초", "중", "고"]
const POSITIONS = ["담임", "교과", "부장", "관리자", "기타"]
const REFERRALS = ["동료 추천", "SNS", "검색", "기타"]

const input = "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`

// 렌더 바깥에 둬야 입력할 때마다 칸이 다시 만들어져 포커스가 풀리지 않음
function Field({ label, need, children }: { label: string; need?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-sm font-medium text-gray-700">{label}{need && <span className="text-red-500"> *</span>}</div>
      {children}
    </div>
  )
}
function Chips({ list, value, multi, onChange }: { list: string[]; value: string | string[]; multi?: boolean; onChange: (v: string | string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {list.map(x => {
        const on = multi ? (value as string[]).includes(x) : value === x
        return <button key={x} type="button" className={chip(on)}
          onClick={() => onChange(multi ? (on ? (value as string[]).filter(v => v !== x) : [...(value as string[]), x]) : on ? "" : x)}>{x}</button>
      })}
    </div>
  )
}

export default function Onboarding() {
  const [aff, setAff] = useState<"hifs" | "other" | null>(null)
  const [f, setF] = useState({ name: "", school: "", school_type: "", levels: [] as string[], subject: "", position: "", referral: "", school_type_etc: "", position_etc: "", referral_etc: "", consent: false })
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
    const r = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ affiliation: aff, ...f, school_type: withEtc(f.school_type, f.school_type_etc), position: withEtc(f.position, f.position_etc), referral: withEtc(f.referral, f.referral_etc) }) })
    const d = await r.json().catch(() => ({}))
    if (r.ok) location.href = "/"
    else { setErr(d.error || "저장하지 못했어요"); setBusy(false) }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-md">
        <div>
          <h1 className="text-lg font-bold text-gray-800">처음 오셨네요! 소속을 알려 주세요</h1>
          <p className="text-sm text-gray-500">한 번만 물어볼게요.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {([["hifs", "🏫 HIFS 교사", "모든 앱 (승인 후)"], ["other", "🙋 그 외", "레슨플랜 조립기"]] as const).map(([v, t, s]) => (
            <button key={v} type="button" onClick={() => setAff(v)}
              className={`rounded-xl border-2 p-4 text-left ${aff === v ? "border-emerald-600 bg-emerald-50" : "border-gray-200 hover:border-gray-300"}`}>
              <div className="font-semibold text-gray-800">{t}</div>
              <div className="text-xs text-gray-500">{s}</div>
            </button>
          ))}
        </div>

        {aff === "hifs" && <>
          <Field label="이름" need><input className={input} value={f.name} onChange={e => set("name", e.target.value)} placeholder="홍길동" /></Field>
          <Field label="담당 (학년·과목)" need><input className={input} value={f.subject} onChange={e => set("subject", e.target.value)} placeholder="예: 2학년 담임, 체육" /></Field>
        </>}

        {aff === "other" && <>
          <Field label="학교 이름" need><input className={input} value={f.school} onChange={e => set("school", e.target.value)} placeholder="예: ○○중학교" /></Field>
          <Field label="학교 유형" need><Chips list={SCHOOL_TYPES} value={f.school_type} onChange={v => set("school_type", v)} />{etc(f.school_type, "school_type_etc")}</Field>
          <Field label="학교급 (여러 개 가능)" need><Chips list={LEVELS} value={f.levels} multi onChange={v => set("levels", v)} /></Field>
          <Field label="담당 과목" need><input className={input} value={f.subject} onChange={e => set("subject", e.target.value)} placeholder="예: 체육" /></Field>
          <Field label="역할" need><Chips list={POSITIONS} value={f.position} onChange={v => set("position", v)} />{etc(f.position, "position_etc")}</Field>
          <Field label="어떻게 알게 되셨어요?" need><Chips list={REFERRALS} value={f.referral} onChange={v => set("referral", v)} />{etc(f.referral, "referral_etc")}</Field>
        </>}

        {aff && <>
          <label className="flex items-start gap-2 text-xs text-gray-600">
            <input type="checkbox" className="mt-0.5" checked={f.consent} onChange={e => set("consent", e.target.checked)} />
            <span>(필수) 서비스 운영·개선과 이용 통계를 위해 이메일과 위 정보를 수집하는 데 동의합니다. 탈퇴를 요청하면 지체 없이 삭제합니다.</span>
          </label>
          {err && <p className="text-sm text-red-500">{err}</p>}
          <button type="button" disabled={busy || !f.consent} onClick={submit}
            className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40">
            {busy ? "저장 중..." : aff === "hifs" ? "승인 요청하고 시작하기" : "시작하기"}
          </button>
        </>}
      </div>
    </div>
  )
}
