"use client";

import { useEffect, useRef, useState } from "react";
import { fromDrop, fromInput, isImage, processAll, rootName, type Entry, type Outcome } from "../lib/batch";
import type { Limits } from "../lib/rules";

const formatBytes = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;

type Done = { url: string; name: string; outcomes: Outcome[]; limits: Limits; empty: boolean };

export default function FolderTool({ limits }: { limits: Limits }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const folderPicker = useRef<HTMLInputElement>(null);
  const filesPicker = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);

  // React does not know the folder attribute, so it is set directly.
  useEffect(() => {
    folderPicker.current?.setAttribute("webkitdirectory", "");
  }, []);

  const url = done?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  useEffect(() => () => controller.current?.abort(), []);

  const choose = (list: Entry[]) => {
    controller.current?.abort();
    setProgress(null);
    setDone(null);
    setError(list.some(isImage) ? "" : "لا توجد صور في ما اخترته. اختر مجلدًا فيه صور JPG أو PNG أو HEIC أو WebP.");
    setEntries(list.some(isImage) ? list : null);
  };

  const start = async () => {
    if (!entries) return;
    const job = new AbortController();
    controller.current = job;
    setDone(null);
    setError("");
    setProgress({ done: 0, total: entries.filter(isImage).length, current: "" });
    const used = limits;
    try {
      const { zip, outcomes } = await processAll(entries, used, {
        signal: job.signal,
        onProgress: (d, total, current) => setProgress({ done: d, total, current }),
      });
      if (job.signal.aborted) return;
      setDone({
        url: zip ? URL.createObjectURL(zip) : "",
        name: `${rootName(entries) ?? "images"}-ready.zip`,
        outcomes,
        limits: used,
        empty: !zip,
      });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError("توقف الضبط بسبب خطأ غير متوقع. أعد المحاولة، أو جرّب مجلدًا أصغر.");
    } finally {
      if (controller.current === job) {
        controller.current = null;
        setProgress(null);
      }
    }
  };

  const cancel = () => {
    controller.current?.abort();
    controller.current = null;
    setProgress(null);
  };

  const images = entries?.filter(isImage).length ?? 0;
  const others = (entries?.length ?? 0) - images;
  const root = entries ? rootName(entries) : null;
  const stale =
    done && (Object.keys(limits) as (keyof Limits)[]).some((k) => limits[k] !== done.limits[k]);

  const count = (status: Outcome["status"]) => done?.outcomes.filter((o) => o.status === status).length ?? 0;
  const problems = done?.outcomes.filter((o) => o.status === "failed" || o.status === "too-big") ?? [];
  const untouched = done?.outcomes.filter((o) => o.status === "done" && o.untouched).length ?? 0;

  return (
    <div className="folder">
      <input
        ref={folderPicker}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) choose(fromInput(e.target.files));
          e.target.value = "";
        }}
      />
      <input
        ref={filesPicker}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) choose(fromInput(e.target.files));
          e.target.value = "";
        }}
      />

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div
        className="dropzone"
        data-active={dragging}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragging(false);
          if (progress) return;
          try {
            choose(await fromDrop(e.dataTransfer.items));
          } catch {
            setError("تعذّرت قراءة المجلد. اختره بزر «اختر مجلدًا» بدل السحب.");
          }
        }}
      >
        <p className="dropzone-title">
          {entries ? (
            <>
              {root ? (
                <>
                  المجلد <bdi className="name">{root}</bdi>:{" "}
                </>
              ) : null}
              {images} صورة
              {others > 0 && <span className="muted">، و {others} ملف آخر لن يُضاف إلى الملف المضغوط</span>}
            </>
          ) : (
            "اختر مجلدًا فيه صور، أو اسحبه إلى هنا"
          )}
        </p>
        <p className="muted">
          تخرج الصور في ملف ZIP بنفس ترتيب المجلدات، وكل صورة بالمقاسات أعلاه. لا تغادر الصور جهازك.
        </p>
        <div className="actions">
          <button type="button" className="primary" disabled={!!progress} onClick={() => folderPicker.current?.click()}>
            {entries ? "اختر مجلدًا آخر" : "اختر مجلدًا"}
          </button>
          <button type="button" disabled={!!progress} onClick={() => filesPicker.current?.click()}>
            أو اختر عدة صور
          </button>
        </div>
      </div>

      {entries && !progress && (!done || stale) && (
        <button type="button" className="download" onClick={start}>
          {stale ? "تغيّرت المقاسات، أعد ضبط الصور" : `اضبط ${images} صورة`}
        </button>
      )}

      {progress && (
        <div className="progress" aria-live="polite">
          <div className="progress-line">
            <span>
              جارٍ الضبط <bdi dir="ltr">{`${progress.done} / ${progress.total}`}</bdi>
            </span>
            <button type="button" onClick={cancel}>
              إيقاف
            </button>
          </div>
          <progress max={progress.total} value={progress.done} />
          {progress.current && (
            <bdi className="current" dir="ltr">
              {progress.current}
            </bdi>
          )}
        </div>
      )}

      {done && !progress && (
        <section className="summary" aria-label="النتيجة" aria-live="polite">
          {done.empty ? (
            <p className="error">لم تُضبط أي صورة. تأكد أن الملفات صور سليمة.</p>
          ) : (
            <a className="download" data-stale={!!stale} href={done.url} download={done.name}>
              تنزيل <bdi dir="ltr">{done.name}</bdi>
            </a>
          )}
          <ul className="tally">
            <li>
              <strong>{count("done")}</strong> صورة مطابقة
              {untouched > 0 && <span className="muted"> ({untouched} كانت مطابقة فبقيت كما هي)</span>}
            </li>
            {count("too-big") > 0 && (
              <li className="bad">
                <strong>{count("too-big")}</strong> صورة بقيت أكبر من الحجم المسموح
              </li>
            )}
            {count("failed") > 0 && (
              <li className="bad">
                <strong>{count("failed")}</strong> صورة تعذّر فتحها
              </li>
            )}
            {count("skipped") > 0 && (
              <li className="muted">
                <strong>{count("skipped")}</strong> ملف ليس صورة لم يُضف
              </li>
            )}
          </ul>
          {problems.length > 0 && (
            <details>
              <summary>عرض الصور التي فيها مشكل</summary>
              <ul className="problems">
                {problems.map((o) => (
                  <li key={o.path}>
                    <bdi dir="ltr">{o.path}</bdi>
                    <span>
                      {o.status === "failed"
                        ? "ملف تالف أو صيغة غير مدعومة"
                        : `${o.width}×${o.height} px، ${formatBytes(o.bytes)}. كبّر الحجم المسموح أو صغّر أقل عرض وطول.`}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
