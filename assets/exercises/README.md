# ChebuFit exercise art — Batch 01 visual master

**The approved Batch 01 images themselves are the primary visual reference for all
future exercise artwork. This written specification is secondary to those examples.**
CHEBU-01 remains the canonical character; do not substitute a human demonstrator.

## Strict batches of ten

Produce/review ten images → approve the complete batch → integrate only those ten
→ visually verify catalog and detail → only then begin the next batch.

| Batch | Permanent catalog numbers | State |
| --- | --- | --- |
| 01 | EX-001–EX-010 | Approved visual master; integrated |
| 02 | EX-011–EX-020 | Approved continuation; integrated |
| 03 | EX-021–EX-030 | Approved continuation; integrated |
| 04 | EX-031–EX-040 | Approved continuation; integrated |
| 05 | EX-041–EX-050 | Approved continuation; integrated |
| 06 | EX-051–EX-060 | Approved continuation; integrated — 60/60 complete |

These are art-production batches, not exercise-domain behavior. Use permanent EX
numbers and canonical IDs, never the alphabetically sorted UI list's positions.
No exercise records, IDs, instructions or media keys changed in this integration.
All 60 exercises now resolve approved local artwork in thumbnail and detail contexts.
Optional standalone phase keys and unknown/missing media retain safe fallback behavior.

## Batch 01 mapping and provenance

The user supplied approved `1.png` through `10.png` in the project root. Each was
visually inspected and moved byte-for-byte into `originals/`; source names and
SHA-256 hashes are recorded in [batch-01.json](batch-01.json). No generation,
retouching, cropping, recoloring or phase rearrangement was performed.

Both directories use the same deterministic **<catalogNumber>-<canonical ID>.png**
basename. The table lists the runtime file in `app/`; its untouched counterpart is
in `originals/`.

| Number | Stable ExerciseId | Russian name | Runtime file |
| --- | --- | --- | --- |
| EX-001 | barbell-bench-press | Жим штанги лёжа | EX-001-barbell-bench-press.png |
| EX-002 | dumbbell-bench-press | Жим гантелей лёжа | EX-002-dumbbell-bench-press.png |
| EX-003 | incline-dumbbell-press | Жим гантелей на наклонной скамье | EX-003-incline-dumbbell-press.png |
| EX-004 | incline-barbell-bench-press | Жим штанги на наклонной скамье | EX-004-incline-barbell-bench-press.png |
| EX-005 | cable-fly | Сведение рук в кроссовере | EX-005-cable-fly.png |
| EX-006 | dumbbell-fly | Разведение гантелей лёжа | EX-006-dumbbell-fly.png |
| EX-007 | push-up | Отжимания | EX-007-push-up.png |
| EX-008 | chest-dip | Отжимания на брусьях | EX-008-chest-dip.png |
| EX-009 | pull-up | Подтягивания | EX-009-pull-up.png |
| EX-010 | lat-pulldown | Тяга верхнего блока | EX-010-lat-pulldown.png |

`originals/` is an immutable approval archive (1536×1024 PNG). `app/` contains the
only images imported by Expo: 1200×800 PNGs, prepared with macOS
`sips --resampleWidth 1200 <original> --out <runtime>`. This preserves the complete
3:2 canvas and both phases, with no upscaling/crop. The ten originals total
20,167,449 bytes; the runtime pack totals 12,835,255 bytes (about 36% smaller).
One runtime image serves catalog and detail; no duplicate thumbnails/phase files.
The 800px runtime height exceeds the existing 200pt hero at 3× display density.

## Batch 02 — approved continuation

Batch 01 remains the canonical visual master. Batch 02 uses the same pipeline,
registry, contain-scaled thumbnail/hero and unchanged two-panel composition. Its
user-supplied `11.png`–`20.png` were moved unchanged into `originals/`; hashes and
runtime metadata are recorded in [batch-02.json](batch-02.json). Batch 01 originals,
runtime files and manifest are unchanged.

