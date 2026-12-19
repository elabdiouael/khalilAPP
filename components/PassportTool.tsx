"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FULL,
  adapt,
  loadSource,
  rotateQuad,
  rotateSource,
  type Quad,
  type Result,
  type Source,
} from "../lib/image";
import { LangSwitch, useT, type Dict } from "../lib/i18n";
import type { Limits } from "../lib/rules";
import AnimatedWords, { split } from "./AnimatedWords";
import CornerEditor from "./CornerEditor";
import FolderTool from "./FolderTool";
import HoloCard from "./HoloCard";
import LimitsPanel, { useLimits } from "./LimitsPanel";

const formatBytes = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;

const isFull = (quad: Quad) => quad.every((p, i) => p.x === FULL[i].x && p.y === FULL[i].y);

function warningsFor(result: Result, limits: Limits, t: Dict): string[] {
  const list: string[] = [];
  if (!result.fits) list.push(t.notFit(limits.maxKB));
  if (result.upscaled) list.push(t.upscaled);
  if (result.padded) list.push(t.padded);
  if (result.quality.blurry) list.push(t.blurry);
  if (result.quality.glare) list.push(t.glare);
  if (result.quality.dark) list.push(t.dark);
  return list;
}

type Mode = "single" | "folder";

export default function PassportTool() {
  const { t, lang } = useT();
  const { limits, drafts, update, reset } = useLimits();
  const [mode, setMode] = useState<Mode>("single");

  return (
    <main>
      <header>
        <LangSwitch />
        <h1 key={lang}>
          <AnimatedWords words={split(t.title)} />
        </h1>
        <p>{t.intro}</p>
      </header>

      <div className="modes" role="group" aria-label={t.modesLabel}>
        <button type="button" aria-pressed={mode === "single"} onClick={() => setMode("single")}>
          {t.single}
        </button>
        <button type="button" aria-pressed={mode === "folder"} onClick={() => setMode("folder")}>
          {t.folder}
        </button>
      </div>

      <LimitsPanel drafts={drafts} update={update} reset={reset} />

      {mode === "single" ? <SingleTool limits={limits} /> : <FolderTool limits={limits} />}

      <section className="checks">
        <h2>{t.checksTitle}</h2>
        <ul>
          {t.checks.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function SingleTool({ limits }: { limits: Limits }) {
  const { t } = useT();
  const text = useRef(t);
  text.current = t;
  const [source, setSource] = useState<Source | null>(null);
  const [quad, setQuad] = useState<Quad>(FULL);
  const [result, setResult] = useState<(Result & { url: string }) | null>(null);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  const open = useCallback(async (file?: File | null) => {
    if (!file) return;
    const ticket = ++latest.current;
    setError("");
    setLoading(true);
    try {
      const next = await loadSource(file);
      if (ticket !== latest.current) return;
      setResult(null);
      setWorking(true);
      setQuad(FULL);
      setSource(next);
    } catch {
      if (ticket === latest.current)
        setError(text.current.openError);
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = event.clipboardData?.files[0];
      if (file) void open(file);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [open]);

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    setWorking(true);
    const timer = setTimeout(async () => {
      try {
        const next = await adapt(source, quad, limits);
        if (!cancelled) setResult({ ...next, url: URL.createObjectURL(next.blob) });
      } catch {
        if (!cancelled) {
          setResult(null);
          setError(text.current.adaptError);
        }
      } finally {
        if (!cancelled) setWorking(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source, quad, limits]);

  const url = result?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const warnings = result ? warningsFor(result, limits, t) : [];

  return (
    <div
      className="single"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void open(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={picker}
        type="file"
        accept="image/*,.heic,.heif"
        hidden
        onChange={(e) => {
          void open(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!source ? (
        <HoloCard active={dragging} loading={loading} onPick={() => picker.current?.click()} />
      ) : (
        <div className="work">
          <section className="stage" data-active={dragging || loading} aria-label={t.stageLabel}>
            <p className="hint">{t.editorHint}</p>
            <CornerEditor canvas={source.canvas} quad={quad} onChange={setQuad} />
            <div className="tools">
              <button
                type="button"
                onClick={() => {
                  setSource(rotateSource(source));
                  setQuad(rotateQuad(quad));
                }}
              >
                {t.rotate}
              </button>
              <button type="button" disabled={isFull(quad)} onClick={() => setQuad(FULL)}>
                {t.uncrop}
              </button>
              <button type="button" disabled={loading} onClick={() => picker.current?.click()}>
                {loading ? t.opening : t.another}
              </button>
            </div>
          </section>

          <section className="outcome" aria-label={t.outcomeLabel} aria-busy={working}>
            <div className="proof" data-stale={working}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
              {result && <img src={result.url} alt={t.proofAlt} />}
            </div>

            <dl>
              <Measure name={t.width} value={result && `${result.width} px`} rule={t.range(limits.minWidth, limits.maxWidth)} />
              <Measure name={t.height} value={result && `${result.height} px`} rule={t.range(limits.minHeight, limits.maxHeight)} />
              <Measure name={t.size} value={result && formatBytes(result.blob.size)} rule={t.upTo(limits.maxKB)} />
              <Measure name={t.format} value={result && result.extension.toUpperCase()} rule={t.formats} />
            </dl>

            {result && !working ? (
              <a className="download" href={result.url} download={`passport.${result.extension}`}>
                {t.download}
              </a>
            ) : (
              <button type="button" className="download" disabled>
                {working ? t.adjusting : t.download}
              </button>
            )}

            <div aria-live="polite">
              {result?.untouched && (
                <p className="note">{t.untouched}</p>
              )}
              {warnings.length > 0 && (
                <ul className="warnings">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Measure({ name, value, rule }: { name: string; value: string | null; rule: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <bdi dir="ltr">{value ?? "…"}</bdi>
        <span>{rule}</span>
      </dd>
    </div>
  );
}
