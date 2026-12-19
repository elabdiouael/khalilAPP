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
import { LIMITS, addMonths, expiryIsValid } from "../lib/rules";
import CornerEditor from "./CornerEditor";
import Guilloche from "./Guilloche";

const formatBytes = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;

const isFull = (quad: Quad) => quad.every((p, i) => p.x === FULL[i].x && p.y === FULL[i].y);

function warningsFor(result: Result): string[] {
  const list: string[] = [];
  if (result.upscaled)
    list.push("الجزء المختار أصغر من 400 بيكسل فتم تكبيره، وقد تظهر الكتابة غير واضحة. صوّر الجواز من مسافة أقرب.");
  if (result.padded)
    list.push("شكل الصورة طويل جدًا فأضيفت حواف بيضاء. اضبط الزوايا على صفحة الجواز فقط.");
  if (result.quality.blurry) list.push("الصورة تبدو ضبابية. ثبّت الهاتف وأعد التصوير.");
  if (result.quality.glare) list.push("توجد بقعة بيضاء قد تكون انعكاس ضوء. أبعد الجواز عن المصباح وأعد التصوير.");
  if (result.quality.dark) list.push("الصورة داكنة. أعد التصوير في ضوء النهار.");
  return list;
}

export default function PassportTool() {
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
        setError("تعذّر فتح هذا الملف. اختر صورة JPG أو PNG أو HEIC أو WebP.");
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
        const next = await adapt(source, quad);
        if (!cancelled) setResult({ ...next, url: URL.createObjectURL(next.blob) });
      } catch {
        if (!cancelled) {
          setResult(null);
          setError("تعذّر تجهيز الصورة. أعد اختيارها أو جرّب صورة أخرى.");
        }
      } finally {
        if (!cancelled) setWorking(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source, quad]);

  const url = result?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const warnings = result ? warningsFor(result) : [];

  return (
    <main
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

      <header>
        <h1>صورة جوازك بالمقاس المطلوب</h1>
        <p>اختر أي صورة لصفحة البيانات، وتحصل على ملف JPG جاهز للرفع. لا تغادر الصورة جهازك.</p>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!source ? (
        <button
          type="button"
          className="page"
          data-active={dragging || loading}
          disabled={loading}
          onClick={() => picker.current?.click()}
        >
          <Guilloche />
          <span className="portrait" aria-hidden="true" />
          <span className="invite">
            <strong>{loading ? "جارٍ فتح الصورة…" : "اختر صورة الجواز"}</strong>
            <span>أو اسحبها إلى هنا، أو الصقها</span>
          </span>
          <span className="mrz" aria-hidden="true" dir="ltr">
            <span>{"P<".padEnd(44, "<")}</span>
            <span>{"<".repeat(44)}</span>
          </span>
        </button>
      ) : (
        <div className="work">
          <section className="stage" data-active={dragging || loading} aria-label="ضبط الصورة">
            <p className="hint">اسحب الزوايا الأربع إلى حدود صفحة الجواز لقصّ الخلفية وتعديل الميلان.</p>
            <CornerEditor canvas={source.canvas} quad={quad} onChange={setQuad} />
            <div className="tools">
              <button
                type="button"
                onClick={() => {
                  setSource(rotateSource(source));
                  setQuad(rotateQuad(quad));
                }}
              >
                تدوير الصورة
              </button>
              <button type="button" disabled={isFull(quad)} onClick={() => setQuad(FULL)}>
                إلغاء القص
              </button>
              <button type="button" disabled={loading} onClick={() => picker.current?.click()}>
                {loading ? "جارٍ الفتح…" : "اختيار صورة أخرى"}
              </button>
            </div>
          </section>

          <section className="outcome" aria-label="النتيجة" aria-busy={working}>
            <div className="proof" data-stale={working}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
              {result && <img src={result.url} alt="الصورة بعد الضبط" />}
            </div>

            <dl>
              <Measure name="العرض" value={result && `${result.width} px`} rule="من 400 إلى 1200" />
              <Measure name="الطول" value={result && `${result.height} px`} rule="من 400 إلى 2000" />
              <Measure name="الحجم" value={result && formatBytes(result.blob.size)} rule="حتى 1 ميغابايت" />
              <Measure name="الصيغة" value={result && result.extension.toUpperCase()} rule="PNG أو JPG" />
            </dl>

            {result && !working ? (
              <a className="download" href={result.url} download={`passport.${result.extension}`}>
                تنزيل الصورة
              </a>
            ) : (
              <button type="button" className="download" disabled>
                {working ? "جارٍ الضبط…" : "تنزيل الصورة"}
              </button>
            )}

            <div aria-live="polite">
              {result?.untouched && (
                <p className="note">صورتك مطابقة للمقاس من البداية، فستنزل كما هي دون أي تغيير.</p>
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

      <div className="checks">
        <section>
          <h2>تأكد بنفسك قبل الرفع</h2>
          <ul>
            <li>كل البيانات ظاهرة، والسطران أسفل الصفحة كاملان.</li>
            <li>لا ظلال ولا طيات ولا انعكاس ضوء فوق الكتابة.</li>
            <li>الصورة أصلية. يضبط الموقع القصّ والاتجاه والمقاس والحجم فقط، ولا يعدّل الألوان أو البيانات.</li>
          </ul>
        </section>
        <Validity />
      </div>
    </main>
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

function Validity() {
  const [expiry, setExpiry] = useState("");
  const [arrival, setArrival] = useState("");
  const ready = expiry && arrival;
  const valid = ready && expiryIsValid(expiry, arrival);

  return (
    <section>
      <h2>صلاحية الجواز</h2>
      <div className="dates">
        <label>
          تاريخ انتهاء الجواز
          <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </label>
        <label>
          تاريخ الوصول إلى المملكة
          <input type="date" value={arrival} onChange={(e) => setArrival(e.target.value)} />
        </label>
      </div>
      <p className="verdict" data-valid={ready ? valid : undefined} aria-live="polite">
        {!ready ? (
          `يجب أن يبقى الجواز صالحًا ${LIMITS.minMonthsValid} أشهر على الأقل بعد وصولك.`
        ) : valid ? (
          "صلاحية الجواز كافية لهذا الموعد."
        ) : (
          <>
            الصلاحية غير كافية. يجب أن ينتهي الجواز في{" "}
            <bdi dir="ltr">{addMonths(arrival, LIMITS.minMonthsValid)}</bdi> أو بعده. جدّد الجواز أو قدّم موعد السفر.
          </>
        )}
      </p>
    </section>
  );
}
