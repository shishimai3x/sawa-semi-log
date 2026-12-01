import { authBypassOn } from "@/lib/auth";

/* ログインを外しているあいだ、全画面の最上部に出す。
   戻し忘れを防ぐためだけの帯なので、目立つままでいい */
export function BypassBanner() {
  if (!authBypassOn()) return null;
  return (
    <div className="bypass">
      <b>ログイン不要モード</b>
      <span>共同開発用。URLを知っている人は誰でも書き込めます。ゼミ生に配る前に切ってください。</span>
    </div>
  );
}
