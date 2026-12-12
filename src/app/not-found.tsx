import Link from "next/link";
import { LotusMark } from "@/components/gita/motifs";
import { APP_NAME, APP_NAME_EN } from "@/lib/gita/config";

/**
 * Branded 404 for the static export (built to 404.html): every dead link
 * lands on a page that still offers the app's navigation instead of a bare
 * "This page could not be found" dead end.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <LotusMark className="h-12 w-12" />
      <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.22em] text-saffron">
        404 · पन्ना नहीं मिला
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        यह रास्ता गीता सारथी में नहीं है
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
        जो पन्ना आप खोज रहे हैं वह यहाँ नहीं है — शायद लिंक पुराना हो गया है। ऐप के
        सभी दृश्य (होम, बातचीत, पढ़ें, दृश्य, कहानियाँ) मुख्य पन्ने पर मिलेंगे।
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          गीता सारथी खोलें
        </Link>
        <span className="rounded-xl border border-border px-5 py-2.5 text-sm text-muted-foreground">
          होम पर ही सभी दृश्य हैं — पढ़ें, दृश्य, कहानियाँ
        </span>
      </div>
      <p className="mt-10 text-[11px] text-muted-foreground">
        {APP_NAME} · {APP_NAME_EN} — श्लोक, कथा और आज का उदाहरण
      </p>
    </main>
  );
}
