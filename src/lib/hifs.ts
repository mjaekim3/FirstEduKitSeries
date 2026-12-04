// HIFS 조직 정보 (부서·학년·교과목). 바뀌면 여기만 고치면 됨
export const HIFS_DEPTS = ["관리자", "학년부", "인성부", "입학창의부", "교무연구부", "원어민 강사 (Native)"]
export const HIFS_GRADES = [1, 2, 3, 4, 5, 6]
export const HIFS_SUBJECTS = [
  "리만과 러셀", "한국문학 및 문화의 이해", "세계문학 및 문화의 이해", "인간과 자연", "세계와 시민",
  "몸과 움직임", "사회정서교육", "음악과 소통", "창작과 예술", "글로벌 사고와 표현", "기타",
]
export const HIFS_DUTIES = ["부장", "부원"]
// 관리자만 고른 경우엔 직책·담임·과목을 묻지 않음
export const adminOnly = (depts: string[]) => depts.length > 0 && depts.every(d => d === "관리자")

export function hifsSummary(p: { departments: string[]; grade: number | null; duty: string | null; homeroom: boolean | null; subjects: string[] }) {
  const dept = p.departments.map(d => (d === "학년부" && p.grade ? `${p.grade}학년부` : d)).join("·")
  return [dept, p.duty, p.homeroom == null ? null : p.homeroom ? "담임" : "비담임", p.subjects.join("·")].filter(Boolean).join(" / ")
}

// ── HIFS 외 교사: 법정 교원 구분 기준 ──
export const RANKS = ["교사", "수석교사", "교감", "교장", "강사", "기타"]
export const TEACHER_TYPES = ["교과", "보건", "영양", "사서", "상담", "특수", "기타"]
export const SUBJECTS = ["초등 담임(전과목)", "국어", "영어", "수학", "사회", "과학", "체육", "음악", "미술", "기술·가정", "정보", "도덕", "제2외국어", "기타"]
// 교사·수석교사만 교원 종류·부장·담임을 묻고, 교과교사·강사만 과목을 물음
export const isTeacherRank = (r: string) => r === "교사" || r === "수석교사"
export const needsSubject = (rank: string, type: string) => rank === "강사" || (isTeacherRank(rank) && type === "교과")

export function otherSummary(p: { position: string; teacher_type: string | null; duty: string | null; homeroom: boolean | null; subjects: string[] }) {
  return [p.position, p.teacher_type && p.teacher_type !== "교과" ? `${p.teacher_type}교사` : null, p.duty === "부장" ? "부장" : null,
    p.homeroom == null ? null : p.homeroom ? "담임" : "비담임", p.subjects.join("·")].filter(Boolean).join(" / ")
}
