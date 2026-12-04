import { signOut } from "@/auth"

export default function PendingPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-10 rounded-2xl shadow-md text-center space-y-4 w-80">
        <div className="text-3xl">⏳</div>
        <h1 className="text-lg font-bold text-gray-800">승인 대기 중</h1>
        <p className="text-gray-500 text-sm leading-relaxed">
          이 앱은 HIFS 교사 전용이에요.<br />
          HIFS 교사라면 소속을 HIFS로 선택해 승인을 요청해 주세요. 레슨플랜 조립기는 바로 쓸 수 있어요.
        </p>
        <a href="/" className="block text-sm text-emerald-700 hover:underline">홈으로 돌아가기</a>
        <a href="/onboarding" className="block text-sm text-gray-500 hover:underline">소속 변경 · 승인 요청</a>
        <form action={async () => {
          "use server"
          await signOut({ redirectTo: "/login" })
        }}>
          <button
            type="submit"
            className="text-sm text-gray-400 hover:text-gray-600 underline"
          >
            다른 계정으로 로그인
          </button>
        </form>
      </div>
    </div>
  )
}
