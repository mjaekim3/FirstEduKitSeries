"use client";
import { useState, useEffect } from "react";
import { fetchJpg as fetchJpgNew, setListeners } from "./toJpg";
import { Rules, DEFAULT_RULES, loadRules, saveRules, applyRule, folderParts, fileName, canPickFolder, getRootFolder, writeFile } from "./saveRules";

const API = "https://firstedukitseries.onrender.com";
const isNew = () => typeof window !== "undefined" && new URLSearchParams(location.search).has("new");
const fetchJpg = async (gid: string, dpi = 300) =>
  isNew() ? fetchJpgNew(gid, dpi) : (await fetch(`${API}/export?gid=${encodeURIComponent(gid)}`)).blob();

const SHEET_RE = /\((.+?)\)\s+(\d+-\d+)/;

type Sheet = { name: string; gid: string };
type Target = { name: string; gid: string; classKey: string; weekLabel: string };

function getTargets(sheets: Sheet[], week: string, grades: string[]): Target[] {
  const seen = new Set<string>();
  const targets: Target[] = [];
  for (const s of sheets) {
    const m = SHEET_RE.exec(s.name);
    if (!m) continue;
    const [, wl, ck] = m;
    if (wl !== week || !grades.includes(ck.split("-")[0]) || seen.has(ck)) continue;
    seen.add(ck);
    targets.push({ ...s, classKey: ck, weekLabel: wl });
  }
  return targets.sort((a, b) => a.classKey.localeCompare(b.classKey));
}

