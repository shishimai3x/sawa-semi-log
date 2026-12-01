"use client";

import { useState } from "react";

export function CopyLink({ url }: { url: string }) {
  const [label, setLabel] = useState("コピー");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setLabel("コピーした");
      setTimeout(() => setLabel("コピー"), 1800);
    } catch {
      // クリップボードが使えない環境では選択して手で取ってもらう
      const node = document.getElementById("issued-url");
      if (!node) return;
      const range = document.createRange();
      range.selectNodeContents(node);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      setLabel("選択したのでコピーして");
    }
  }

  return (
    <div className="linkbox">
      <code id="issued-url">{url}</code>
      <button type="button" className="btn sm" onClick={copy}>
        {label}
      </button>
    </div>
  );
}
