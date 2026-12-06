import { getAll, getById } from "../db/database";
import type {
  AppSettings, FigurePlayerProfile, FigurePlayerSnapshot, Format, ID, IncidentTag, Machine, Racer, Rider,
  Stage, TrackedMode,
} from "../domain/schema";
import { useLiveQuery } from "./useLiveQuery";
import type { LiveQueryResult } from "./useLiveQuery";

export interface Reference {
  settings: AppSettings | undefined;
  riders: Rider[];              // sorted, game order
  machines: Machine[];          // sorted, game order
  /** Stages and formats of the current mode only. */
  stages: Stage[];
  formats: Format[];
  profiles: FigurePlayerProfile[];
  snapshots: FigurePlayerSnapshot[];
  tags: IncidentTag[];
  riderById: Map<ID, Rider>;
  machineById: Map<ID, Machine>;
  stageById: Map<ID, Stage>;
  formatById: Map<ID, Format>;
  profileById: Map<ID, FigurePlayerProfile>;
  snapshotById: Map<ID, FigurePlayerSnapshot>;
  /** Snapshots of each profile, newest version first. */
  snapshotsByProfile: Map<ID, FigurePlayerSnapshot[]>;
}

const bySort = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder;

export async function loadReference(mode: TrackedMode): Promise<Reference> {
  const [settings, riders, machines, stages, formats, profiles, snapshots, tags] = await Promise.all([
    getById("settings", "settings"), getAll("riders"), getAll("machines"), getAll("stages"),
    getAll("formats"), getAll("figurePlayerProfiles"), getAll("figurePlayerSnapshots"), getAll("incidentTags"),
  ]);
  const modeStages = stages.filter(s => s.mode === mode).sort(bySort);
  const modeFormats = formats.filter(f => f.mode === mode).sort((a, b) => a.name.localeCompare(b.name));
  const snapshotsByProfile = new Map<ID, FigurePlayerSnapshot[]>();
  for (const s of snapshots) snapshotsByProfile.set(s.profileId, [...(snapshotsByProfile.get(s.profileId) ?? []), s]);
  for (const list of snapshotsByProfile.values()) list.sort((a, b) => b.version - a.version);
  const map = <T extends { id: ID }>(rows: T[]) => new Map(rows.map(r => [r.id, r]));

  return {
    settings,
    riders: riders.sort(bySort),
    machines: machines.sort(bySort),
    stages: modeStages,
    formats: modeFormats,
    profiles: profiles.sort((a, b) => a.nickname.localeCompare(b.nickname)),
    snapshots,
    tags: tags.filter(t => !t.isArchived),
    riderById: map(riders),
    machineById: map(machines),
    stageById: map(stages),
    formatById: map(formats),
    profileById: map(profiles),
    snapshotById: map(snapshots),
    snapshotsByProfile,
  };
}

export function useReference(mode: TrackedMode): LiveQueryResult<Reference> {
  return useLiveQuery(() => loadReference(mode), [mode], [
    "settings", "riders", "machines", "stages", "formats", "figurePlayerProfiles", "figurePlayerSnapshots", "incidentTags",
  ]);
}

/** "v3 · Nov 2, 2026" */
export function snapshotLabel(s: FigurePlayerSnapshot): string {
  const date = new Date(s.takenAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return `v${s.version} · ${date}`;
}

/**
 * Amiibo name, plus the special when it raced as a Kirby color:
 * "Squeakers (Crash)". Other riders just give the name.
 */
/**
 * Key for an amiibo's results in tables: its id, or "id@rider" when a Kirby
 * raced in another color, so its usual setup and the other special never mix.
 */
export function amiiboKey(ref_: Reference, entry: { racer: Racer; riderId: ID }): string {
  if (entry.racer.kind !== "amiibo") return "";
  const p = ref_.profileById.get(entry.racer.profileId);
  return !p || p.riderId === entry.riderId ? entry.racer.profileId : `${entry.racer.profileId}@${entry.riderId}`;
}

/** The amiibo and the rider it raced as, from an `amiiboKey`. */
export function splitAmiiboKey(ref_: Reference, key: string): { profileId: ID; riderId: ID } {
  const [profileId, rider] = key.split("@");
  return { profileId, riderId: rider ?? ref_.profileById.get(profileId)?.riderId ?? "" };
}

/** "Tomata", or "Tomata (Ultra Sword)" for its races in another color. */
export function amiiboKeyLabel(ref_: Reference, key: string): string {
  const { profileId, riderId } = splitAmiiboKey(ref_, key);
  const p = ref_.profileById.get(profileId);
  if (!p) return "?";
  return key.includes("@") ? racerLabel(ref_, profileId, riderId) : p.nickname;
}

export function racerLabel(ref_: Reference, profileId: ID, riderId: ID): string {
  const name = ref_.profileById.get(profileId)?.nickname ?? "?";
  const rider = ref_.riderById.get(riderId);
  if (!rider?.amiiboFigure || !ref_.riders.some(r => r.id !== rider.id && r.amiiboFigure === rider.amiiboFigure)) return name;
  const special = /\(([^)]+)\)/.exec(rider.name)?.[1];
  return special ? `${name} (${special})` : name;
}
