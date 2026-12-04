import { auth } from "@/auth"
import { APPS, getProfile, isHifs } from "@/lib/profile"

export default async function Home() {
  const email = (await auth())?.user?.email
  const profile = email ? await getProfile(email) : null
  const hifs = isHifs(profile)
  const waiting = profile?.affiliation === "hifs" && !profile.approved
  const apps = APPS.filter(a => hifs || !a.hifs)

  return (
    <main className="min-h-screen bg-gray-950 text-white p-10">
      <h1 className="text-3xl font-bold mb-2">🏫 FirstEduKit Series</h1>
      <p className="text-gray-400 mb-8">선생님을 위한 도구 모음</p>
      {waiting && (
        <p className="mb-6 max-w-xl rounded-lg bg-yellow-900/40 px-4 py-3 text-sm text-yellow-200">
          ⏳ HIFS 교사 승인 대기 중이에요. 승인되면 다른 앱도 열려요.
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 max-w-xl">
        {apps.map(a => (
          <a key={a.href} href={a.href} className={`${a.color} rounded-xl p-6 block`}>
            <div className="text-2xl mb-2">{a.emoji}</div>
            <div className="font-semibold">{a.title}</div>
            <div className="text-sm opacity-80">{a.sub}</div>
          </a>
        ))}
      </div>
      <a href="/onboarding" className="mt-10 inline-block text-xs text-gray-500 underline hover:text-gray-300">소속 변경</a>
    </main>
  )
}
