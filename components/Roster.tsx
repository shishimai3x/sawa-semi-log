import { Avatar } from "./ui";

/* 誰が振り返りを書いて、誰が書いていないか。
   数だけ見せても書かれないので、名前と顔で出す（SPEC 6.5） */
export function Roster({
  members,
  written,
  meId,
}: {
  members: { id: string; name: string }[];
  written: Set<string>;
  meId: string;
}) {
  const done = members.filter((m) => written.has(m.id));
  const yet = members.filter((m) => !written.has(m.id));

  return (
    <div className="roster">
      <div className="bar">
        <span
          className="fill"
          style={{ width: `${members.length ? (done.length / members.length) * 100 : 0}%` }}
        />
      </div>
      <div className="who">
        {done.map((m) => (
          <span key={m.id} className="p done" title={`${m.name}：記入済み`}>
            <Avatar name={m.name} me={m.id === meId} />
            <b>{m.name}</b>
          </span>
        ))}
        {yet.map((m) => (
          <span key={m.id} className={`p yet${m.id === meId ? " self" : ""}`} title={`${m.name}：未記入`}>
            <Avatar name={m.name} />
            <b>{m.name}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
