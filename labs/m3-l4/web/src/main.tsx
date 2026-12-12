import { useState } from "react";
import { createRoot } from "react-dom/client";

const CHAT_URL = import.meta.env.VITE_CHAT_URL as string;   // from .env.local, set in Step 6

function App() {
  const [prompt, setPrompt] = useState("What is a Lambda cold start?");
  const [answer, setAnswer] = useState("");
  const [timing, setTiming] = useState("");

  async function send() {
    setAnswer(""); setTiming("");
    const started = performance.now();
    let first: number | undefined;
    const res = await fetch(CHAT_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();      // one chunk, as soon as the Lambda writes it
      if (done) break;
      first ??= performance.now() - started;
      setAnswer((a) => a + decoder.decode(value, { stream: true }));
    }
    setTiming(`first token ${Math.round(first ?? 0)} ms · done ${Math.round(performance.now() - started)} ms · HTTP ${res.status}`);
  }

  return (
    <main style={{ fontFamily: "system-ui", maxWidth: 560, margin: "40px auto", padding: 16 }}>
      <h1 style={{ fontSize: 22 }}>Cloud to AI chat</h1>
      <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} style={{ width: "100%", fontSize: 16 }} />
      <button onClick={send} style={{ marginTop: 8, fontSize: 16, padding: "6px 16px" }}>Send</button>
      <p style={{ whiteSpace: "pre-wrap", fontSize: 17, lineHeight: 1.5, minHeight: 80 }}>{answer}</p>
      <small style={{ color: "#666" }}>{timing}</small>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
