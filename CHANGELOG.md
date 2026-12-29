# Changelog

All notable changes are listed here. Versions follow [semantic versioning](https://semver.org).

## [Unreleased]

### Added
- **"Not trained by me" amiibo.** Mark someone else's amiibo (an opponent you logged at an event, say) with this checkbox. They fold into their own list on the Amiibo page and show "(other trainer)" when picking racers. Their results count like any other amiibo's.
- **Rage boost checkbox.** In formats with retirement on, each racer has a *Rage boost* box for the speed boost a racer gets on critical HP, with a **?** that explains it. It shows in race lists, and an amiibo's stats show how often it had the boost and how many of those races it won.
- **Assist levels for Air Ride formats.** Boost Assist and Special Assist can be Off, Weak, Strong or Any. Older formats that didn't record their assist level can fill it in once, even after they have results.
- **Lineup card on the Log page** for group races.
- **Personality pick list.** An amiibo's personality is now picked from a list of the 22 known personalities (grouped into Driving, Machines and collecting, and Fighting), with **Other** to type one that isn't listed. Personalities typed in before are matched to the list's spelling ("Midrange Attacker" becomes "Mid-Range Attacker"); anything not on the list is kept as typed.

### Fixed
- **Replace all my data** now asks for confirmation in the page ("Yes, replace everything"). Before, it used a browser pop-up that some windows silently blocked, so the button seemed to do nothing.

## [0.4.0] - 2026-12-06

One speedrun format again, a smarter Log race page, fixing many races at once, and Kirby switching specials.

### Changed
- **One solo speedrun format again.** *Solo amiibo — All Courses (IGT)* allows Dragoon and Hydra, so everything can be logged in one place. The Runs page has a *Main category / Legendaries* switch: a run that used a Legendary machine on any course is a Legendaries run, and PB, Sum of Best and the run lists keep the two apart (main = no Dragoon or Hydra). Rankings and course pages already keep them apart with *Include Dragoon & Hydra*. Races, runs and sessions in the separate Legendaries format move back in automatically, and that format is archived.

### Added
- **"This setup" on the Log race page.** The side panel shows exactly the amiibo, color, machine and course you're logging: races so far, its usual time and spread, its best, a trend line of the last 20, how the last race compared, and how small a gap its races can prove.
- **Fix races from the Log page.** Click a race in the side list to edit, uncount or delete it. Times far off their setup's usual are flagged, with the course or machine they'd fit instead ("logged under the wrong one?").
- **Fix many races at once.** Tick races (Shift-click ticks a run) on the Log page or the Races page, then *Fix…* to change their course, amiibo, machine or Kirby color together. Times stay as they are, and nothing changes unless every race passes the usual checks.
- **Switch a Kirby to another special.** Edit on a Kirby amiibo has *Switch to another special*. The amiibo keeps its name, personality, goal and notes, and its races so far stay saved as an earlier setup, linked on its card with their own stats. New races build fresh stats for the new special, so two specials never mix. The editor explains why.

## [0.3.0] - 2026-12-06

### Added
- **Kirby color per race.** When a Kirby amiibo is picked on the Log race page, a *Color this race* box lets you say it raced in another color (and so with another special) that race. It's remembered for the next race, like the machine. Those races count for that color's Kirby in character stats and Rankings, and show as their own line (e.g. "Tomata (Ultra Sword)") in sessions, Compare and course and machine pages. They're left out of the amiibo's own numbers (its stat page, amiibo rankings, Grand Prix, head to head and its Sum of Best), so an amiibo's stats always mean its usual setup.

## [0.2.0] - 2026-12-04

Tournament tools, a Compare tab, course scores and a split speedrun. Also attached to this release: an optional **example save** with about 1,700 real amiibo races (mostly King Dedede and Meta Knight on every Air Ride course). Load it with *Data → Restore from a backup*; it replaces what's in the app, so back up first.

### Added
- **"Good for competition?" course scores.** Rankings → Stages and every course page show *Better amiibo wins* (does the course reward the better amiibo, or is it a coin flip, checked with a shuffle test) and *Machines competitive* (how many machines are within 2% of the fastest, amiibo held equal). The old "Machine matters" column, which compared each machine's single best amiibo, is replaced.
- **Is it really steadier?** Compare now says whether one setup's consistency (Spread) is really better or could just be luck, checked by re-running the races a couple of thousand times, the same way it already judges speed.
- **Compare tab.** Put any amiibo + machine pairs side by side from *All races* (everything that counts in records, session or not) or from single sessions, course by course with plain conclusions. An amiibo's stat page has a *Compare* button that starts with it.
- **Grand Prix rankings.** Formats can have *Grand Prix scoring*: races per Grand Prix, a bonus for the final race and the courses it's always on. Rankings → *Grand Prix* ranks each amiibo + machine by expected Grand Prix points, with likely ranges, rank brackets and confidence, and keeps Legendary machines and regular machines in separate tables like tournament pools. Points and Grand Prix scoring can be changed even after a format has races.

### Changed
- **The Air Ride solo speedrun is now two categories.** The main *Solo amiibo — All Courses (IGT)* bans Dragoon and Hydra; *Solo amiibo — All Courses, Legendaries (IGT)* allows them. Existing solo races and runs on a Legendary machine move to the new category automatically, with their sessions. Formats gain a *No Legendary machines* rule.
- **Include Dragoon & Hydra** is now on course pages and character/amiibo stat pages too, and the choice is shared and remembered across those pages, Rankings and Best picks.
- **Tied places can be logged in races** (1st, 1st, 3rd or 1st, 2nd, 3rd, 3rd), as the game allows. A tie skips the places it covers, so 1st, 1st, 2nd is refused with a short explanation.
- **Sword Kirby is no longer a separate character.** The released figure races exactly like a Kirby amiibo (it just adds a hat), so it's now a *Sword Kirby figure* checkbox on Kirby amiibo. Anything already logged as Sword Kirby moves to pink Kirby with the box ticked; older backups are converted the same way when restored.
- **One Kirby in the amiibo form.** The rider list shows a single *Kirby*; its color (Pink, Yellow, Green, Blue, Gray, Red or Purple, each with its special) and the *Sword Kirby figure* box sit right below. The exact color is remembered, and can be switched later between the two colors that share a special.
- **Fresh screenshots and demo tour** in the README, showing real test data and the new pages.

### Fixed
- The Log race page heading now reads "Log an Air Ride race" instead of "Log a Air Ride race".

## [0.1.0] - 2026-11-08

The first public release.

### Air Ride and Top Ride
- Fast race logging, races list with notes search, sessions with their own stats, and side-by-side comparisons with plain-English conclusions.
- Rankings for characters, machines, combos, amiibo and courses by adjusted pace, with likely ranges, rank brackets and confidence; coverage map and head to head.
- Best picks per course, full-run planner and *test next* list.
- Full runs with PBs and Sum of Best; course, machine and amiibo stat pages; notes and *Copy summary*.
- Formats with locked rules, including the game's default rules and the solo world-record categories for both modes. Top Ride supports up to 8 riders.
- Baseline (Balanced) amiibo comparisons and game-version stamping.

### City Trial
- Match logging with places (ties supported), stat totals or full stat breakdowns, end machine, scanned-in machine, KOs, stadium scores, field events and field changes.
- *Fill places from scores* using each stadium's own winning rule.
- Rankings by Finish score with win, top-3 and bottom-half rates, and "Do stats win matches?" findings.
- Separate Trial and Stadium-menu record books; Stadium-menu runs split by rider count.
- Tournament sets with points, stadium-type bans and tiebreakers.

### Everything else
- Machine proficiency per amiibo.
- Auto-save to a file, checked JSON backup and restore.
- Desktop apps for Windows, macOS and Linux, plus a single-file HTML version.
