import { auth } from "@/auth"
import { APPS, getProfile, isHifs } from "@/lib/profile"

type App = (typeof APPS)[number]

function AppCard({ a }: { a: App }) {
  return (
    <a href={a.href}
      className="group flex items-start gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-2xl">{a.emoji}</div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-gray-900">{a.title}</div>
        <div className="text-xs text-gray-400">{a.sub}</div>
        <div className="mt-2 text-sm text-gray-600">{a.desc}</div>
      </div>
      <span className="self-center text-xl text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-accent">→</span>
    </a>
  )
}

function Section({ title, apps }: { title: string; apps: App[] }) {
  if (!apps.length) return null
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-gray-500">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{apps.map(a => <AppCard key={a.href} a={a} />)}</div>
    </section>
  )
}

export default async function Home() {
  const email = (await auth())?.user?.email
  const profile = email ? await getProfile(email) : null
  const hifs = isHifs(profile)
  const waiting = profile?.affiliation === "hifs" && !profile.approved

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-4xl space-y-8 px-6 py-12">
        <header className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/fek-logo.png" alt="" className="h-14 w-14 rounded-2xl shadow-sm" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">FirstEduKit Series</h1>
            <p className="text-sm text-gray-500">선생님을 위한 도구 모음</p>
          </div>
        </header>

        {waiting && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            ⏳ HIFS 교사 승인 대기 중이에요. 승인되면 HIFS 앱도 열려요.
          </p>
        )}

        {hifs && <Section title="HIFS 앱" apps={APPS.filter(a => a.hifs)} />}
        <Section title="공개 앱" apps={APPS.filter(a => !a.hifs)} />

        <footer className="flex items-center justify-between border-t border-gray-200 pt-6 text-xs text-gray-400">
          <a href="/onboarding" className="underline hover:text-gray-600">소속 변경</a>
          <span>Made by Mr. Raccoon</span>
        </footer>
      </div>
    </main>
  )
}
