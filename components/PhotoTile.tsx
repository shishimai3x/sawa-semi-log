"use client";

import { useState } from "react";

/* Google Drive は「フォルダ」のサムネイルを出せないが、個別ファイルなら
   thumbnail エンドポイントで画像を引ける。引けたら写真として見せ、
   駄目ならリンクカードに戻す。*/
function driveThumb(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/(^|\.)google\.com$/.test(u.hostname)) return null;
    const m = u.pathname.match(/\/file\/d\/([\w-]{20,})/) || u.pathname.match(/\/d\/([\w-]{20,})/);
    const id = m?.[1] ?? u.searchParams.get("id");
    if (!id) return null;
    return `https://drive.google.com/thumbnail?id=${id}&sz=w640`;
  } catch {
    return null;
  }
}

export function PhotoTile({
  url,
  label,
  consent,
  children,
}: {
  url: string;
  label: string | null;
  consent: boolean;
  children?: React.ReactNode;
}) {
  const thumb = driveThumb(url);
  const [failed, setFailed] = useState(false);
  const showImage = thumb && !failed;

  let host = "リンク";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* 壊れたURLでもカードは出す */
  }

  return (
    <figure className={`ptile${showImage ? " has-img" : ""}`}>
      <a className="shot" href={url} target="_blank" rel="noopener noreferrer">
        {showImage ? (
          <img src={thumb} alt={label ?? "写真"} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        ) : (
          <span className="ph-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="5" width="18" height="14" rx="2.5" />
              <circle cx="8.5" cy="10" r="1.6" />
              <path d="m4 17 4.5-4.5 3 3L15 12l5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
        <span className={`flag ${consent ? "ok" : "no"}`}>{consent ? "確認済" : "未確認"}</span>
      </a>
      <figcaption>
        <span className="n">{label || "写真アルバム"}</span>
        <span className="h">{host} ↗</span>
      </figcaption>
      {children ? <div className="acts">{children}</div> : null}
    </figure>
  );
}
