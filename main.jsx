import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import JSZip from "jszip";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs?url";
import "./style.css";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const TYPE_LABELS = {
  multiple: "객관식",
  ox: "OX",
  short: "단답형",
  blank: "빈칸"
};

async function extractText(file) {
  const ext = file.name.split(".").pop().toLowerCase();

  if (ext === "txt" || ext === "md" || ext === "csv") {
    return await file.text();
  }

  if (ext === "pdf") {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str).join(" "));
    }
    return pages.join("\n\n");
  }

  if (ext === "hwpx") {
    const zip = await JSZip.loadAsync(file);
    const xmlFiles = Object.keys(zip.files)
      .filter((name) => /^Contents\/section\d+\.xml$/i.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const chunks = [];
    for (const name of xmlFiles) {
      const xml = await zip.files[name].async("text");
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      chunks.push([...doc.getElementsByTagName("t")].map((node) => node.textContent || "").join(" "));
    }
    return chunks.join("\n\n");
  }

  if (ext === "hwp") {
    throw new Error("구형 HWP 파일은 바로 읽을 수 없어요. 한글에서 HWPX, PDF 또는 TXT로 저장한 뒤 올려 주세요.");
  }

  throw new Error("현재 지원하는 파일은 PDF, HWPX, TXT, MD, CSV입니다.");
}

