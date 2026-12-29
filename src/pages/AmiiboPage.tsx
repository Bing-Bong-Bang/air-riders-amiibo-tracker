import { useState } from "react";
import type { FormEvent } from "react";
import { getAll } from "../db/database";
import { createProfile, setProfileStatus, switchKirbySpecial, updateProfile } from "../db/repo";
import { kirbyColors } from "../domain/schema";
import { PERSONALITY_GROUPS, isKnownPersonality } from "../domain/personalities";
import type { FigurePlayerProfile, FigurePlayerSnapshot, ID, Rider } from "../domain/schema";
import { useLiveQuery } from "../hooks/useLiveQuery";
import { snapshotLabel, useReference } from "../hooks/useReference";
import type { Reference } from "../hooks/useReference";
import { useMode } from "../lib/mode";
import { Link, navigate } from "../lib/router";
import { Checkbox, Field, SaveErrorNotice, Select, TextArea, TextInput } from "../components/form";
import { Badge, Button, Card, CardHeader, Notice, Spinner, cx } from "../components/ui";
import { ProficiencyLine } from "../components/ProficiencyEditor";

// -------------------------------------------------------------
// Profile fields (shared by "new" and "edit")
// -------------------------------------------------------------

interface ProfileDraft {
  nickname: string;
  personality: string;
  trainingGoal: string;
  notes: string;
  isBaseline: boolean;
  trainedByOther: boolean;
  swordKirby: boolean;
  kirbyColor: string;
}

const KIRBY = "__kirby__";

/** Every Kirby color with the rider (special) it gives, in roster order. */
function kirbyColorOptions(riders: Rider[]): { color: string; rider: Rider }[] {
  return riders.flatMap(r => kirbyColors(r).map(color => ({ color, rider: r })));
}

/** "Crash" from "Kirby (Crash)". */
const specialName = (r: Rider) => /\(([^)]+)\)/.exec(r.name)?.[1] ?? r.name;

function SwordKirbyBox({ d, set }: { d: ProfileDraft; set: (d: ProfileDraft) => void }) {
  return (
    <Checkbox
      checked={d.swordKirby}
      onChange={v => set({ ...d, swordKirby: v })}
      label="Sword Kirby figure"
      hint="Same as a Kirby amiibo, just with a hat. It races and counts as its color."
    />
  );
}

const OTHER = "__other__";

/** The personality list, plus "Other" for a name that isn't on it yet. */
function PersonalityPicker({ idPrefix, value, onChange }: { idPrefix: string; value: string; onChange: (v: string) => void }) {
  const [otherPicked, setOtherPicked] = useState(false);
  const trimmed = value.trim();
  const known = trimmed !== "" && isKnownPersonality(trimmed);
  const showOther = !known && (otherPicked || trimmed !== "");
  const selectValue = known ? trimmed : showOther ? OTHER : "";
  return (
    <div className="space-y-2">
      <Field label="Personality" hint="The personality the game assigned it" htmlFor={`${idPrefix}-personality`}>
        <Select
          id={`${idPrefix}-personality`}
          value={selectValue}
          onChange={e => {
            const v = e.target.value;
            if (v === OTHER) { setOtherPicked(true); if (known) onChange(""); }
            else { setOtherPicked(false); onChange(v); }
          }}
        >
          <option value="">Not set</option>
          <option value="Balanced">Balanced</option>
          {PERSONALITY_GROUPS.map(g => (
            <optgroup key={g.label} label={g.label}>
              {g.names.map(n => <option key={n} value={n}>{n}</option>)}
            </optgroup>
          ))}
          <option value={OTHER}>Other (type it in)…</option>
        </Select>
      </Field>
      {showOther && (
        <Field label="Other personality" htmlFor={`${idPrefix}-personality-other`} hint="Not on the list? Type the name exactly as the game shows it.">
          <TextInput id={`${idPrefix}-personality-other`} value={value} autoFocus={otherPicked && trimmed === ""} onChange={e => onChange(e.target.value)} />
        </Field>
      )}
    </div>
  );
}

