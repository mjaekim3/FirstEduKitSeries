// 사용자 소속·승인 정보 (Supabase approved_users 표, 서버에서만 사용)
const SB_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ""
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
// 새 형식 비밀 키(sb_secret_…)와 예전 service_role 키 모두 apikey 헤더만으로 동작
export const sbHeaders = { apikey: SB_KEY, "Content-Type": "application/json" }
export const sbReady = () => !!(SB_URL && SB_KEY)
export const sbTable = `${SB_URL}/rest/v1/approved_users`

export type Profile = { affiliation: "hifs" | "other" | null; approved: boolean; onboarded_at: string | null; name: string | null }

export async function getProfile(email: string): Promise<Profile | null> {
  if (!sbReady()) return null
  try {
    const r = await fetch(`${sbTable}?select=affiliation,approved,onboarded_at,name&email=eq.${encodeURIComponent(email)}`, { headers: sbHeaders, cache: "no-store" })
    const rows = r.ok ? await r.json() : []
    return rows[0] ?? null
  } catch { return null }
}

export const isHifs = (p: Profile | null) => p?.affiliation === "hifs" && !!p.approved

// HIFS 교사 전용 경로 (그 외 사용자는 레슨플랜 조립기만)
export const HIFS_PATHS = ["/wlpe", "/api/sheets", "/seating"]

export const APPS = [
  { href: "/wlpe", emoji: "📋", title: "Weekly Lesson Plan Export", sub: "주간 수업계획 내보내기", color: "bg-green-700 hover:bg-green-600", hifs: true },
  { href: "/seating", emoji: "🪑", title: "Seating Chart", sub: "자리 배치 & 드래그", color: "bg-blue-700 hover:bg-blue-600", hifs: true },
  { href: "/lp-explorer", emoji: "🏃", title: "Lesson Plan Explorer", sub: "체육 레슨플랜 조립기", color: "bg-emerald-800 hover:bg-emerald-700", hifs: false },
]

// 관리자에게 메일 (Resend). 실패해도 진행
export async function notifyAdmin(subject: string, html: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) return
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "FirstEduKitSeries <onboarding@resend.dev>", to: process.env.ADMIN_EMAIL || "mjae.kim3@gmail.com", subject, html }),
    })
  } catch {}
}
