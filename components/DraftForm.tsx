"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/* 書きかけを端末に残す。閉じても消えないようにするためだけのもので、
   保存されるのはサーバに送ったときだけ（SPEC 6.1） */
export function DraftForm({
  action,
  draftKey,
  submitLabel,
  children,
}: {
  action: (formData: FormData) => void;
  draftKey: string;
  submitLabel: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [saved, setSaved] = useState(false);
  const key = `draft:${draftKey}`;

  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    try {
      const data = JSON.parse(localStorage.getItem(key) || "null");
      if (data)
        for (const [name, value] of Object.entries(data)) {
          const el = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
          if (el && !el.value) {
            el.value = String(value);
            grow(el);
          }
        }
    } catch {
      /* プライベートウィンドウなど。復元できなくても入力は続けられる */
    }
  }, [key]);

  function grow(el: HTMLElement) {
    if (el instanceof HTMLTextAreaElement) {
      el.style.height = "auto";
      el.style.height = `${Math.max(el.scrollHeight, 88)}px`;
    }
  }

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function onInput(e: React.FormEvent<HTMLFormElement>) {
    grow(e.target as HTMLElement);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const form = ref.current;
      if (!form) return;
      const data: Record<string, string> = {};
      for (const el of Array.from(form.elements)) {
        const f = el as HTMLInputElement | HTMLTextAreaElement;
        if ((f.type === "text" || f.tagName === "TEXTAREA") && f.name && f.value.trim()) data[f.name] = f.value;
      }
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch {
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 1700);
    }, 800);
  }

  return (
    <form
      ref={ref}
      className="form"
      action={action}
      onInput={onInput}
      onSubmit={() => {
        try {
          localStorage.removeItem(key);
        } catch {
          /* 消せなくても送信は通す */
        }
      }}
    >
      {children}
      <div className="formfoot">
        <span className={`saved${saved ? " on" : ""}`}>下書き保存</span>
        <button className="btn" type="submit">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
