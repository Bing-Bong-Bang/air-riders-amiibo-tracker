// =============================================================
// Log race page, side panel:
//   - "This setup": how the exact setup being logged is doing
//   - the recent race list: click a race to fix it, tick several to fix
//     them together, and races whose time doesn't fit are flagged
// =============================================================

import { useState } from "react";
import { getAllByIndex } from "../db/database";
import { deleteRace, setRaceIncluded } from "../db/repo";
import { detectableDifferenceMs, distributionStats, formatGameTime } from "../domain/schema";
import type { ID, Millis, Race, RaceEntry, Session } from "../domain/schema";
import { useLiveQuery } from "../hooks/useLiveQuery";
import { racerLabel } from "../hooks/useReference";
import type { Reference } from "../hooks/useReference";
import { navigate } from "../lib/router";
import { SaveErrorNotice } from "../components/form";
import { Button, Card, CardHeader, cx } from "../components/ui";
import { RaceFixPanel } from "../components/RaceFix";

export interface Setup { profileId: ID; riderId: ID; machineId: ID }

const STATUS: Record<RaceEntry["status"], string> = { finished: "Finished", retired: "Retired", dnf: "DNF", dq: "DQ" };
const secs = (ms: number) => `${(Math.abs(ms) / 1000).toFixed(2)}s`;

/** Counted, timed amiibo results of one format, keyed by course + amiibo + rider + machine. */
type Key = string;
const keyOf = (stageId: ID, e: RaceEntry): Key =>
  e.racer.kind === "amiibo" ? `${stageId}|${e.racer.profileId}|${e.riderId}|${e.machineId}` : "";
const countsIn = (r: Race, e: RaceEntry) => r.includeInStats && e.includeInStats && e.status === "finished" && e.finishTimeMs !== null;

function setupTimes(races: Race[]): Map<Key, { race: Race; ms: Millis }[]> {
  const map = new Map<Key, { race: Race; ms: Millis }[]>();
  for (const r of [...races].sort((a, b) => a.racedAt.localeCompare(b.racedAt))) {
    for (const e of r.entries) {
      const k = keyOf(r.stageId, e);
      if (!k || !countsIn(r, e)) continue;
      const list = map.get(k) ?? [];
      list.push({ race: r, ms: e.finishTimeMs as Millis });
      map.set(k, list);
    }
  }
  return map;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Does this time look like it was logged under the wrong course or
 * machine? Flags times more than 6% off the setup's usual (5+ races), and
 * says which other course or machine it fits, if one fits well.
 */
function oddNote(race: Race, e: RaceEntry, times: Map<Key, { race: Race; ms: Millis }[]>, ref_: Reference): string | null {
  if (e.racer.kind !== "amiibo" || e.finishTimeMs === null || e.status !== "finished") return null;
  const t = e.finishTimeMs;
  const own = (times.get(keyOf(race.stageId, e)) ?? []).filter(x => x.race.id !== race.id).map(x => x.ms);
  if (own.length < 5) return null;
  const usual = median(own);
  const off = t / usual - 1;
  if (Math.abs(off) < 0.06) return null;
  const pid = e.racer.profileId;
  let best: { label: string; err: number } | null = null;
  for (const [k, list] of times) {
    const [stage, profile, rider, machine] = k.split("|");
    if (profile !== pid || rider !== e.riderId || list.length < 3) continue;
    const sameStage = stage === race.stageId, sameMachine = machine === e.machineId;
    if (sameStage === sameMachine) continue; // exactly one thing different
    const err = Math.abs(t / median(list.map(x => x.ms)) - 1);
    const label = sameStage ? ref_.machineById.get(machine)?.name ?? "?" : ref_.stageById.get(stage)?.name ?? "?";
    if (err < 0.025 && (!best || err < best.err)) best = { label, err };
  }
  const how = `${(Math.abs(off) * 100).toFixed(0)}% ${off < 0 ? "faster" : "slower"} than usual for this setup`;
  return best ? `${how}. It fits ${best.label} — logged under the wrong one?` : `${how}. Typo?`;
}

// -------------------------------------------------------------
// This setup
// -------------------------------------------------------------

function Sparkline({ times, usual }: { times: Millis[]; usual: Millis }) {
  if (times.length < 2) return null;
  const w = 256, h = 44, pad = 4;
  const lo = Math.min(...times, usual), hi = Math.max(...times, usual);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (times.length - 1);
  const y = (v: number) => pad + ((v - lo) / span) * (h - 2 * pad); // faster = higher up
  const pts = times.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-11 w-full" role="img" aria-label={`Last ${times.length} times; higher is faster`}>
      <line x1={pad} x2={w - pad} y1={y(usual)} y2={y(usual)} className="stroke-night-600" strokeWidth={1} strokeDasharray="3 3" />
      <polyline points={pts} fill="none" className="stroke-air-400" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(times.length - 1)} cy={y(times[times.length - 1])} r={3.5} className="fill-air-400" />
    </svg>
  );
}