| Number | Existing stable ID | Russian name | Runtime filename |
| --- | --- | --- | --- |
| EX-011 | barbell-row | Тяга штанги в наклоне | EX-011-barbell-row.png |
| EX-012 | dumbbell-row | Тяга гантели одной рукой | EX-012-dumbbell-row.png |
| EX-013 | seated-cable-row | Горизонтальная тяга блока | EX-013-seated-cable-row.png |
| EX-014 | t-bar-row | Тяга Т-грифа | EX-014-t-bar-row.png |
| EX-015 | straight-arm-pulldown | Пуловер на верхнем блоке | EX-015-straight-arm-pulldown.png |
| EX-016 | back-extension | Гиперэкстензия | EX-016-back-extension.png |
| EX-017 | barbell-overhead-press | Жим штанги над головой | EX-017-barbell-overhead-press.png |
| EX-018 | dumbbell-shoulder-press | Жим гантелей сидя | EX-018-dumbbell-shoulder-press.png |
| EX-019 | arnold-press | Жим Арнольда | EX-019-arnold-press.png |
| EX-020 | dumbbell-lateral-raise | Подъём гантелей в стороны | EX-020-dumbbell-lateral-raise.png |

Requested versus existing identifiers: `barbell-bent-over-row` → `barbell-row`
(EX-011), `one-arm-dumbbell-row` → `dumbbell-row` (EX-012), `hyperextension` →
`back-extension` (EX-016), `seated-dumbbell-shoulder-press` → `dumbbell-shoulder-press`
(EX-018). Existing catalog names/IDs/media keys are preserved; no aliases, duplicates
or exercise record changes were introduced. EX-014 keeps its existing Cyrillic
«Т» spelling in «Тяга Т-грифа».

The ten Batch 02 originals total 18,618,193 bytes; runtime PNGs total 12,258,146 bytes
(about 34% smaller). Original/runtime dimensions and processing match Batch 01:
1536×1024 → 1200×800 PNG via `sips --resampleWidth 1200`. No creative editing,
resampling to a different ratio, phase crop or relabeling. One file serves both UI
contexts, and the source archive is not bundled.

Content note: approved EX-017 and EX-020 images show a seated variation, while their
existing text instructions describe standing. Both supplied artwork and catalog
text remain unchanged under this integration's scope. Product/content review can
resolve that discrepancy separately; this does not create a new catalog variant.

## Batch 03 — approved continuation

Batch 03 (EX-021–EX-030) extends the same Batch 01 visual master; it does not
replace the visual specification. All ten newly approved `21.png`–`30.png` sources
were visually verified against the current catalog and differ from the earlier
reviewed files (EX-022 was previously missing). The rejected set was not reused.
The final sources were moved byte-for-byte into `originals/`; provenance and
original/runtime SHA-256 values use the existing schema in [batch-03.json](batch-03.json).

| Number | Existing stable ID | Russian name | Source → canonical archive/runtime filename |
| --- | --- | --- | --- |
| EX-021 | dumbbell-front-raise | Подъём гантелей перед собой | 21.png → EX-021-dumbbell-front-raise.png |
| EX-022 | rear-delt-fly | Обратное разведение гантелей | 22.png → EX-022-rear-delt-fly.png |
| EX-023 | face-pull | Face Pull | 23.png → EX-023-face-pull.png |
| EX-024 | shrug | Шраги | 24.png → EX-024-shrug.png |
| EX-025 | barbell-curl | Сгибание рук со штангой | 25.png → EX-025-barbell-curl.png |
| EX-026 | dumbbell-curl | Сгибание рук с гантелями | 26.png → EX-026-dumbbell-curl.png |
| EX-027 | hammer-curl | Молотковые сгибания | 27.png → EX-027-hammer-curl.png |
| EX-028 | preacher-curl | Сгибание рук на скамье Скотта | 28.png → EX-028-preacher-curl.png |
| EX-029 | cable-biceps-curl | Сгибание рук на нижнем блоке | 29.png → EX-029-cable-biceps-curl.png |
| EX-030 | triceps-pushdown | Разгибание рук на блоке | 30.png → EX-030-triceps-pushdown.png |

Runtime processing is unchanged: `sips --resampleWidth 1200`, 1536×1024 →
1200×800 PNG, complete two-panel 3:2 canvas, no creative edits or cropping.
Originals total 17,254,331 bytes; runtime assets total 11,392,796 bytes (about
34% smaller). A single runtime file serves both hero and thumbnail with contain.
Batch 01/02 archives, runtime images and manifests remain unchanged. At that
integration, Batch 04 source PNGs and its local source review were preserved;
EX-031+ retained fallbacks.

## Batch 04 — approved continuation

