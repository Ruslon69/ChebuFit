# Body measurements

The Progress tab keeps workout analytics as its default view. Measurements has
four independent series. The entry form is shared by history and Quick Add.
Today reads the latest weight and its change since the preceding recorded date.
There is no assumed goal or judgment of the direction of change.

Each metric has one reading per local calendar day. Weight uses integer grams
and circumferences use integer millimetres. The UI accepts decimal commas and
points, shows dates as DD.MM.YYYY and rejects future dates. Existing readings
can be replaced explicitly or removed after confirmation. The service serializes
changes, checks expected values and refuses to overwrite an unreadable store.
Storage is scoped to real or developmentDemo under @chebufit/measurements.

Charts use elapsed calendar days, including gaps. History retains every reading.
The plot retains the first and last readings plus local extrema in at most 30
groups, so large histories do not produce unbounded native chart views.

Only a new weight log for the current day queues a fact, stored alongside the
reading. The wallet receives a date and action time, never the measured value.
Existing wallet rules grant at most one weekly orange and the lifetime welcome
bonus if eligible. Weight does not qualify an active day. Edits, backfill, removal
and circumferences do not queue rewards. Pending facts retry at startup, on
foreground and on changes. Removing the reading does not reverse a grant.

Run `npm run test:measurements` to exercise parsing, isolation, charts, recovery
and reward caps.
