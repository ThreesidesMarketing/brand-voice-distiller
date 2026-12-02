"use client";

import { useRef, useState } from "react";
import JSZip from "jszip";
import { FIRST_QUESTION } from "@/lib/copy";
import type { ChatMessage, Profile } from "@/lib/schema";

type Screen = "welcome" | "chat" | "result";

function slugify(name: string): string {
  return (
    (name || "client")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "client"
  );
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function Page() {
  const [screen, setScreen] = useState<Screen>("welcome");
  const [clientName, setClientName] = useState("");
  const [transcript, setTranscript] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [guide, setGuide] = useState("");
  const [copyFlash, setCopyFlash] = useState("");
  const chatLogRef = useRef<HTMLDivElement>(null);

  function flash(msg: string) {
    setCopyFlash(msg);
    setTimeout(() => setCopyFlash(""), 2200);
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      if (chatLogRef.current) chatLogRef.current.scrollTop = chatLogRef.current.scrollHeight;
    });
  }

  function start() {
    setScreen("chat");
    setTranscript([{ role: "assistant", content: FIRST_QUESTION }]);
    setError("");
  }

  function restart() {
    setScreen("welcome");
    setTranscript([]);
    setProfile(null);
    setGuide("");
    setError("");
  }

  async function send() {
    const text = draft.trim();
    if (!text || busy) return;

    const next = [...transcript, { role: "user" as const, content: text }];
    setTranscript(next);
    setDraft("");
    setBusy(true);
    setError("");
    scrollToBottom();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      if (!res.ok || !res.body) throw new Error("request failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let assistantText = "";
      // Insert a placeholder assistant turn to stream into.
      setTranscript([...next, { role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        assistantText += decoder.decode(value, { stream: true });
        setTranscript([...next, { role: "assistant", content: assistantText }]);
        scrollToBottom();
      }
    } catch (e) {
      setError("Something went wrong talking to Claude, try sending that again.");
      setTranscript(next);
    }
    setBusy(false);
  }

  async function generate() {
    if (busy) return;
    if (transcript.filter((m) => m.role === "user").length === 0) {
      setError("Answer at least one question first so there is something to work with.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: transcript }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "request failed");

      setProfile(data.profile as Profile);
      setGuide(data.guide as string);
      setScreen("result");
    } catch (e) {
      setError("Something went wrong generating the profile, try again.");
    }
    setBusy(false);
  }

  async function copy(which: "json" | "guide") {
    const text = which === "json" ? JSON.stringify(profile, null, 2) : guide;
    try {
      await navigator.clipboard.writeText(text);
      flash("Copied");
    } catch {
      flash("Could not copy, select the text manually");
    }
  }

  function download(which: "json" | "guide") {
    const nameSlug = slugify(clientName);
    if (which === "json") {
      downloadBlob(
        `${nameSlug}-tone-of-voice-profile.json`,
        new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" })
      );
    } else {
      downloadBlob(`${nameSlug}-tone-of-voice-guide.md`, new Blob([guide], { type: "text/markdown" }));
    }
  }

  async function downloadCombined() {
    const nameSlug = slugify(clientName);
    const zip = new JSZip();
    zip.file(`${nameSlug}-tone-of-voice-guide.md`, guide);
    zip.file(`${nameSlug}-tone-of-voice-profile.json`, JSON.stringify(profile, null, 2));
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(`${nameSlug}-brand-voice.zip`, blob);
  }

  return (
    <div className="wrap">
      <header className="app-header">
        <div className="logo-mark">{">"}</div>
        <div>
          <div className="app-title">Brand voice distiller</div>
          <div className="app-sub">Threesides Marketing</div>
        </div>
      </header>

      {screen === "welcome" && (
        <div className="card">
          <span className="tagline">Takes about 10 minutes</span>
          <h1>
            Let&rsquo;s put words to how <span className="accent">you sound.</span>
          </h1>
          <p>
            This is a short guided conversation that helps us describe your brand&rsquo;s own voice: how you
            sound, what you avoid, and what makes you sound like you rather than anyone else. Threesides will
            review what comes out of it with you before it goes anywhere else.
          </p>
          {error && <div className="error-box">{error}</div>}
          <label htmlFor="clientNameInput">Your name or business name</label>
          <input
            id="clientNameInput"
            type="text"
            placeholder="e.g. Riverside Dental"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
          />
          <div className="row">
            <button className="btn btn-primary" onClick={start}>
              Start the conversation
            </button>
          </div>
        </div>
      )}

      {screen === "chat" && (
        <div className="card">
          <div className="meta-bar">
            <span>{clientName || "Conversation"}</span>
            <span>{transcript.filter((m) => m.role === "user").length} answers so far</span>
          </div>
          {error && <div className="error-box">{error}</div>}
          <div className="chat-log" ref={chatLogRef}>
            {transcript.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                {m.content}
              </div>
            ))}
            {busy && (
              <div className="msg assistant">
                <span className="spinner" />
              </div>
            )}
          </div>
          <div className="composer">
            <textarea
              placeholder="Type your answer..."
              maxLength={3500}
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button className="btn btn-primary" disabled={busy} onClick={send}>
              Send
            </button>
          </div>
          <div className="row">
            <button className="btn btn-secondary" disabled={busy} onClick={generate}>
              Generate profile
            </button>
            <button className="btn btn-ghost" onClick={restart}>
              Start over
            </button>
          </div>
          <p className="hint">
            You can click Generate profile at any point once you feel the conversation has covered enough ground,
            you do not need to wait to be asked.
          </p>
        </div>
      )}

      {screen === "result" && (
        <div className="card">
          <div className="status-banner">Draft, pending Threesides review, not yet a finished document</div>
          <h1>
            {clientName || "Brand voice"}: <span className="accent">draft profile</span>
          </h1>
          <p>
            This is what came out of the conversation. Someone at Threesides will read through it, adjust anything
            that needs it, and fold it into the brand context before it is used on anything client-facing.
          </p>
          {error && <div className="error-box">{error}</div>}

          <div className="row" style={{ margin: "0 0 18px" }}>
            <button className="btn btn-primary" onClick={downloadCombined}>
              Download both (.zip)
            </button>
            {copyFlash && <span className="copy-feedback">{copyFlash}</span>}
          </div>

          <div className="section-block">
            <div className="section-head">
              <h3>Tone of voice guide (draft)</h3>
              <span className="section-actions">
                <button className="cta-link" onClick={() => copy("guide")}>
                  <span className="chev">{">"}</span>Copy
                </button>
                <button className="cta-link download" onClick={() => download("guide")}>
                  <span className="chev">{">"}</span>Download .md
                </button>
              </span>
            </div>
            <div className="guide-text">{guide}</div>
          </div>

          <div className="section-block">
            <div className="section-head">
              <h3>Structured profile</h3>
              <span className="section-actions">
                <button className="cta-link" onClick={() => copy("json")}>
                  <span className="chev">{">"}</span>Copy
                </button>
                <button className="cta-link download" onClick={() => download("json")}>
                  <span className="chev">{">"}</span>Download .json
                </button>
              </span>
            </div>
            <pre>{JSON.stringify(profile, null, 2)}</pre>
          </div>

          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn btn-secondary" onClick={() => setScreen("chat")}>
              Back to conversation
            </button>
            <button className="btn btn-ghost" onClick={restart}>
              Start a new client
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