Batch 04 (EX-031–EX-040) follows the same Batch 01 visual master and processing.
All ten approved root sources were visually checked against their existing catalog
exercises and matched the SHA-256 values in the preserved local
`.artifacts/exercise-art-batch-04/source-review.json`. They were copied byte-for-byte
into `originals/`; the root `31.png`–`40.png` files and the identical extensionless
`34` remain untouched. No generation, retouching, relabeling or phase rearrangement
was performed. The original two-panel composition is preserved exactly.

| Number | Existing stable ID | Russian name | Source → canonical archive/runtime filename |
| --- | --- | --- | --- |
| EX-031 | lying-triceps-extension | Французский жим | 31.png → EX-031-lying-triceps-extension.png |
| EX-032 | overhead-triceps-extension | Разгибание гантели из-за головы | 32.png → EX-032-overhead-triceps-extension.png |
| EX-033 | close-grip-bench-press | Узкий жим штанги лёжа | 33.png → EX-033-close-grip-bench-press.png |
| EX-034 | overhead-cable-triceps-extension | Разгибание рук на блоке над головой | 34.png → EX-034-overhead-cable-triceps-extension.png |
| EX-035 | barbell-back-squat | Приседания со штангой | 35.png → EX-035-barbell-back-squat.png |
| EX-036 | barbell-front-squat | Фронтальные приседания | 36.png → EX-036-barbell-front-squat.png |
| EX-037 | leg-press | Жим ногами | 37.png → EX-037-leg-press.png |
| EX-038 | leg-extension | Разгибание ног в тренажёре | 38.png → EX-038-leg-extension.png |
| EX-039 | dumbbell-lunge | Выпады с гантелями | 39.png → EX-039-dumbbell-lunge.png |
| EX-040 | bulgarian-split-squat | Болгарские сплит-приседания | 40.png → EX-040-bulgarian-split-squat.png |

[batch-04.json](batch-04.json) uses the unchanged Batch 03 manifest schema and records
actual source/archive and runtime hashes, byte sizes, paths and batch dimensions.
The archive totals 18,160,815 bytes at 1536×1024; runtime PNGs total 11,745,018 bytes
at 1200×800 (about 35% smaller), using `sips --resampleWidth 1200`. The complete 3:2
canvas serves both contain-scaled thumbnail and hero. Batches 01–03 assets and
manifests are unchanged. EX-030 keeps its Batch 03 binding; EX-031/EX-040 use Batch 04;
EX-041–EX-060 remain fallbacks. Existing catalog records, IDs and media keys are
unchanged. Batch 05 root PNGs are preserved and are not bundled or bound.

## Batch 05 — approved continuation

Batch 05 (EX-041–EX-050) continues ChebuFit Exercise Style v1 and the immutable
Batch 01 visual master. All ten owner-approved root PNGs were visually checked
against their existing catalog exercises. Their 1536×1024 RGB PNG signatures,
chunk checksums, dimensions and compressed image streams were verified before
integration. All ten SHA-256 values match the previously preserved source set;
there are no duplicate source hashes or competing source versions.

| Number | Existing stable ID | Russian name | Source → canonical archive/runtime filename |
| --- | --- | --- | --- |
| EX-041 | goblet-squat | Goblet-приседания | 41.png → EX-041-goblet-squat.png |
| EX-042 | romanian-deadlift | Румынская тяга | 42.png → EX-042-romanian-deadlift.png |
| EX-043 | leg-curl | Сгибание ног лёжа | 43.png → EX-043-leg-curl.png |
| EX-044 | seated-leg-curl | Сгибание ног сидя | 44.png → EX-044-seated-leg-curl.png |
| EX-045 | conventional-deadlift | Становая тяга | 45.png → EX-045-conventional-deadlift.png |
| EX-046 | barbell-hip-thrust | Hip Thrust со штангой | 46.png → EX-046-barbell-hip-thrust.png |
| EX-047 | glute-bridge | Ягодичный мост | 47.png → EX-047-glute-bridge.png |
| EX-048 | cable-glute-kickback | Отведение ноги назад в кроссовере | 48.png → EX-048-cable-glute-kickback.png |
| EX-049 | hip-abduction-machine | Отведение ног в тренажёре | 49.png → EX-049-hip-abduction-machine.png |
| EX-050 | standing-calf-raise | Подъём на носки стоя | 50.png → EX-050-standing-calf-raise.png |