function App() {
  const [fileName, setFileName] = useState("");
  const [studyText, setStudyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [counts, setCounts] = useState({ multiple: 5, ox: 3, short: 2, blank: 2 });
  const [types, setTypes] = useState(["multiple", "ox", "short", "blank"]);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [index, setIndex] = useState(0);

  const total = useMemo(() => questions.length, [questions]);
  const score = useMemo(() => questions.reduce((sum, q, i) => sum + (isCorrect(q, answers[i]) ? 1 : 0), 0), [questions, answers]);

  function isCorrect(q, value) {
    if (value == null || value === "") return false;
    if (q.type === "short" || q.type === "blank") {
      return normalize(value) === normalize(q.answer);
    }
    return value === q.answer;
  }

  function normalize(value) {
    return String(value).trim().replace(/\s+/g, "").toLowerCase();
  }

  async function onFile(file) {
    if (!file) return;
    setError("");
    setStatus("파일을 읽는 중입니다...");
    try {
      const extracted = await extractText(file);
      if (!extracted.trim()) throw new Error("파일에서 텍스트를 찾지 못했습니다. 스캔 이미지 PDF라면 OCR이 필요할 수 있어요.");
      setStudyText(extracted.slice(0, 45000));
      setFileName(file.name);
      setStatus(`자료를 불러왔어요. 약 ${extracted.length.toLocaleString()}자`);
      setQuestions([]);
      setSubmitted(false);
      setAnswers({});
    } catch (e) {
      setError(e.message);
      setStatus("");
    }
  }

  async function generate() {
    setError("");
    setStatus("");
    if (studyText.trim().length < 80) {
      setError("학습 자료를 80자 이상 입력하거나 파일을 업로드해 주세요.");
      return;
    }
    if (!types.some((type) => counts[type] > 0)) {
      setError("문제 유형을 하나 이상 선택하고 문항 수를 설정해 주세요.");
      return;
    }
    setBusy(true);
    setStatus("AI가 학습 자료를 분석하고 문제를 만들고 있어요...");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: studyText, counts, types })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "문제 생성에 실패했습니다.");
      setQuestions(data.questions);
      setAnswers({});
      setSubmitted(false);
      setIndex(0);
      setStatus(`${data.questions.length}문제를 만들었어요!`);
    } catch (e) {
      setError(e.message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    setIndex(0);
    setError("");
    setStatus("");
  }

  const current = questions[index];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">Q</span><span>QuizMate</span></a>
        <span className="top-note">AI 학습 퀴즈 메이커</span>
      </header>

      <main className="main">
        <section className="hero">
          <div className="eyebrow"><span className="spark">✦</span> YOUR STUDY PARTNER</div>
          <h1>공부 자료를<br className="mobile-break" /> 퀴즈로 바꿔보세요.</h1>
          <p>강의 자료를 올리면 AI가 핵심 내용을 분석해<br className="desktop-break" /> 나만의 연습 문제를 만들어 줍니다.</p>
        </section>

        {questions.length === 0 ? (
          <section className="workspace">
            <div className="panel upload-panel">
              <div className="section-heading">
                <div><span className="step">01</span><h2>학습 자료 넣기</h2></div>
                <span className="muted">PDF · HWPX · TXT</span>
              </div>
              <label className="dropzone" htmlFor="file-input">
                <span className="upload-icon">↑</span>
                <strong>파일을 선택하거나 여기에 놓으세요</strong>
                <span>PDF, HWPX, TXT, MD, CSV 지원</span>
                <input id="file-input" type="file" accept=".pdf,.hwpx,.hwp,.txt,.md,.csv" onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
              {fileName && <div className="file-chip"><span>▤</span>{fileName}<span className="file-ok">✓</span></div>}
              <div className="or-divider"><span>또는 직접 붙여넣기</span></div>
              <textarea
                className="study-input"
                value={studyText}
                onChange={(e) => { setStudyText(e.target.value); setFileName(""); }}
                placeholder="강의 노트나 교재 내용을 여기에 붙여넣으세요..."
                rows={7}
              />
              <div className="char-count">{studyText.length.toLocaleString()} / 45,000자</div>
            </div>

            <div className="panel settings-panel">
              <div className="section-heading">
                <div><span className="step">02</span><h2>퀴즈 설정</h2></div>
                <span className="muted">유형별 문항 수</span>
              </div>
              <div className="type-list">
                {Object.entries(TYPE_LABELS).map(([type, label]) => (
                  <div className={`type-row ${types.includes(type) ? "selected" : ""}`} key={type}>
                    <label className="type-check">
                      <input type="checkbox" checked={types.includes(type)} onChange={(e) => setTypes((old) => e.target.checked ? [...old, type] : old.filter((v) => v !== type))} />
                      <span className="fake-check">{types.includes(type) ? "✓" : ""}</span>
                      <span>{label}</span>
                    </label>
                    <div className="counter">
                      <button onClick={() => setCounts((old) => ({ ...old, [type]: Math.max(0, old[type] - 1) }))} aria-label={`${label} 감소`}>−</button>
                      <span>{counts[type]}</span>
                      <button onClick={() => setCounts((old) => ({ ...old, [type]: Math.min(10, old[type] + 1) }))} aria-label={`${label} 증가`}>+</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="total-row"><span>예상 문항 수</span><strong>{types.reduce((sum, type) => sum + counts[type], 0)}문제</strong></div>
              <button className="primary-btn generate-btn" onClick={generate} disabled={busy}>
                {busy ? <><span className="spinner" /> 문제 만드는 중...</> : <>✦ 퀴즈 생성하기 <span>→</span></>}
              </button>
              <p className="privacy-note">자료는 문제 생성을 위해 AI 서비스로 전송됩니다. 민감한 개인정보가 포함된 파일은 업로드하지 마세요.</p>
            </div>
          </section>
        ) : (
          <section className="quiz-panel panel">
            <div className="quiz-top">
              <div><span className="step">03</span><h2>{submitted ? "퀴즈 결과" : "퀴즈 풀기"}</h2></div>
              <button className="text-btn" onClick={reset}>새 퀴즈 만들기 ↗</button>
            </div>
            {submitted ? (
              <div className="result-view">
                <div className="score-circle"><strong>{Math.round((score / total) * 100)}<small>점</small></strong></div>
                <h3>{score} / {total} 정답</h3>
                <p>수고했어요! 아래에서 정답과 해설을 확인해 보세요.</p>
                <div className="review-list">
                  {questions.map((q, i) => (
                    <article className={`review-item ${isCorrect(q, answers[i]) ? "right" : "wrong"}`} key={i}>
                      <div className="review-label"><span>{i + 1}. {TYPE_LABELS[q.type]}</span><b>{isCorrect(q, answers[i]) ? "정답" : "오답"}</b></div>
                      <strong>{q.question}</strong>
                      <p>내 답: {answers[i] || "미응답"}</p>
                      <p>정답: <b>{q.answer}</b></p>
                      {q.explanation && <div className="explanation">{q.explanation}</div>}
                    </article>
                  ))}
                </div>
                <button className="primary-btn" onClick={() => { setAnswers({}); setSubmitted(false); setIndex(0); }}>다시 풀기</button>
              </div>
            ) : (
              <>
                <div className="progress-line"><span style={{ width: `${((index + 1) / total) * 100}%` }} /></div>
                <div className="question-meta"><span>{TYPE_LABELS[current.type]}</span><span>{index + 1} / {total}</span></div>
                <h3 className="question-title">{current.question}</h3>
                {current.type === "multiple" || current.type === "ox" ? (
                  <div className="option-list">
                    {current.options.map((option, i) => (
                      <button key={i} className={`option ${answers[index] === option ? "chosen" : ""}`} onClick={() => setAnswers((old) => ({ ...old, [index]: option }))}>
                        <span className="option-letter">{current.type === "ox" ? option : String.fromCharCode(65 + i)}</span>{option}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input className="answer-input" value={answers[index] || ""} onChange={(e) => setAnswers((old) => ({ ...old, [index]: e.target.value }))} placeholder="정답을 입력하세요" onKeyDown={(e) => e.key === "Enter" && index < total - 1 && setIndex(index + 1)} />
                )}
                <div className="quiz-nav">
                  <button className="secondary-btn" onClick={() => setIndex((v) => Math.max(0, v - 1))} disabled={index === 0}>이전</button>
                  {index < total - 1 ? (
                    <button className="primary-btn next-btn" onClick={() => setIndex((v) => v + 1)}>다음 문제 →</button>
                  ) : (
                    <button className="primary-btn next-btn" onClick={() => setSubmitted(true)}>채점하기 ✓</button>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {(status || error) && <div className={`notice ${error ? "error" : ""}`}>{error || status}</div>}
        <footer><span>QuizMate</span><span>Make learning yours.</span></footer>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
