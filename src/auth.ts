import NextAuth from "next-auth"
import Google from "next-auth/providers/google"

import { getProfile, isHifs, HIFS_PATHS, sbHeaders, sbReady, sbTable } from "@/lib/profile"

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false
      // 첫 로그인 시 approved_users에 등록 (소속은 /onboarding에서 받음, 실패해도 로그인은 진행)
      if (sbReady()) {
        try {
          await fetch(`${sbTable}?on_conflict=email`, {
            method: "POST",
            headers: { ...sbHeaders, Prefer: "resolution=ignore-duplicates" },
            body: JSON.stringify([{ email: user.email }]),
          })
        } catch {}
      }
      return true
    },
    async authorized({ auth, request }) {
      const email = auth?.user?.email
      if (!email) return false
      const { pathname } = request.nextUrl
      const isApi = pathname.startsWith("/api/")
      const hifsPath = HIFS_PATHS.some((p) => pathname.startsWith(p))
      if ((isApi && !hifsPath) || pathname.startsWith("/onboarding") || pathname === "/pending") return true
      const profile = await getProfile(email)
      const go = (path: string) => {
        const url = request.nextUrl.clone()
        url.pathname = path
        url.search = ""
        return Response.redirect(url)
      }
      // 소속을 아직 안 밝힌 사람 → 온보딩
      if (profile && !profile.onboarded_at) return isApi ? new Response("onboarding required", { status: 403 }) : go("/onboarding")
      // HIFS 전용 앱 → 승인된 HIFS 교사만
      if (hifsPath && !isHifs(profile)) return isApi ? new Response("HIFS only", { status: 403 }) : go("/pending")
      return true
    },
  },
})