export default function WLPEPage() {
  const [grades, setGrades] = useState<string[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [weeks, setWeeks] = useState<string[]>([]);
  const [week, setWeek] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [prevLoading, setPrevLoading] = useState<Record<string, boolean>>({});
  const [rules, setRules] = useState<Rules>(DEFAULT_RULES);
  useEffect(() => setRules(loadRules()), []);
  const updateRules = (r: Rules) => { setRules(r); saveRules(r); };
  const [started, setStarted] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<{ current: number; total: number; label: string } | null>(null);

  const toggleGrade = (g: string) =>
    setGrades(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g]);

  const loadSheets = async () => {
    if (!grades.length) return;
    setLoading(true); setError("");
    setProgress({ current: 0, total: 1, label: "시트 목록 조회 중..." });
    try {
      const res = await fetch(isNew() ? `/api/sheets?action=list` : `${API}/sheets`);
      const data = await res.json();
      setSheets(data.sheets);
      setWeeks(data.weeks);
      setWeek(data.weeks[0] || "");
      setProgress({ current: 1, total: 1, label: "조회 완료!" });
      setTimeout(() => setProgress(p => (p?.label === "조회 완료!" ? null : p)), 1500);
    } catch (e: any) { setError(e.message); setProgress(null); }
    finally { setLoading(false); }
  };

  const loadPreview = async (t: Target) => {
    setPrevLoading(p => ({ ...p, [t.gid]: true }));
    try {
      const blob = await fetchJpg(t.gid, 100); // 미리보기는 작게
      setPreviews(p => ({ ...p, [t.gid]: URL.createObjectURL(blob) }));
    } catch (e: any) { setError(e.message); }
    finally { setPrevLoading(p => ({ ...p, [t.gid]: false })); }
  };

  // 테스트: 규칙대로 폴더에 바로 저장 (크롬·엣지), 안 되면 ZIP 안에 같은 폴더 구조로
  const saveAllNew = async (pickNew = false) => {
    const ts = getTargets(sheets, week, grades);
    if (!ts.length) return;
    try {
      const root = canPickFolder() ? await getRootFolder(pickNew) : null;
      const zip = root ? null : new (await import("jszip")).default();
      let done = 0;
      setProgress({ current: 0, total: ts.length, label: "저장 중..." });
      for (const t of ts) {
        const parts = folderParts(applyRule(rules.folder, t.weekLabel, t.classKey));
        const name = fileName(rules.file, t.weekLabel, t.classKey);
        const blob = await fetchJpg(t.gid, 300);
        if (root) await writeFile(root, parts, name, blob);
        else zip!.file([...parts, name].join("/"), blob);
        done++;
        setProgress({ current: done, total: ts.length, label: `저장 중... (${done}/${ts.length})` });
      }
      if (zip) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
        a.download = `주간계획서_${week}.zip`;
        a.click();
      }
      setProgress({ current: ts.length, total: ts.length, label: root ? "폴더에 저장 완료!" : "완료!" });
      setTimeout(() => setProgress(null), 1500);
    } catch (e: unknown) {
      setProgress(null);
      if ((e as Error)?.name !== "AbortError") setError((e as Error).message); // 폴더 고르기 취소는 오류 아님
    }
  };

  const exportAll = async () => {
    if (isNew()) return saveAllNew();
    const ts = getTargets(sheets, week, grades);
    if (!ts.length) return;
    setProgress({ current: 0, total: ts.length, label: "ZIP 생성 중..." });
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      let done = 0, next = 0;
      // 3개씩 동시에 받아서 브라우저에서 JPG로 변환
      const worker = async () => {
        while (next < ts.length) {
          const t = ts[next++];
          zip.file(`${t.classKey}_${t.weekLabel}.jpg`, await fetchJpg(t.gid));
          done++;
          setProgress({ current: done, total: ts.length, label: `JPG 변환 중... (${done}/${ts.length})` });
        }
      };
      await Promise.all(Array.from({ length: isNew() ? 3 : 1 }, worker));
      setProgress({ current: ts.length, total: ts.length, label: "다운로드 준비 중..." });
      const blob = await zip.generateAsync({ type: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `주간계획서_${week}.zip`;
      a.click();
      setProgress({ current: ts.length, total: ts.length, label: "완료!" });
      setTimeout(() => setProgress(null), 1500);
    } catch (e: any) { setError(e.message); setProgress(null); }
  };

  const targets = getTargets(sheets, week, grades);

  // 주차를 고르면 그 반들 미리보기를 바로 만들어 띄움
  const targetKey = targets.map(t => t.gid).join(",");
  useEffect(() => {
    if (!isNew() || !targets.length) return;
    let live = true, done = 0;
    const total = targets.length;
    const show = (label: string) => live && setProgress({ current: done, total, label });
    setListeners(
      gid => setStarted(p => ({ ...p, [gid]: true })),
      sec => show(`구글 대기 중… ${sec}초 뒤 다시 시도 (${done}/${total})`)
    );
    show(`미리보기 만드는 중 0/${total}`);
    targets.forEach(t => loadPreview(t).finally(() => {
      done++;
      if (done < total) return show(`미리보기 만드는 중 ${done}/${total}`);
      show("미리보기 완료!");
      setTimeout(() => live && setProgress(p => (p?.label === "미리보기 완료!" ? null : p)), 1500);
    }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  // 저장할 때만 300DPI로 만듦
  const saveJpg = async (t: Target) => {
    setPrevLoading(p => ({ ...p, [t.gid]: true }));
    try {
      const blob = isNew() ? await fetchJpg(t.gid, 300) : await (await fetch(previews[t.gid])).blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${t.classKey}_${t.weekLabel}.jpg`;
      a.click();
    } catch (e: any) { setError(e.message); }
    finally { setPrevLoading(p => ({ ...p, [t.gid]: false })); }
  };
  const pct = progress ? Math.round((progress.current / progress.total) * 100) : 0;

  return (
    <main className="min-h-screen bg-gray-950 text-white p-8">
      <div className="flex items-center gap-4 mb-6">
        <a href="/" className="text-gray-400 hover:text-white text-sm">← 홈</a>
        <h1 className="text-2xl font-bold">📋 Weekly Lesson Plan Export</h1>
      </div>

      {/* 학년 + 조회 */}
      <div className="flex gap-4 mb-4 items-center flex-wrap">
        {["1","2","3","4"].map(g => (
          <label key={g} className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={grades.includes(g)} onChange={() => toggleGrade(g)} className="w-4 h-4" />
            <span>{g}학년</span>
          </label>
        ))}
        <button onClick={loadSheets} disabled={loading || !grades.length}
          className="ml-4 px-4 py-1.5 bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-40 text-sm">
          {loading ? "조회 중..." : "🔍 시트 조회"}
        </button>
      </div>

      {/* 진행상황 */}
      {progress && (
        <div className="mb-4">
          <div className="flex justify-between text-sm text-gray-400 mb-1">
            <span>{progress.label}</span>
            <span>{pct}%</span>
          </div>
          <div className="w-full bg-gray-700 rounded-full h-2">
            <div className="bg-blue-500 h-2 rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {error && <p className="text-red-400 mb-4 text-sm">{error}</p>}

      {/* 주차 선택 */}
      {weeks.length > 0 && (
        <div className="flex gap-2 flex-wrap mb-6">
          {weeks.map(w => (
            <button key={w} onClick={() => { setWeek(w); setPreviews({}); }}
              className={`px-3 py-1 rounded text-sm ${week === w ? "bg-blue-600" : "bg-gray-700 hover:bg-gray-600"}`}>
              {w}
            </button>
          ))}
        </div>
      )}

      {targets.length > 0 && isNew() && (
        <div className="mb-4 bg-gray-800 rounded-xl p-4 text-sm max-w-xl">
          <div className="font-semibold mb-2">💾 저장 규칙 <span className="text-gray-400 font-normal">— {"{연도} {월} {주} {주차} {학년} {반}"}, 폴더 안 폴더는 / 로 구분</span></div>
          <label className="flex items-center gap-2 mb-2">
            <span className="w-16 text-gray-400">폴더</span>
            <input value={rules.folder} onChange={e => updateRules({ ...rules, folder: e.target.value })}
              className="flex-1 bg-gray-900 rounded px-2 py-1" />
          </label>
          <label className="flex items-center gap-2 mb-2">
            <span className="w-16 text-gray-400">파일</span>
            <input value={rules.file} onChange={e => updateRules({ ...rules, file: e.target.value })}
              className="flex-1 bg-gray-900 rounded px-2 py-1" />
          </label>
          <div className="text-gray-400">
            미리보기 → <span className="text-white">{[...folderParts(applyRule(rules.folder, targets[0].weekLabel, targets[0].classKey)), fileName(rules.file, targets[0].weekLabel, targets[0].classKey)].join("/")}</span>
            <button onClick={() => updateRules(DEFAULT_RULES)} className="ml-3 underline">기본값</button>
          </div>
        </div>
      )}

      {targets.length > 0 && (
        <div className="mb-4 flex gap-2 items-center">
          <button onClick={exportAll}
            className="px-4 py-2 bg-green-700 hover:bg-green-600 rounded text-sm font-semibold">
            {isNew() && canPickFolder() ? "📁 폴더에 전체 저장" : "📦 전체 JPG 저장 (ZIP)"}
          </button>
          {isNew() && canPickFolder() && (
            <button onClick={() => saveAllNew(true)} className="text-sm text-gray-400 underline">저장 폴더 바꾸기</button>
          )}
        </div>
      )}

      {/* 반 카드 */}
      {targets.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          {targets.map(t => (
            <div key={t.gid} className="bg-gray-800 rounded-xl p-4">
              <div className="font-bold text-lg">{t.classKey}</div>
              <div className="text-gray-400 text-sm mb-3">{t.weekLabel}</div>
              {previews[t.gid] ? (
                <>
                  <img src={previews[t.gid]} alt={t.classKey} className="w-full rounded mb-2" />
                  <button onClick={() => saveJpg(t)} disabled={prevLoading[t.gid]}
                    className="block w-full text-center bg-blue-600 hover:bg-blue-500 rounded py-1.5 text-sm disabled:opacity-40">
                    {prevLoading[t.gid] ? "저장 중..." : "📥 JPG 저장"}
                  </button>
                </>
              ) : (
                <button onClick={() => loadPreview(t)} disabled={prevLoading[t.gid]}
                  className="w-full bg-gray-600 hover:bg-gray-500 rounded py-2 text-sm disabled:opacity-40">
                  {prevLoading[t.gid] ? (isNew() && !started[t.gid] ? "대기 중..." : "생성 중...") : "🖼️ 미리보기"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
