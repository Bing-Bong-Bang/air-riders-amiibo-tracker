// =============================================================
// Fix many races at once: course, amiibo, machine or Kirby color.
// Used by the Log race page's side list and the Races page.
// =============================================================

import { useState } from "react";
import { fixRaces } from "../db/repo";
import type { RaceFix } from "../db/repo";
import { kirbyColors, sameFigure } from "../domain/schema";
import type { ID, Race } from "../domain/schema";
import type { Reference } from "../hooks/useReference";
import { Field, SaveErrorNotice, Select } from "./form";
import { Button } from "./ui";

const specialOf = (name: string) => /\(([^)]+)\)/.exec(name)?.[1] ?? name;

export function RaceFixPanel({ races, ref_, onDone, onCancel, compact = false }: {
  races: Race[]; ref_: Reference; onDone: (changed: number) => void; onCancel: () => void; compact?: boolean;
}) {
  // Amiibo that appear in the picked races; with more than one, say whose entry changes.
  const amiiboIds = [...new Set(races.flatMap(r => r.entries.flatMap(e => (e.racer.kind === "amiibo" ? [e.racer.profileId] : []))))];
  const needsWho = races.some(r => r.entries.filter(e => e.racer.kind === "amiibo").length > 1);
  const [who, setWho] = useState<ID>(needsWho ? "" : amiiboIds.length === 1 ? amiiboIds[0] : "");
  const [stageId, setStageId] = useState<ID>("");
  const [profileId, setProfileId] = useState<ID>("");
  const [machineId, setMachineId] = useState<ID>("");
  const [riderId, setRiderId] = useState<ID>("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const formats = new Set(races.map(r => r.formatId));
  const format = formats.size === 1 ? ref_.formatById.get([...formats][0]) : undefined;
  const courseIds = format?.runStructure.kind === "course_set" ? new Set(format.runStructure.stageIds) : null;
  const stages = ref_.stages.filter(s => !courseIds || courseIds.has(s.id));

  // The Kirby colors on offer: those of the amiibo the entries end up with.
  const endProfile = ref_.profileById.get(profileId || who || (amiiboIds.length === 1 ? amiiboIds[0] : ""));
  const endRider = ref_.riderById.get(endProfile?.riderId ?? "");
  const colorRiders = endRider && kirbyColors(endRider).length ? ref_.riders.filter(r => sameFigure(endRider, r)) : [];

  const fix: RaceFix = {
    stageId: stageId || undefined,
    forProfileId: who || undefined,
    profileId: profileId || undefined,
    machineId: machineId || undefined,
    riderId: riderId || undefined,
  };
  const changes = [
    stageId && `course → ${ref_.stageById.get(stageId)?.name}`,
    profileId && `amiibo → ${ref_.profileById.get(profileId)?.nickname}`,
    machineId && `machine → ${ref_.machineById.get(machineId)?.name}`,
    riderId && `color → ${kirbyColors(ref_.riderById.get(riderId)).join(" or ")}`,
  ].filter(Boolean) as string[];
  const entryChange = !!(profileId || machineId || riderId);
  const ready = changes.length > 0 && (!entryChange || !needsWho || !!who);

  const go = async () => {
    setBusy(true);
    setError(null);
    try { onDone(await fixRaces(races.map(r => r.id), fix)); } catch (err) { setError(err); setBusy(false); }
  };

  const grid = compact ? "grid gap-3" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4";
  return (
    <div className="space-y-3 rounded-xl border border-air-500/40 bg-air-500/5 p-4">
      <div>
        <h3 className="font-semibold">Fix {races.length} race{races.length === 1 ? "" : "s"}</h3>
        <p className="text-xs text-night-400">Pick only what was wrong; everything else, times included, stays as it is.</p>
      </div>
      <div className={grid}>
        {needsWho && (
          <Field label="Whose entry" htmlFor="fx-who">
            <Select id="fx-who" value={who} onChange={e => setWho(e.target.value)}>
              <option value="">Choose…</option>
              {amiiboIds.map(id => <option key={id} value={id}>{ref_.profileById.get(id)?.nickname ?? "?"}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Course" htmlFor="fx-stage">
          <Select id="fx-stage" value={stageId} onChange={e => setStageId(e.target.value)}>
            <option value="">Keep as is</option>
            {stages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Amiibo" htmlFor="fx-amiibo">
          <Select id="fx-amiibo" value={profileId} onChange={e => { setProfileId(e.target.value); setRiderId(""); }}>
            <option value="">Keep as is</option>
            {ref_.profiles.filter(p => p.status === "active").map(p => <option key={p.id} value={p.id}>{p.nickname}</option>)}
          </Select>
        </Field>
        <Field label="Machine" htmlFor="fx-machine">
          <Select id="fx-machine" value={machineId} onChange={e => setMachineId(e.target.value)}>
            <option value="">Keep as is</option>
            {ref_.machines.filter(m => !(format?.noLegendaries && m.isLegendary)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        {colorRiders.length > 1 && (
          <Field label="Kirby color" htmlFor="fx-color">
            <Select id="fx-color" value={riderId} onChange={e => setRiderId(e.target.value)}>
              <option value="">Keep as is</option>
              {colorRiders.map(r => (
                <option key={r.id} value={r.id}>{kirbyColors(r).join(" or ")} · {specialOf(r.name)}{r.id === endProfile?.riderId ? " (usual)" : ""}</option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      {changes.length > 0 && <p className="text-sm text-night-300">Change {races.length} race{races.length === 1 ? "" : "s"}: {changes.join(", ")}.</p>}
      <SaveErrorNotice error={error} />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={go} disabled={!ready || busy}>{busy ? "Fixing…" : `Fix ${races.length} race${races.length === 1 ? "" : "s"}`}</Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
      </div>
    </div>
  );
}