function SetupCard({ setup, stageId, times, session, ref_ }: {
  setup: Setup; stageId: ID; times: Map<Key, { race: Race; ms: Millis }[]>; session: Session | null; ref_: Reference;
}) {
  const profile = ref_.profileById.get(setup.profileId);
  if (!profile || !setup.machineId || !stageId) return null;
  const riderId = setup.riderId || profile.riderId;
  const list = times.get(`${stageId}|${profile.id}|${riderId}|${setup.machineId}`) ?? [];
  const title = `${racerLabel(ref_, profile.id, riderId)} · ${ref_.machineById.get(setup.machineId)?.name ?? "?"}`;
  const where = ref_.stageById.get(stageId)?.name ?? "";
  if (!list.length) {
    return (
      <Card>
        <CardHeader title="This setup" subtitle={`${title} on ${where}`} />
        <p className="text-sm text-night-400">No counted races with this setup here yet. The first one starts its record.</p>
      </Card>
    );
  }
  const ms = list.map(x => x.ms);
  const d = distributionStats(ms)!;
  const inSession = session ? list.filter(x => x.race.sessionId === session.id).length : 0;
  const last = ms[ms.length - 1];
  const others = ms.slice(0, -1);
  const vsUsual = others.length >= 3 ? last - median(others) : null;
  const sd = d.stdDevMs;
  const provable = sd !== null && ms.length >= 3 ? detectableDifferenceMs(sd, ms.length) : null;
  const provableNext = sd !== null && ms.length >= 3 ? detectableDifferenceMs(sd, ms.length + 10) : null;

  return (
    <Card>
      <CardHeader title="This setup" subtitle={`${title} on ${where}`} />
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-night-850 px-2 py-2">
          <dt className="text-xs text-night-400">Races</dt>
          <dd className="font-mono text-lg font-semibold tabular">{ms.length}</dd>
          {session && <dd className="text-[11px] text-night-400">{inSession} this session</dd>}
        </div>
        <div className="rounded-lg bg-night-850 px-2 py-2">
          <dt className="text-xs text-night-400">Usual</dt>
          <dd className="font-mono text-lg font-semibold tabular">{formatGameTime(d.medianMs)}</dd>
          {d.cvPct !== null && <dd className="text-[11px] text-night-400">±{d.cvPct.toFixed(1)}%</dd>}
        </div>
        <div className="rounded-lg bg-night-850 px-2 py-2">
          <dt className="text-xs text-night-400">Best</dt>
          <dd className="font-mono text-lg font-semibold tabular">{formatGameTime(d.bestMs)}</dd>
        </div>
      </dl>
      <Sparkline times={ms.slice(-20)} usual={d.medianMs} />
      <div className="mt-2 space-y-1 text-sm text-night-300">
        <p>
          Last race: <span className="font-mono tabular">{formatGameTime(last)}</span>
          {vsUsual !== null && (Math.abs(vsUsual) < 50 ? ", right on its usual." : `, ${secs(vsUsual)} ${vsUsual < 0 ? "faster" : "slower"} than usual.`)}
        </p>
        {provable !== null && provableNext !== null && (
          <p className="text-xs text-night-400">
            With {ms.length} races, it can show a gap of about {secs(provable)} against another setup with as many. 10 more would get that to {secs(provableNext)}.
          </p>
        )}
      </div>
    </Card>
  );
}

// -------------------------------------------------------------
// Race list
// -------------------------------------------------------------

const PAGE = 15;

