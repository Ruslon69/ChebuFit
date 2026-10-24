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
| 02 | EX-011–EX-020 | Not started |
| 03 | EX-021–EX-030 | Not started |
| 04 | EX-031–EX-040 | Not started |
| 05 | EX-041–EX-050 | Not started |
| 06 | EX-051–EX-060 | Not started |

These are art-production batches, not exercise-domain behavior. Use permanent EX
numbers and canonical IDs, never the alphabetically sorted UI list's positions.
No exercise records, IDs, instructions or media keys changed in this integration.
EX-011+ retain their existing unbound-key/fallback behavior.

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

`src/shared/assets/exercises.ts` retains all 60 reservations, but binds exactly ten
existing files with literal static require calls. No dynamic paths or remote image
hosting. Originals are never imported/bundled. After approval, future images follow
this same registry convention, with EX-061+ reserved for later catalog additions.
Public numbers and canonical IDs are permanent; retired numbers are never reused.

The existing RN Image renderer is unchanged: contain, centered, 44pt thumbnails,
3:2 hero up to 200pt, geometry independent of Dynamic Type. The full paired artwork
is the hero; optional phaseAssetKeys remain unbound, not split/cropped derivatives.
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

`npm run test:exercises` verifies the catalog/media contract, exactly ten real static
imports, source/runtime hashes, dimensions, canonical mapping and EX-011+ fallback.
Node tests use a narrow PNG-import stub because numeric image handles are supplied
by Metro; Expo export and native simulator checks validate actual bundling/decoding.
No lint command/configuration is installed; do not add one for this batch.

Integration captures belong only in
`.artifacts/screenshots/exercise-art-batch-01/`; temporary checks/logs belong in
`.artifacts/exercise-art-batch-01/`. Both remain gitignored. Do not create Desktop
task folders. Batch 02 is not started by this work.
