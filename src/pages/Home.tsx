import { useEffect, useRef, useState, type FormEvent } from "react";

type Message = { role: "user" | "assistant"; content: string; saveStatus?: "saved" | "save_failed" };
const examples = [
  "좋은 문제 정의문은 어떻게 써요?",
  "LLM과 RAG의 차이를 알려줘요.",
  "과제 1에는 무엇을 넣어야 하나요?",
];

export default function Home() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy]);

  async function ask(e?: FormEvent, suggested?: string) {
    e?.preventDefault();
    const text = (suggested ?? question).trim();
    if (!text || busy) return;
    setError("");
    setBusy(true);
    const history = [...messages, { role: "user" as const, content: text }];
    setMessages([...history, { role: "assistant", content: "" }]);
    const requestId = crypto.randomUUID();
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-8), requestId }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "AI 답변을 가져오지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
      if (!response.body) throw new Error("AI 답변을 가져오지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let saveStatus: Message["saveStatus"];
      let streamFailed = false;
      const readLine = (line: string) => {
        if (!line.startsWith("data:")) return;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") return;
        try {
          const chunk = JSON.parse(data) as { type?: string; choices?: { delta?: { content?: string } }[] };
          if (chunk.type === "saved" || chunk.type === "save_failed") {
            saveStatus = chunk.type;
            setMessages([...history, { role: "assistant", content: answer, saveStatus }]);
            return;
          }
          if (chunk.type === "stream_error") { streamFailed = true; return; }
          answer += chunk.choices?.[0]?.delta?.content ?? "";
          setMessages([...history, { role: "assistant", content: answer }]);
        } catch { /* ignore non-JSON keep-alive frames */ }
      };
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) readLine(line.trimEnd());
      }
      buffer += decoder.decode();
      if (buffer.trim()) for (const line of buffer.split("\n")) readLine(line.trimEnd());
      if (!answer.trim() || streamFailed || !saveStatus) throw new Error("답변이나 저장 상태를 확인하지 못했어요. 질문은 저장되지 않았을 수 있어요. 다시 시도해 주세요.");
      setQuestion("");
    } catch (err) {
      setMessages(history);
      setError(err instanceof Error ? err.message : "답변을 가져오지 못했어요. 질문은 그대로예요. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f4ed] text-[#1c1c1c]">
      <a href="#tutor-chat" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#1c1c1c] focus:px-4 focus:py-3 focus:text-[#fcfbf8]">질문 입력으로 건너뛰기</a>
      <header className="flex items-center justify-between border-b border-[#eceae4] px-5 py-4 md:px-10">
        <a href="/" className="flex items-center gap-3 font-semibold" aria-label="수업 튜터 홈">
          <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg bg-[#1c1c1c] text-sm text-[#fcfbf8]">✳</span>
          <span>수업 튜터</span>
        </a>
        <span className="hidden text-sm text-[#5f5f5d] sm:block">인공지능 서비스 기획</span>
      </header>

      <section className="mx-auto max-w-4xl px-5 pb-8 pt-6 md:px-8 md:pt-8 lg:pb-10 lg:pt-14">
        <div className="text-center">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#eceae4] px-3 py-1.5 text-sm text-[#5f5f5d] lg:mb-4">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1c1c1c]" /> 강의자료를 읽는 AI 튜터
          </p>
          <h1 className="text-balance text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[1.12] tracking-[-0.02em]">
            수업에서 막힌 내용,<br className="sm:hidden" /> 편하게 물어보세요.
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-base leading-7 text-[#5f5f5d] md:text-lg lg:mt-4">
            개념과 과제에 대해 질문하면, 제공된 자료를 근거로 차근차근 답해요.
          </p>
        </div>

        <div className="mt-4 lg:mt-7">
          <p className="mb-3 text-center text-sm text-[#5f5f5d]">바로 물어보기</p>
          <div className="flex flex-wrap justify-center gap-2">
            {examples.map((item) => (
              <button key={item} onClick={() => { setQuestion(item); void ask(undefined, item); }} disabled={busy}
                className="touch-manipulation rounded-full border border-[#eceae4] bg-transparent px-4 py-2.5 text-left text-sm text-[#1c1c1c] transition hover:bg-[rgba(28,28,28,0.04)] focus-visible:outline-2 focus-visible:outline-[#3b82f6] disabled:opacity-50">
                {item}
              </button>
            ))}
          </div>
        </div>

        <section id="tutor-chat" tabIndex={-1} aria-label="튜터 대화" className="mt-4 flex min-h-[320px] flex-col overflow-hidden rounded-2xl border border-[#eceae4] bg-[#fcfbf8] md:min-h-[340px] lg:mt-7 lg:min-h-[470px]">
          <div className="flex items-center gap-3 border-b border-[#eceae4] px-4 py-3.5 md:px-5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[rgba(28,28,28,0.04)] text-[#1c1c1c]" aria-hidden="true">✳</span>
            <div><h2 className="font-semibold">AI 수업 튜터</h2><p className="text-xs text-[#5f5f5d]">제공된 강의자료를 바탕으로 답해요</p></div>
            <span className="ml-auto text-xs text-[#5f5f5d]">AI 답변</span>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 md:px-6 md:py-6" aria-live="polite" aria-relevant="additions text">
            {messages.length === 0 ? (
              <div className="flex gap-3">
                <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[rgba(28,28,28,0.04)] text-sm text-[#1c1c1c]" aria-hidden="true">✳</span>
                <div className="min-w-0 max-w-[88%] break-words rounded-2xl rounded-tl-sm bg-[#f7f4ed] px-4 py-3 text-sm leading-7 text-[rgba(28,28,28,0.83)]">
                  안녕하세요! 인공지능 서비스 기획 수업의 AI 튜터예요. 헷갈리는 개념이나 과제 질문을 편하게 적어 주세요.
                </div>
              </div>
            ) : messages.map((message, i) => (
              <div key={`${i}-${message.role}`} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                {message.role === "assistant" && <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[rgba(28,28,28,0.04)] text-sm text-[#1c1c1c]" aria-hidden="true">✳</span>}
                <div className={`min-w-0 max-w-[88%] break-words whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-7 ${message.role === "user" ? "rounded-br-sm bg-[#1c1c1c] text-[#fcfbf8]" : "rounded-tl-sm bg-[#f7f4ed] text-[rgba(28,28,28,0.83)]"}`}>
                  {message.content || (busy && i === messages.length - 1 ? <span className="text-[#5f5f5d]">자료를 살펴보고 있어요…</span> : null)}
                  {message.saveStatus && <p role={message.saveStatus === "saved" ? "status" : "alert"} className={`mb-0 mt-2 border-t border-[#eceae4] pt-2 text-xs leading-5 ${message.saveStatus === "saved" ? "text-[#5f5f5d]" : "text-[#8f342b]"}`}>
                    {message.saveStatus === "saved" ? "질문과 답변을 저장했어요." : "답변은 표시했지만 기록하지 못했어요. 담당자에게 알려 주세요."}
                  </p>}
                </div>
              </div>
            ))}
            {error && <p role="alert" className="ml-11 rounded-xl border border-[#ead2ce] bg-[#fff8f6] px-4 py-3 text-sm leading-6 text-[#8f342b]">{error}</p>}
            <div ref={bottom} />
          </div>

          <form onSubmit={(e) => void ask(e)} className="border-t border-[#eceae4] p-3 md:p-4">
            <label htmlFor="question" className="sr-only">질문 입력</label>
            <textarea id="question" name="question" autoComplete="off" value={question} onChange={(e) => setQuestion(e.target.value)} rows={2} maxLength={1200}
              placeholder="궁금한 내용을 적어 주세요…" className="min-h-[76px] w-full resize-y rounded-md border border-[#eceae4] !bg-[#f7f4ed] px-3 py-2 text-sm leading-6 outline-none placeholder:text-[#5f5f5d] focus-visible:outline-2 focus-visible:outline-[#3b82f6]" />
            <div className="flex items-center justify-between px-2 pt-1">
              <span className="text-xs text-[#5f5f5d]">질문과 답변은 저장돼요. 개인정보는 적지 마세요.</span>
              <button type="submit" disabled={busy || !question.trim()} className="touch-manipulation rounded-md bg-[#1c1c1c] px-5 py-2.5 text-sm font-medium text-[#fcfbf8] shadow-[inset_0_0.5px_0_rgba(255,255,255,0.2),inset_0_0_0_0.5px_rgba(0,0,0,0.2),0_1px_2px_rgba(0,0,0,0.05)] transition hover:opacity-80 active:opacity-80 disabled:cursor-not-allowed disabled:opacity-45">
                {busy ? "답변 중…" : "질문하기"}
              </button>
            </div>
          </form>
        </section>
        <p className="mt-4 text-center text-xs leading-5 text-[#5f5f5d]">첨부된 실습용 자료를 기준으로 답해요. 일정과 수업 운영은 LMS의 최신 안내도 확인해 주세요.</p>
      </section>

      <footer className="border-t border-[#eceae4] px-5 py-4 text-center text-xs leading-5 text-[#5f5f5d]">질문과 답변은 담당자가 확인할 수 있도록 저장돼요. 이름·연락처 등 개인정보는 입력하지 마세요. 중요한 내용은 LMS 공지에서 다시 확인해 주세요.</footer>
    </main>
  );
}
