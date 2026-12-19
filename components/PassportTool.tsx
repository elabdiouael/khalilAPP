"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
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
import { pop, rise, spring, stagger, swap } from "../lib/motion";
import type { Limits } from "../lib/rules";
import AnimatedWords, { split } from "./AnimatedWords";
import CornerEditor from "./CornerEditor";
import FolderTool from "./FolderTool";
import HoloCard from "./HoloCard";
import HoverFx from "./HoverFx";
import IslamicBackground from "./IslamicBackground";
import LimitsPanel, { useLimits } from "./LimitsPanel";
import Signature from "./Signature";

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
    <MotionConfig reducedMotion="user">
      <main>
        <IslamicBackground />
        <HoverFx />
        <Signature />
        <motion.header initial="hidden" animate="show" variants={stagger(0.08)}>
          <motion.div variants={rise}>
            <LangSwitch />
          </motion.div>
          <h1 key={lang}>
            <AnimatedWords words={split(t.title)} />
          </h1>
          <motion.p key={`intro-${lang}`} variants={rise} initial="hidden" animate="show" transition={{ delay: 0.35 }}>
            {t.intro}
          </motion.p>
        </motion.header>

        <motion.div
          className="modes"
          role="group"
          aria-label={t.modesLabel}
          initial="hidden"
          animate="show"
          variants={rise}
          transition={{ delay: 0.2 }}
        >
          {(["single", "folder"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
              {mode === m && <motion.span layoutId="mode-pill" className="pill" transition={spring} />}
              <span className="label">{m === "single" ? t.single : t.folder}</span>
            </button>
          ))}
        </motion.div>

        <LimitsPanel drafts={drafts} update={update} reset={reset} />

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={mode} variants={swap} initial="hidden" animate="show" exit="exit">
            {mode === "single" ? <SingleTool limits={limits} /> : <FolderTool limits={limits} />}
          </motion.div>
        </AnimatePresence>

        <motion.section
          className="checks"
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
          variants={stagger(0.09)}
        >
          <motion.h2 variants={rise}>{t.checksTitle}</motion.h2>
          <ul>
            {t.checks.map((line) => (
              <motion.li key={line} variants={rise}>
                {line}
              </motion.li>
            ))}
          </ul>
        </motion.section>
      </main>
    </MotionConfig>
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

      <AnimatePresence>
        {error && (
          <motion.p key="error" className="error" role="alert" variants={pop} initial="hidden" animate="show" exit="exit">
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {!source ? (
        <HoloCard active={dragging} loading={loading} onPick={() => picker.current?.click()} />
      ) : (
        <motion.div className="work" initial="hidden" animate="show" variants={stagger(0.1)}>
          <motion.section variants={rise} className="stage" data-active={dragging || loading} aria-label={t.stageLabel}>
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
          </motion.section>

          <motion.section variants={rise} className="outcome" aria-label={t.outcomeLabel} aria-busy={working}>
            <div className="proof" data-stale={working}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
              <AnimatePresence mode="popLayout">
                {result && (
                  <motion.img
                    key={result.url}
                    src={result.url}
                    alt={t.proofAlt}
                    initial={{ opacity: 0, scale: 0.92, rotate: -2 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={spring}
                  />
                )}
              </AnimatePresence>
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
                <motion.ul className="warnings" initial="hidden" animate="show" variants={stagger(0.07)}>
                  {warnings.map((w) => (
                    <motion.li key={w} variants={rise}>
                      {w}
                    </motion.li>
                  ))}
                </motion.ul>
              )}
            </div>
          </motion.section>
        </motion.div>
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