function ProfileFields({ d, set, idPrefix, kirbyRider }: { d: ProfileDraft; set: (d: ProfileDraft) => void; idPrefix: string; kirbyRider?: Rider }) {
  const colors = kirbyColors(kirbyRider);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" hint="The name you registered in-game" htmlFor={`${idPrefix}-name`}>
          <TextInput id={`${idPrefix}-name`} placeholder="Squeakers" value={d.nickname} onChange={e => set({ ...d, nickname: e.target.value })} />
        </Field>
        <PersonalityPicker idPrefix={idPrefix} value={d.personality} onChange={personality => set({ ...d, personality })} />
      </div>
      {kirbyRider && (
        <div className="space-y-3 rounded-xl border border-night-700 p-3">
          {colors.length > 1 && (
            <Field label="Color" htmlFor={`${idPrefix}-color`} className="sm:max-w-xs"
              hint={`Both give ${specialName(kirbyRider)}. For another special, use "Switch to another special" below.`}>
              <Select id={`${idPrefix}-color`} value={d.kirbyColor} onChange={e => set({ ...d, kirbyColor: e.target.value })}>
                <option value="">Not set</option>
                {colors.map(c => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          )}
          <SwordKirbyBox d={d} set={set} />
        </div>
      )}
      <div className="space-y-3 rounded-xl border border-night-700 p-3">
        <Checkbox
          checked={d.trainedByOther}
          onChange={v => set({ ...d, trainedByOther: v })}
          label="Not trained by me"
          hint="Someone else's amiibo, like an opponent you logged at an event. It goes in its own folded-away list on this page. Its results still count like any other amiibo's."
        />
        <Checkbox
          checked={d.isBaseline}
          onChange={v => set({ ...d, isBaseline: v, personality: v && !d.personality.trim() ? "Balanced" : d.personality })}
          label="Baseline amiibo (Balanced)"
          hint="Trained to level 50 with learning off, so it races like the default AI. Your trained amiibo of the same character are compared against it, and it's left out of Rankings and Best picks unless you include it."
        />
      </div>
      <Field label="Training goal (optional)" htmlFor={`${idPrefix}-goal`}>
        <TextInput id={`${idPrefix}-goal`} placeholder="Pure racer, no attacking" value={d.trainingGoal} onChange={e => set({ ...d, trainingGoal: e.target.value })} />
      </Field>
      <Field label="About this amiibo (optional)" htmlFor={`${idPrefix}-notes`}>
        <TextArea id={`${idPrefix}-notes`} value={d.notes} onChange={e => set({ ...d, notes: e.target.value })} />
      </Field>
    </>
  );
}

/** "Kirby · Green (Crash) · Sword Kirby figure", or just the rider's name. */
function riderLabel(rider: Rider | undefined, profile: FigurePlayerProfile): string {
  if (!rider) return "Unknown rider";
  if (rider.characterGroup !== "Kirby") return rider.name;
  const colors = kirbyColors(rider);
  const color = profile.kirbyColor ?? (colors.length === 1 ? colors[0] : colors.join(" or "));
  return `Kirby · ${color} (${specialName(rider)})${profile.swordKirby ? " · Sword Kirby figure" : ""}`;
}

// -------------------------------------------------------------
// New amiibo
// -------------------------------------------------------------

function NewProfileForm({ ref_, onDone }: { ref_: Reference; onDone: () => void }) {
  const [pick, setPick] = useState("");          // a rider id, or KIRBY
  const [d, setD] = useState<ProfileDraft>({ nickname: "", personality: "", trainingGoal: "", notes: "", isBaseline: false, trainedByOther: false, swordKirby: false, kirbyColor: "" });
  const isKirby = pick === KIRBY;
  const kirbyOpts = kirbyColorOptions(ref_.riders);
  const riderId = isKirby ? (kirbyOpts.find(o => o.color === d.kirbyColor)?.rider.id ?? "") : pick;
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isKirby && !riderId) return setError(new Error("Pick the color your Kirby is set to."));
    if (!riderId) return setError(new Error("Pick which rider this amiibo is."));
    if (!d.nickname.trim()) return setError(new Error("Give the amiibo its in-game name."));
    setBusy(true);
    try {
      await createProfile({ riderId, ...d, swordKirby: isKirby && d.swordKirby, kirbyColor: isKirby ? d.kirbyColor : undefined });
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-air-500/40">
      <form onSubmit={submit} className="space-y-5">
        <CardHeader title="New amiibo" subtitle="Assumed fully trained: level 50 and maxed on every machine. You can lower machine proficiency on its card later." />
        <Field label="Rider" htmlFor="np-rider" className="sm:max-w-sm">
          <Select id="np-rider" value={pick} onChange={e => setPick(e.target.value)}>
            <option value="">Choose…</option>
            {kirbyOpts.length > 0 && <option value={KIRBY}>Kirby</option>}
            {ref_.riders.filter(r => r.characterGroup !== "Kirby").map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        {isKirby && (
          <div className="space-y-3 rounded-xl border border-night-700 p-3">
            <Field label="Color" htmlFor="np-color" className="sm:max-w-sm" hint="The color it's set to in-game. The color decides Kirby's special.">
              <Select id="np-color" value={d.kirbyColor} onChange={e => setD({ ...d, kirbyColor: e.target.value })}>
                <option value="">Choose…</option>
                {kirbyOpts.map(o => <option key={o.color} value={o.color}>{o.color} · {specialName(o.rider)}</option>)}
              </Select>
            </Field>
            <SwordKirbyBox d={d} set={setD} />
          </div>
        )}
        <ProfileFields d={d} set={setD} idPrefix="np" />
        <SaveErrorNotice error={error} />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save amiibo"}</Button>
          <Button variant="ghost" onClick={onDone} disabled={busy}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

// -------------------------------------------------------------
// One amiibo
// -------------------------------------------------------------

function EditProfileForm({ profile, latest, kirbyRider, onDone }: { profile: FigurePlayerProfile; latest: FigurePlayerSnapshot | undefined; kirbyRider?: Rider; onDone: () => void }) {
  const isKirby = !!kirbyRider;
  const [d, setD] = useState<ProfileDraft>({
    nickname: profile.nickname, personality: profile.personality ?? "", trainingGoal: profile.trainingGoal ?? "", notes: profile.notes ?? "",
    isBaseline: !!profile.isBaseline, trainedByOther: !!profile.trainedByOther, swordKirby: !!profile.swordKirby,
    kirbyColor: profile.kirbyColor ?? (kirbyColors(kirbyRider).length === 1 ? kirbyColors(kirbyRider)[0] : ""),
  });
  const [startVersion, setStartVersion] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const before = profile.personality ?? "";
  const personalityChanged = d.personality.trim() !== before.trim();
  const next = (latest?.version ?? 0) + 1;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!d.nickname.trim()) return setError(new Error("The name can't be empty."));
    setBusy(true);
    setError(null);
    const change = `Retrained: personality ${before.trim() || "not set"} → ${d.personality.trim() || "not set"}`;
    try {
      await updateProfile(profile.id, { ...d, swordKirby: isKirby && d.swordKirby, kirbyColor: isKirby ? d.kirbyColor : undefined }, personalityChanged && startVersion ? { trainingSinceLast: change } : undefined);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-xl border border-night-700 p-4">
      <ProfileFields d={d} set={setD} idPrefix={`ep-${profile.id}`} kirbyRider={kirbyRider} />
      {personalityChanged && (
        <div className="rounded-xl border border-star-400/30 bg-star-400/5 p-3">
          <Checkbox
            checked={startVersion}
            onChange={setStartVersion}
            label={`It was retrained: start version ${next}`}
            hint={`Races logged from now on count as v${next}, so they can be compared with v${next - 1} instead of being mixed together.`}
          />
        </div>
      )}
      <SaveErrorNotice error={error} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={busy}>Save</Button>
        <Button variant="ghost" onClick={onDone} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

/** The color it's set to, e.g. "Red", or "Red or Purple" when not recorded. */
const colorOf = (profile: FigurePlayerProfile, rider: Rider | undefined) => profile.kirbyColor ?? kirbyColors(rider).join(" or ");

/**
 * A Kirby switching to a color with another special: the old setup is kept
 * (retired, linked), and the amiibo carries on under the same name.
 */
function SwitchSpecial({ profile, rider, ref_, races, onDone }: {
  profile: FigurePlayerProfile; rider: Rider; ref_: Reference; races: number; onDone: () => void;
}) {
  const options = kirbyColorOptions(ref_.riders).filter(o => o.rider.id !== rider.id);
  const [color, setColor] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const to = options.find(o => o.color === color);
  const now = `${colorOf(profile, rider)} (${specialName(rider)})`;
  const go = async () => {
    setBusy(true);
    setError(null);
    try { await switchKirbySpecial(profile.id, color); onDone(); } catch (err) { setError(err); setBusy(false); }
  };
  return (
    <div className="space-y-3 rounded-xl border border-air-500/30 bg-air-500/5 p-4">
      <h3 className="font-semibold">Switch {profile.nickname} to another special</h3>
      <p className="text-sm text-night-300">
        A color with a different special makes {profile.nickname} race differently, so its stats start fresh for the new special.
        Nothing is lost: it keeps its name, personality, goal and notes, and its {races} race{races === 1 ? "" : "s"} as {now} stay saved,
        linked on its card as an earlier setup you can open any time.
      </p>
      <p className="text-sm text-night-400">
        Why not keep one set of stats? Two Kirbys with different specials are different racers. Mixed together, the numbers
        wouldn't describe either one. Just trying a few races? Use <em>Color this race</em> on the Log page instead; no switch needed.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="New color" htmlFor={`sw-${profile.id}`} className="sm:max-w-xs">
          <Select id={`sw-${profile.id}`} value={color} onChange={e => setColor(e.target.value)}>
            <option value="">Choose…</option>
            {options.map(o => <option key={o.color} value={o.color}>{o.color} · {specialName(o.rider)}</option>)}
          </Select>
        </Field>
        <Button variant="primary" onClick={go} disabled={!to || busy}>
          {busy ? "Switching…" : to ? `Switch to ${to.color} (${specialName(to.rider)})` : "Switch"}
        </Button>
      </div>
      <SaveErrorNotice error={error} />
    </div>
  );
}

/** Two-step retire: open this panel, then type the amiibo's name to confirm. */
function RetireConfirm({ profile, totalRaces, onCancel }: { profile: FigurePlayerProfile; totalRaces: number; onCancel: () => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const matches = typed.trim().toLowerCase() === profile.nickname.trim().toLowerCase();
  const retire = async () => {
    setBusy(true);
    setError(null);
    try { await setProfileStatus(profile.id, "retired"); } catch (err) { setError(err); setBusy(false); }
  };
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-bad-400/40 bg-bad-400/5 p-4" role="alertdialog" aria-label={`Retire ${profile.nickname}`}>
      <h3 className="font-semibold text-bad-400">Retire {profile.nickname}?</h3>
      <p className="text-sm text-night-300">
        It will be hidden from race entry. Its {totalRaces} logged race{totalRaces === 1 ? "" : "s"} stay saved and keep counting in stats.
        You can reactivate it later from "Show retired".
      </p>
      <Field label={`Type ${profile.nickname} to confirm`} htmlFor={`rt-${profile.id}`} className="sm:max-w-xs">
        <TextInput id={`rt-${profile.id}`} autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} />
      </Field>
      <SaveErrorNotice error={error} />
      <div className="flex gap-2">
        <Button variant="danger" onClick={retire} disabled={!matches || busy}>{busy ? "Retiring…" : "Retire"}</Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Keep it</Button>
      </div>
    </div>
  );
}

type Counts = { air_ride: number; top_ride: number };

function ProfileCard({ profile, ref_, raceCounts, countOf }: {
  profile: FigurePlayerProfile; ref_: Reference; raceCounts: Counts; countOf: (id: ID) => Counts;
}) {
  const [panel, setPanel] = useState<"none" | "edit" | "retire">("none");
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const versions = ref_.snapshotsByProfile.get(profile.id) ?? [];
  const latest = versions[0];
  const rider = ref_.riderById.get(profile.riderId);
  const retired = profile.status === "retired";
  // Earlier setups (a Kirby that switched special), oldest first, and what this one became.
  const earlier: FigurePlayerProfile[] = [];
  for (let p = ref_.profileById.get(profile.derivedFromProfileId ?? ""); p && earlier.length < 20; p = ref_.profileById.get(p.derivedFromProfileId ?? "")) earlier.unshift(p);
  const became = ref_.profiles.find(p => p.derivedFromProfileId === profile.id);
  const setupLabel = (p: FigurePlayerProfile) => riderLabel(ref_.riderById.get(p.riderId), p).replace(/^Kirby · /, "");
  const racesOf = (p: FigurePlayerProfile) => { const c = countOf(p.id); return c.air_ride + c.top_ride; };

  const reactivate = async () => {
    setError(null);
    try { await setProfileStatus(profile.id, "active"); } catch (err) { setError(err); }
  };

  return (
    <Card className={cx(retired && "opacity-70")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">
            <Link to="stats" params={{ profile: profile.id }} className="hover:text-air-400" title={`Open ${profile.nickname}'s stats`}>{profile.nickname}</Link>
          </h2>
          <p className="text-sm text-night-300">
            {riderLabel(rider, profile)} · <Link to="stats" params={{ profile: profile.id }} className="text-air-400 hover:underline">View stats →</Link>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {profile.isBaseline && <Badge tone="star">Baseline</Badge>}
          {profile.trainedByOther && <Badge>Not trained by me</Badge>}
          {retired && <Badge tone="bad">Retired</Badge>}
          <Badge tone="air">AR {raceCounts.air_ride}</Badge>
          <Badge tone="top">TR {raceCounts.top_ride}</Badge>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-night-400">Personality</dt>
        <dd className={profile.personality ? "font-medium" : "text-night-400"}>{profile.personality ?? "Not set"}</dd>
        {profile.trainingGoal && <><dt className="text-night-400">Goal</dt><dd>{profile.trainingGoal}</dd></>}
        {latest && <><dt className="text-night-400">Version</dt><dd>{snapshotLabel(latest)}</dd></>}
      </dl>
      {profile.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-night-300">{profile.notes}</p>}
      {earlier.length > 0 && (
        <div className="mt-3 rounded-xl bg-night-850 px-4 py-3 text-sm">
          <p className="text-night-400">Earlier setups (their stats are kept separate):</p>
          <ul className="mt-1 space-y-0.5">
            {earlier.map(p => (
              <li key={p.id}>
                {setupLabel(p)} · {racesOf(p)} race{racesOf(p) === 1 ? "" : "s"} ·{" "}
                <Link to="stats" params={{ profile: p.id }} className="text-air-400 hover:underline">stats →</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {became && (
        <p className="mt-3 text-sm text-night-300">
          Switched to {setupLabel(became)}.{" "}
          <Link to="stats" params={{ profile: became.id }} className="text-air-400 hover:underline">Its stats now →</Link>
        </p>
      )}
      {!retired && <ProficiencyLine profile={profile} />}

      <div className="mt-4 flex flex-wrap gap-2">
        {!retired && <Button onClick={() => navigate("log", { amiibo: profile.id })}>New data entry</Button>}
        <Button variant="ghost" onClick={() => navigate("stats", { profile: profile.id })}>Stats</Button>
        <Button variant="ghost" onClick={() => setPanel(panel === "edit" ? "none" : "edit")}>Edit</Button>
        {versions.length > 1 && (
          <Button variant="ghost" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>
            {showHistory ? "Hide" : "Show"} versions ({versions.length})
          </Button>
        )}
        {retired
          ? <Button variant="ghost" onClick={reactivate}>Reactivate</Button>
          : <Button variant="ghost" className="hover:text-bad-400" onClick={() => setPanel(panel === "retire" ? "none" : "retire")}>Retire…</Button>}
      </div>
      <div className="mt-3"><SaveErrorNotice error={error} /></div>

      {panel === "edit" && (
        <>
          <EditProfileForm profile={profile} latest={latest} kirbyRider={rider?.characterGroup === "Kirby" ? rider : undefined} onDone={() => setPanel("none")} />
          {!retired && rider?.characterGroup === "Kirby" && (
            <div className="mt-4"><SwitchSpecial profile={profile} rider={rider} ref_={ref_} races={raceCounts.air_ride + raceCounts.top_ride} onDone={() => setPanel("none")} /></div>
          )}
        </>
      )}
      {panel === "retire" && !retired && (
        <RetireConfirm profile={profile} totalRaces={raceCounts.air_ride + raceCounts.top_ride} onCancel={() => setPanel("none")} />
      )}

      {showHistory && (
        <ol className="mt-4 space-y-2">
          {versions.map(s => (
            <li key={s.id} className="rounded-xl bg-night-850 px-4 py-3 text-sm">
              <span className="font-semibold">{snapshotLabel(s)}</span>
              {s.trainingSinceLast && <p className="mt-1 text-night-300">{s.trainingSinceLast}</p>}
              {!s.trainingSinceLast && s.version === 1 && <p className="mt-1 text-night-400">First version</p>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

// -------------------------------------------------------------

export function AmiiboPage() {
  const { mode } = useMode();
  const { data: ref_, error, loading } = useReference(mode);
  const counts = useLiveQuery(async () => {
    const races = await getAll("races");
    const map = new Map<ID, { air_ride: number; top_ride: number }>();
    for (const r of races) {
      for (const e of r.entries) {
        if (e.racer.kind !== "amiibo") continue;
        const c = map.get(e.racer.profileId) ?? { air_ride: 0, top_ride: 0 };
        c[r.mode]++;
        map.set(e.racer.profileId, c);
      }
    }
    return map;
  }, [], ["races"]);
  const [creating, setCreating] = useState(false);
  const [showRetired, setShowRetired] = useState(false);
  const [showOthers, setShowOthers] = useState(false);

  if (error) return <Notice tone="bad" title="Couldn't load your amiibo">{error.message}</Notice>;
  if (loading || !ref_) return <Spinner />;

  const active = ref_.profiles.filter(p => p.status === "active" && !p.trainedByOther);
  const others = ref_.profiles.filter(p => p.status === "active" && p.trainedByOther);
  const retired = ref_.profiles.filter(p => p.status === "retired");
  const zero = { air_ride: 0, top_ride: 0 };
  const countOf = (id: ID) => counts.data?.get(id) ?? zero;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Amiibo</h1>
          <p className="mt-1 text-night-300">Each trained amiibo is a profile. If a retrain changes its personality, editing it starts a new version so old and new results stay separate.</p>
        </div>
        {!creating && <Button variant="primary" onClick={() => setCreating(true)}>New amiibo</Button>}
      </div>

      {creating && <NewProfileForm ref_={ref_} onDone={() => setCreating(false)} />}

      {active.length === 0 && others.length === 0 && !creating && (
        <Notice title="No amiibo yet">Add your first amiibo to start logging races.</Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {active.map(p => <ProfileCard key={p.id} profile={p} ref_={ref_} raceCounts={countOf(p.id)} countOf={countOf} />)}
      </div>

      {others.length > 0 && (
        <div>
          <Button variant="ghost" onClick={() => setShowOthers(!showOthers)} aria-expanded={showOthers}>
            {showOthers ? "Hide" : "Show"} amiibo not trained by me ({others.length})
          </Button>
          {showOthers && (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {others.map(p => <ProfileCard key={p.id} profile={p} ref_={ref_} raceCounts={countOf(p.id)} countOf={countOf} />)}
            </div>
          )}
        </div>
      )}

      {retired.length > 0 && (
        <div>
          <Button variant="ghost" onClick={() => setShowRetired(!showRetired)} aria-expanded={showRetired}>
            {showRetired ? "Hide" : "Show"} retired ({retired.length})
          </Button>
          {showRetired && (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {retired.map(p => <ProfileCard key={p.id} profile={p} ref_={ref_} raceCounts={countOf(p.id)} countOf={countOf} />)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
