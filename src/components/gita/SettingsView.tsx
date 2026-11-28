"use client";

import { useRef } from "react";
import { useTheme } from "next-themes";
import {
  AlertTriangle,
  Database,
  Download,
  Info,
  Languages,
  Palette,
  ShieldCheck,
  Trash2,
  Type,
  Upload,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useContent } from "./ContentProvider";
import { UI, useT } from "@/lib/gita/strings";
import { useGitaStore, type FontScale, type Lang, type ThemeMode } from "@/lib/gita/store";
import { APP_VERSION, CONTENT_VERSION } from "@/lib/gita/config";
import { cn } from "@/lib/utils";

function Section({
  title,
  body,
  icon,
  children,
}: {
  title: string;
  body?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-saffron/10 text-saffron">
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold">{title}</h3>
          {body && <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{body}</p>}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid gap-1 rounded-xl bg-muted p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          onClick={() => onChange(opt.value)}
          aria-pressed={value === opt.value}
          className={cn(
            "rounded-lg px-2 py-2 text-[12px] font-medium transition-all",
            value === opt.value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsView() {
  const { lang, t } = useT();
  const { index } = useContent();
  const {
    theme,
    fontScale,
    ttsRate,
    ttsGender,
    aiPolish,
    aiKey,
    setLang,
    setTheme,
    setFontScale,
    setTtsRate,
    setTtsGender,
    setAiPolish,
    setAiKey,
    exportData,
    importData,
    resetAll,
  } = useGitaStore();
  const { setTheme: applyTheme } = useTheme();
  const fileRef = useRef<HTMLInputElement>(null);

  function changeTheme(next: ThemeMode) {
    setTheme(next);
    applyTheme(next);
  }

  function handleExport() {
    const data = exportData();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gita-sarathi-backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(t(UI.settings.copied));
  }

  async function handleImport(file: File) {
    const text = await file.text();
    const ok = importData(text);
    if (ok) toast.success(t(UI.settings.imported));
    else toast.error(t(UI.settings.importFailed));
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-5">
      <div className="space-y-3">
        <Section icon={<Languages className="h-4 w-4" />} title={t(UI.settings.language)} body={t(UI.settings.languageBody)}>
          <Segmented<Lang>
            value={lang}
            onChange={setLang}
            options={[
              { value: "hi", label: "हिन्दी" },
              { value: "en", label: "English" },
            ]}
          />
        </Section>

        <Section icon={<Palette className="h-4 w-4" />} title={t(UI.settings.appearance)}>
          <Segmented<ThemeMode>
            value={theme}
            onChange={changeTheme}
            options={[
              { value: "light", label: t(UI.settings.light) },
              { value: "dark", label: t(UI.settings.dark) },
              { value: "system", label: t(UI.settings.system) },
            ]}
          />
        </Section>

        <Section icon={<Type className="h-4 w-4" />} title={t(UI.settings.fontSize)}>
          <Segmented<FontScale>
            value={fontScale}
            onChange={setFontScale}
            options={[
              { value: 0, label: t(UI.settings.small) },
              { value: 1, label: t(UI.settings.medium) },
              { value: 2, label: t(UI.settings.large) },
            ]}
          />
        </Section>

        <Section icon={<Volume2 className="h-4 w-4" />} title={t(UI.settings.speech)} body={t(UI.settings.speechBody)}>
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="text-[12px] font-medium">{t(UI.settings.speed)}</Label>
                <span className="text-[11px] text-muted-foreground">{ttsRate.toFixed(2)}x</span>
              </div>
              <Slider
                value={[ttsRate]}
                min={0.6}
                max={1.4}
                step={0.05}
                onValueChange={([v]) => setTtsRate(v)}
                aria-label={t(UI.settings.speed)}
              />
            </div>
            <div>
              <Label className="mb-2 block text-[12px] font-medium">{t(UI.settings.voice)}</Label>
              <Segmented<"female" | "male">
                value={ttsGender}
                onChange={setTtsGender}
                options={[
                  { value: "female", label: t(UI.settings.female) },
                  { value: "male", label: t(UI.settings.male) },
                ]}
              />
            </div>
          </div>
        </Section>

        <Section icon={<ShieldCheck className="h-4 w-4" />} title={t(UI.settings.aiSection)} body={t(UI.settings.aiBody)}>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="ai-polish" className="text-[13px] font-medium">
                AI polish
              </Label>
              <Switch id="ai-polish" checked={aiPolish} onCheckedChange={setAiPolish} />
            </div>
            <div className={cn("space-y-2 transition-opacity", !aiPolish && "pointer-events-none opacity-50")}>
              <Label htmlFor="ai-key" className="text-[12px] font-medium">
                {t(UI.settings.aiKeyLabel)}
              </Label>
              <Input
                id="ai-key"
                type="password"
                value={aiKey}
                onChange={(e) => setAiKey(e.target.value)}
                placeholder={t(UI.settings.aiKeyPlaceholder)}
                disabled={!aiPolish}
                className="h-10 rounded-xl text-sm"
              />
              <p className="text-[11px] text-muted-foreground">{t(UI.settings.aiStoredLocally)}</p>
            </div>
          </div>
        </Section>

        <Section icon={<Database className="h-4 w-4" />} title={t(UI.settings.data)}>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="rounded-full" onClick={handleExport}>
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {t(UI.settings.export)}
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => fileRef.current?.click()}>
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              {t(UI.settings.import)}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImport(file);
                e.target.value = "";
              }}
            />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="rounded-full border-destructive/40 text-destructive hover:bg-destructive/10">
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  {t(UI.settings.reset)}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent aria-describedby={undefined}>
                <AlertDialogHeader>
                  <AlertDialogTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    {t(UI.settings.reset)}
                  </AlertDialogTitle>
                  <AlertDialogDescription>{t(UI.settings.resetConfirm)}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t(UI.common.close)}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      resetAll();
                      toast.success(t(UI.settings.erased));
                    }}
                  >
                    {t(UI.settings.confirmReset)}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </Section>

        <Section icon={<Info className="h-4 w-4" />} title={t(UI.settings.about)} body={t(UI.settings.aboutBody)}>
          <dl className="space-y-1.5 text-[12px]">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t(UI.settings.version)}</dt>
              <dd className="font-medium">{APP_VERSION}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t(UI.settings.contentVersion)}</dt>
              <dd className="font-medium">{index?.content_version ?? CONTENT_VERSION}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{t(UI.settings.verify)}</dt>
              <dd className="font-medium text-saffron">{index?.verified ? "Verified" : "Pending review"}</dd>
            </div>
          </dl>
          <div className="mt-3 rounded-xl border border-saffron/30 bg-saffron/[0.06] p-3">
            <p className="text-[11px] font-medium text-saffron">{t(UI.settings.accuracy)}</p>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t(UI.settings.accuracyBody)}</p>
            <p className="mt-2 text-[12px] leading-5 text-muted-foreground">{t(UI.settings.verifyBody)}</p>
          </div>
        </Section>
      </div>
    </div>
  );
}