export function LogSidebar({ formatId, stageId, setup, ref_, highlightId, session }: {
  formatId: ID; stageId: ID; setup: Setup; ref_: Reference; highlightId: ID | null; session: Session | null;
}) {
  const { data } = useLiveQuery(async () => (formatId ? getAllByIndex("races", "formatId", formatId) : []), [formatId], ["races"]);
  const [open, setOpen] = useState<ID | null>(null);
  const [picked, setPicked] = useState<ID[]>([]);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [fixing, setFixing] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const all = data ?? [];
  const times = setupTimes(all);
  const races = all.filter(r => (session ? r.sessionId === session.id : r.stageId === stageId))
    .sort((a, b) => b.racedAt.localeCompare(a.racedAt));
  const visible = races.slice(0, shown);
  const pickedRaces = races.filter(r => picked.includes(r.id));

  const who = (e: RaceEntry) => `${e.racer.kind === "amiibo" ? racerLabel(ref_, e.racer.profileId, e.riderId) : "Player"} · ${ref_.machineById.get(e.machineId)?.name ?? "?"}`;
  const act = async (fn: () => Promise<void>) => { setError(null); try { await fn(); } catch (err) { setError(err); } };
  const toggle = (i: number, shift: boolean) => {
    const id = visible[i].id;
    if (shift && anchor !== null) {
      const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
      const range = visible.slice(a, b + 1).map(r => r.id);
      setPicked(prev => [...new Set([...prev, ...range])]);
    } else {
      setPicked(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    }
    setAnchor(i);
    setNote(null);
  };

  return (
    <div className="space-y-4">
      <SetupCard setup={setup} stageId={stageId} times={times} session={session} ref_={ref_} />
      <Card>
        <CardHeader
          title={session ? session.name : ref_.stageById.get(stageId)?.name ?? "Recent races"}
          subtitle={`${races.length} race${races.length === 1 ? "" : "s"} ${session ? "in this session" : "here in this format"} · click one to fix it, tick several to fix together (Shift-click ticks a run)`}
        />
        {note && <p className="mb-3 rounded-lg bg-ok-400/10 px-3 py-2 text-sm text-ok-400">{note}</p>}
        <SaveErrorNotice error={error} />
        {picked.length > 0 && !fixing && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-air-500/10 px-3 py-2 text-sm">
            <span className="font-semibold">{picked.length} ticked</span>
            <Button variant="primary" className="px-3 py-1" onClick={() => setFixing(true)}>Fix…</Button>
            <Button variant="ghost" className="px-2 py-1" onClick={() => { setPicked([]); setAnchor(null); }}>Clear</Button>
          </div>
        )}
        {fixing && pickedRaces.length > 0 && (
          <div className="mb-3">
            <RaceFixPanel compact races={pickedRaces} ref_={ref_}
              onCancel={() => setFixing(false)}
              onDone={n => { setFixing(false); setPicked([]); setAnchor(null); setNote(`Fixed ${n} race${n === 1 ? "" : "s"}.`); }} />
          </div>
        )}
        {races.length === 0 ? (
          <p className="text-sm text-night-400">Nothing logged here yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {visible.map((r, i) => {
              const odd = r.entries.map(e => oddNote(r, e, times, ref_)).find(Boolean);
              const isOpen = open === r.id;
              return (
                <li key={r.id} className={cx("rounded-lg text-sm", r.id === highlightId ? "bg-ok-400/10 ring-1 ring-ok-400/40" : "bg-night-850", picked.includes(r.id) && "ring-1 ring-air-400/60")}>
                  <div className="flex items-start gap-2 px-2 py-2">
                    <input type="checkbox" aria-label="Tick this race" checked={picked.includes(r.id)}
                      onChange={() => undefined} onClick={ev => toggle(i, ev.shiftKey)} className="mt-0.5 h-4 w-4 shrink-0 accent-air-500" />
                    <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}
                      className={cx("min-w-0 flex-1 text-left", !r.includeInStats && "opacity-50")}>
                      {session && <div className="truncate text-xs text-night-400">{ref_.stageById.get(r.stageId)?.name}</div>}
                      {r.entries.map(e => (
                        <div key={e.id} className="flex justify-between gap-2">
                          <span className="truncate text-night-300">{e.placement ? `${e.placement}. ` : ""}{who(e)}</span>
                          <span className="font-mono tabular">{e.finishTimeMs !== null ? formatGameTime(e.finishTimeMs) : STATUS[e.status]}</span>
                        </div>
                      ))}
                      {odd && <div className="mt-1 text-xs text-star-400" title={odd}>⚠ {odd}</div>}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="flex flex-wrap items-center gap-1 border-t border-night-700 px-2 py-2">
                      <Button variant="ghost" className="px-2 py-1" onClick={() => navigate("log", { edit: r.id, back: "log" })}>Edit</Button>
                      <Button variant="ghost" className="px-2 py-1" onClick={() => { setPicked([r.id]); setFixing(true); }}>Fix…</Button>
                      <Button variant="ghost" className="px-2 py-1" onClick={() => void act(() => setRaceIncluded(r.id, !r.includeInStats))}>
                        {r.includeInStats ? "Don't count" : "Count it"}
                      </Button>
                      <Button variant="ghost" className="px-2 py-1 hover:text-bad-400"
                        onClick={() => { if (window.confirm("Delete this race? This can't be undone.")) void act(() => deleteRace(r.id)); }}>Delete</Button>
                      <span className="ml-auto text-[11px] text-night-400">{new Date(r.racedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {races.length > shown && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, races.length - shown)} more</Button>
            {picked.length > 0 && <span className="self-center text-xs text-night-400">Ticks stay as you show more.</span>}
          </div>
        )}
      </Card>
    </div>
  );
}