The existing `leg-curl` and `cable-glute-kickback` identifiers are retained. EX-049
and EX-050 are the final versions explicitly accepted by the owner despite minor
technical imperfections. Their originals remain byte-identical; no artwork was
regenerated, edited or replaced. Tests pin the hashes of both accepted originals.

[batch-05.json](batch-05.json) follows the unchanged Batch 04 manifest schema with
actual original/runtime hashes, paths, byte sizes and batch dimensions. Originals
were copied unchanged into `originals/`, totaling 16,653,905 bytes. The established
`sips --resampleWidth 1200` pipeline produces 1200×800 runtime PNGs totaling
10,964,116 bytes (about 34% smaller), preserving the full 3:2 composition, colors,
equipment and exercise poses. One runtime file serves both thumbnail and detail.

Batches 01–04 assets, manifests and existing bindings remain unchanged. EX-040
retains Batch 04 artwork; EX-041/EX-050 use Batch 05; EX-051–EX-060 remain fallbacks.
Root sources and the extensionless `34` are preserved. No catalog records, exercise
IDs, instructions, media keys or UI behavior changed.

## Batch 06 — final approved continuation, 60/60 complete

Batch 06 (EX-051–EX-060) completes all 60 catalog illustrations. All ten root sources
were checked visually against existing canonical exercises, verified as valid RGB
PNGs, and assigned SHA-256 hashes before integration. No source was missing,
duplicated or ambiguous. Archive copies preserve every approved source byte;
Batches 01–05 artwork, manifests and registry bindings are unchanged.

| Number | Existing stable ID | Source → canonical archive/runtime filename | Original dimensions |
| --- | --- | --- | --- |
| EX-051 | seated-calf-raise | 51.png → EX-051-seated-calf-raise.png | 1536×1024 |
| EX-052 | crunch | 52.png → EX-052-crunch.png | 1536×1024 |
| EX-053 | hanging-leg-raise | 53.png → EX-053-hanging-leg-raise.png | 1536×1024 |
| EX-054 | hanging-knee-raise | 54.png → EX-054-hanging-knee-raise.png | 1536×1024 |
| EX-055 | plank | 55.png → EX-055-plank.png | 1774×887 |
| EX-056 | side-plank | 56.png → EX-056-side-plank.png | 1774×887 |
| EX-057 | cable-crunch | 57.png → EX-057-cable-crunch.png | 1774×887 |
| EX-058 | russian-twist | 58.png → EX-058-russian-twist.png | 1774×887 |
| EX-059 | farmers-walk | 59.png → EX-059-farmers-walk.png | 1774×887 |
| EX-060 | burpee | 60.png → EX-060-burpee.png | 1774×887 |

Originals total 17,573,871 bytes. Runtime assets total 11,164,037 bytes (about 36%
smaller), all on 1200×800 PNG canvases. The existing `sips --resampleWidth 1200`
processing produces 1200×800 content for EX-051–054. The wider EX-055–060 sources
retain 1200×600 content, centered with 100 transparent pixels above and below.
Padding copies every resampled RGB value unchanged, adds alpha only outside the
image, and preserves color metadata. No cropping, stretching, recoloring or
creative editing occurs. Each complete composition serves thumbnail and detail.

[batch-06.json](batch-06.json) retains existing provenance fields and records exact
hashes, byte sizes, IDs and paths. Because this batch contains mixed original
sizes, its batch-level `originalDimensions` is `null`; every entry supplies its
actual `originalDimensions`. Every entry also records a `contentRect` inside the
shared 1200×800 runtime canvas. Previous manifests retain their original schemas
and bytes. These metadata additions do not affect runtime exercise records.

**EX-060 is an explicit owner-approved exception to the two-panel format.** Its
single source contains five numbered phases in order: standing → squat/hands on
floor → plank → return to squat → jump. The approved source hash is pinned in
artwork tests. The rejected two-panel version is not used, and individual phases
are never cropped or exported separately. The complete sequence remains visible
in the existing contain-scaled hero. Only its list thumbnail is enlarged to
110×74pt because the default 44pt thumbnail made the five phases too small to read;
the other 59 thumbnails and all detail layouts retain their existing geometry.
The Batch 01 visual master and ChebuFit Exercise Style v1 remain unchanged.

