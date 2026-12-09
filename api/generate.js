export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST 요청만 허용됩니다." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "서버에 Gemini API 키가 설정되지 않았습니다. Vercel 환경 변수 GEMINI_API_KEY를 확인해 주세요." });
  }

  try {
    const { text, counts = {}, types = ["multiple", "ox", "short", "blank"] } = req.body || {};
    if (!text || typeof text !== "string" || text.trim().length < 80) {
      return res.status(400).json({ error: "문제 생성을 위해 자료 내용이 조금 더 필요합니다. 텍스트가 80자 이상인지 확인해 주세요." });
    }

    const safeText = text.slice(0, 45000);
    const requested = {
      multiple: Math.min(Math.max(Number(counts.multiple) || 3, 0), 10),
      ox: Math.min(Math.max(Number(counts.ox) || 2, 0), 10),
      short: Math.min(Math.max(Number(counts.short) || 2, 0), 10),
      blank: Math.min(Math.max(Number(counts.blank) || 2, 0), 10)
    };

    if (!types.some((t) => requested[t] > 0)) {
      return res.status(400).json({ error: "문제 유형과 문항 수를 확인해 주세요." });
    }

    const prompt = `
너는 대학생을 위한 학습 퀴즈 출제자다. 아래 학습 자료에 실제로 포함된 내용만 사용해 한국어 퀴즈를 만들어라.
자료에 없는 사실을 정답으로 만들지 말고, 애매한 질문은 피하라.
요청 문항 수: 객관식 ${types.includes("multiple") ? requested.multiple : 0}개, OX ${types.includes("ox") ? requested.ox : 0}개, 단답형 ${types.includes("short") ? requested.short : 0}개, 빈칸 ${types.includes("blank") ? requested.blank : 0}개.

반드시 JSON 객체만 출력하라. 마크다운 코드블록이나 설명을 붙이지 마라.
형식:
{
  "questions": [
    {
      "type": "multiple",
      "question": "질문",
      "options": ["선택지1", "선택지2", "선택지3", "선택지4"],
      "answer": "정답 선택지와 완전히 동일한 문자열",
      "explanation": "자료에 근거한 간단한 해설"
    },
    {
      "type": "ox",
      "question": "진술문",
      "options": ["O", "X"],
      "answer": "O",
      "explanation": "해설"
    },
    {
      "type": "short",
      "question": "질문",
      "options": [],
      "answer": "핵심 정답",
      "explanation": "해설"
    },
    {
      "type": "blank",
      "question": "빈칸이 포함된 문장. 빈칸은 ____ 로 표시",
      "options": [],
      "answer": "빈칸 정답",
      "explanation": "해설"
    }
  ]
}
문제는 서로 중복되지 않게 하고, 정답은 명확하게 하나로 정해라.
자료:
${safeText}
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.4
          }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      const message = data?.error?.message || "Gemini API 요청에 실패했습니다.";
      return res.status(response.status).json({ error: message });
    }

    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return res.status(502).json({ error: "AI 응답을 문제 데이터로 변환하지 못했습니다. 다시 시도해 주세요." });
    }

    const allowed = new Set(["multiple", "ox", "short", "blank"]);
    const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
      .filter((q) => q && allowed.has(q.type) && typeof q.question === "string" && typeof q.answer === "string")
      .map((q) => ({
        type: q.type,
        question: q.question,
        options: Array.isArray(q.options) ? q.options.map(String) : [],
        answer: q.answer.trim(),
        explanation: typeof q.explanation === "string" ? q.explanation : ""
      }));

    if (!questions.length) {
      return res.status(502).json({ error: "생성된 문제가 없습니다. 자료를 확인하고 다시 시도해 주세요." });
    }

    return res.status(200).json({ questions });
  } catch (error) {
    return res.status(500).json({ error: error.message || "알 수 없는 서버 오류가 발생했습니다." });
  }
}
