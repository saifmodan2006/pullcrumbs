import { useEffect, useState } from "react";
import { age, type Item } from "../core/model.ts";
import { snoozed, type Private } from "./storage";
import { Rows } from "./common";
const day = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
export function notices(p: Private, items: Item[]) {
  const entries = p.store?.entries || {},
    today = day();
  const messages: {
    url: string;
    label: string;
    key: string;
    title: string;
    read: boolean;
  }[] = [];
  const add = (url: string, label: string, key: string, title: string) =>
    messages.push({
      url,
      label,
      key,
      title,
      read: !!p.store?.fields[`read-${key}`],
    });
  for (const [url, e] of Object.entries(entries)) {
    if (
      !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(pull|issues)\/\d+$/.test(
        url,
      ) ||
      e.archive === "yes" ||
      e.until > today
    )
      continue;
    for (const k of ["remind", "deadline"])
      if (e[k] && e[k] <= today)
        add(
          url,
          `${k === "remind" ? "Reminder" : "Deadline"} · ${e[k]}`,
          url + k + e[k],
          url.slice(19),
        );
  }
  for (const i of items) {
    const e = entries[i.url] || {};
    if (snoozed(i, e) || entries[i.repo]?.mute === "yes") continue;
    if (i.state === "Open" && age(i.updated) >= (p.store?.days || 14))
      add(
        i.url,
        `Inactive for ${age(i.updated)} days`,
        i.id + i.updated,
        i.title,
      );
    else if (i.state !== "Open" && age(i.updated) < 7)
      add(i.url, `${i.state} · updated this week`, i.id + i.updated, i.title);
  }
  return messages;
}
export function useDigest(user: string, p: Private, items: Item[]) {
  const messages = notices(p, items).filter((m) => !m.read);
  const f = p.store?.fields,
    count = messages.length,
    signature = messages.map((m) => m.key).join("|");
  useEffect(() => {
    if (
      f?.notify !== "yes" ||
      !count ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    )
      return;
    const now = new Date(),
      hour = now.getHours(),
      start = Number(f.quietStart || 22),
      end = Number(f.quietEnd || 8);
    if (
      start !== end &&
      (start < end ? hour >= start && hour < end : hour >= start || hour < end)
    )
      return;
    const key = `digest:${user}`,
      previous = localStorage.getItem(key);
    if (
      previous &&
      now.getTime() - Number(previous) < Number(f.frequency || 24) * 3600000
    )
      return;
    if (localStorage.getItem(`${key}-sent`) === signature) return;
    try {
      new Notification("PullCrumbs", {
        body: `${count} unread updates. Open your inbox to review.`,
        tag: key,
      });
      localStorage.setItem(key, String(now.getTime()));
      localStorage.setItem(`${key}-sent`, signature);
    } catch {}
  }, [user, f, count, signature]);
}
export function Inbox({
  p,
  items,
  open,
}: {
  p: Private;
  items: Item[];
  open: (i: Item) => void;
}) {
  const f = p.store?.fields ?? {},
    feed = notices(p, items),
    [status, say] = useState("");
  const recent = items.filter((i) => age(i.updated) < 7);
  return (
    <>
      <h2>Weekly digest</h2>
      <p>
        {recent.length} loaded PRs updated in the last seven days.{" "}
        {recent.filter((i) => i.merged && age(i.merged) < 7).length} merged this
        week.
      </p>
      <details>
        <summary>Notification preferences</summary>
        <p>
          Updates run when this workspace loads. No background monitoring. Quiet
          hours use local time.
        </p>
        <button
          type="button"
          onClick={async () => {
            if (f.notify === "yes") {
              p.field("notify", "");
              return;
            }
            if (
              "Notification" in window &&
              (await Notification.requestPermission()) === "granted"
            )
              p.field("notify", "yes");
            else say("Browser notifications unavailable or denied.");
          }}
        >
          {f.notify === "yes"
            ? "Turn off notifications"
            : "Enable browser digest"}
        </button>
        <p role="status">{status}</p>
        <div className="tools">
          {["quietStart", "quietEnd", "frequency"].map((k, j) => (
            <label key={k}>
              {["Quiet from", "Until", "Hours between digests"][j]}
              <select
                value={f[k] || ["22", "8", "24"][j]}
                onChange={(e) => p.field(k, e.target.value)}
              >
                {(j === 2
                  ? [1, 6, 12, 24, 168]
                  : Array.from({ length: 24 }, (_, i) => i)
                ).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </details>
      <h3>{feed.filter((m) => !m.read).length} unread</h3>
      {feed.map((m) => (
        <div key={m.key} className="line">
          <a className="grow" href={m.url}>
            <small>{m.label}</small>
            <br />
            {m.title} ↗
          </a>
          <button
            type="button"
            onClick={() => p.field(`read-${m.key}`, m.read ? "" : "yes")}
          >
            {m.read ? "Mark unread" : "Mark read"}
          </button>
          <button
            type="button"
            onClick={() =>
              p.edit(
                m.url,
                "until",
                new Date(Date.now() + 86400000).toISOString().slice(0, 10),
              )
            }
          >
            Snooze 1 day
          </button>
        </div>
      ))}
      <h3>Recently updated</h3>
      <Rows items={recent} open={open} />
    </>
  );
}