`src/shared/assets/exercises.ts` retains all 60 reservations, and binds exactly sixty
existing files across approved Batches 01–06 with literal static require calls.
No dynamic paths or remote image hosting. Originals are never imported/bundled.
After approval, future images follow
this same registry convention, with EX-061+ reserved for later catalog additions.
Public numbers and canonical IDs are permanent; retired numbers are never reused.

The RN Image renderer keeps contain, centered artwork and a 3:2 hero up to 200pt,
with geometry independent of Dynamic Type. Thumbnails remain 44×44pt except the
approved five-phase EX-060 sequence, which alone uses 110×74pt for readability.
All detail layouts and the other 59 thumbnail layouts are unchanged. Complete
compositions serve as heroes; optional phaseAssetKeys remain unbound, never split
or cropped into derivatives.
Missing/unapproved art keeps the quiet fallback. Decorative images remain hidden
from VoiceOver; names and technique instructions carry the accessible information.

## Visual master specification

**Character**
- Same Chebu identity throughout: warm brown soft fur, naturally integrated warm
  orange/tan face, huge rounded furry ears with warm inner-ear tone, large brown
  eyes, small dark nose and subtle friendly smile.
- Compact athletic proportions and furry athletic limbs, never human-bodybuilder
  anatomy. Character identity must not drift between exercises.

**Outfit**
- Fitted white ChebuFit T-shirt with orange fruit mark and ChebuFit wordmark.
- Graphite/black athletic shorts with a small orange mark.
- White socks with restrained orange accents; chunky white/orange athletic sneakers.

**Render**
- Premium polished 3D cartoon CGI, detailed soft fur and soft studio lighting.
- Warm light peach/cream background; no saturated orange studio background.
- Graphite/black realistic gym equipment and restrained soft shadows.

**Exercise format**
- One image with two phases side-by-side: left = start, right = finish.
- Thin neutral/light divider. No START/FINISH text is required.
- No exercise title, arrows, anatomy overlays or decorative instructional text.
- Preserve full important body/equipment; no aggressive runtime crop/stretch.

**Priority order**
1. Biomechanical correctness.
2. Clear start/finish difference.
3. Character consistency.
4. Equipment correctness.
5. Visual polish.

No external copyrighted exercise art, scraped images, generated placeholder people
or inconsistent visual styles. This integration does not reinterpret the approved
examples. Any future correction to an approved original requires a newly reviewed
source, never an unrecorded edit of the archive.

## Validation and workspace

`npm run test:exercises` verifies the catalog/media contract, exactly sixty real static
imports, source/runtime hashes, mixed source dimensions, transparent padding, canonical
mapping, complete thumbnail/detail coverage and absent-phase/unknown-media fallback.
Node tests use a narrow PNG-import stub because numeric image handles are supplied
by Metro; Expo export and native simulator checks validate actual bundling/decoding.
No lint command/configuration is installed; do not add one for this batch.

Integration captures belong only in
`.artifacts/screenshots/exercise-art-batch-06/` for Batch 06; temporary checks/logs
belong in `.artifacts/exercise-art-batch-06/`. Previous captures remain in their
existing batch directories. Both remain gitignored. Do not create Desktop task
folders. Root sources `31.png`–`60.png` and the extensionless `34` remain untouched.

## TASK 23.3 — catalog alignment after artwork approval

The owner approved later catalog corrections for EX-017, EX-020 and EX-058:

| Number | Current catalog name | Illustrated variation / required equipment |
| --- | --- | --- |
| EX-017 | Жим штанги сидя | Seated barbell shoulder press; barbell, bench, rack |
| EX-020 | Подъём гантелей в стороны сидя | Seated dumbbell lateral raise; dumbbells, bench |
| EX-058 | Русские скручивания с медболом | Medicine-ball Russian twist with raised feet; medicine ball |

This resolves the later content-alignment findings without changing an approved
illustration, filename, hash, manifest or image binding. The Batch 02 content note
above records the state at that integration; the catalog now describes the approved
seated variations. Original mapping tables and manifest `nameRu` fields retain the
historical approval-time names. Current names/equipment/tracking are covered by the
catalog fixture and presentation tests, independently of artwork provenance.

The immutable Batch 01 visual master and all six approved batch manifests remain
unchanged. Alignment QA screenshots belong in
`.artifacts/screenshots/exercise-catalog-alignment/`; checks and export logs belong
in `.artifacts/exercise-catalog-alignment/`. Neither directory is committed.
