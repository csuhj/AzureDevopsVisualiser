# Azure DevOps Work Item Swimlane Visualiser — Specification

## Purpose

A single-page Angular app that visually replays how work items moved through Azure DevOps workflow states over a given export's timeline (originally built around a two-sprint export, but not tied to any particular sprints), to help the team spot process blockages (states where work piles up or stalls).

## Data sources

No data is bundled with the app. When nothing is loaded, the page offers two ways in, side by side. Both produce the same `WorkItemRevision[]` behind the `WorkItemDataSource` interface, so nothing downstream knows which was used.

### CSV export

- The user drags and drops a work item history CSV export onto the UI (or clicks the drop zone to browse for one); it's parsed client-side, entirely in the browser — the file never leaves the machine and no CSV is committed to the repo.
- An optional **Azure DevOps project link** field under the drop zone makes the cards link to their work items. Any link from the project works (a work item, a board, the project page, or just the organisation name): the organisation and project are kept and `/_workitems/edit/{id}` is appended. It's remembered in `localStorage`, and starts from the connection form's saved organisation and project. An invalid link is flagged under the field and the file loads without links.
- This makes the app usable against any export matching the expected column headers (see `src/app/core/data/models/work-item-revision.model.ts`), not just one specific sprint pair.

### Live Azure DevOps connection

- The user enters an organisation (name or URL), a project and a personal access token (PAT) with the **Work Items (Read)** scope, then picks one or more sprints from the project's iteration tree (dated iterations that have started, newest first, current one marked) and whether to include only stories and bugs (the default: requirement and bug categories) or all work item types.
- Everything runs in the browser: Azure DevOps Services supports CORS for PAT-authenticated requests, so there is no server of our own. Requests go only to the organisation URL, with `credentials: 'omit'` (no cookies).
- A "How do I get a personal access token?" link under the form opens a modal dialog. It explains what a PAT is, the steps to create one (New Token, name, organisation, expiry, **Custom defined** scopes with only **Work Items → Read**), and links directly to the user's tokens page (`{organisation URL}/_usersSettings/tokens`, built from the organisation field; without one, it says where to find the page). The dialog has its own token field bound to the form's. **Use this token** (or Enter) closes it and loads the sprint list if the form is complete.
- The PAT is kept in `sessionStorage` (dropped when the tab closes). A **Remember the token in this browser** tickbox, off by default and also shown in the help dialog (both bound to the same setting), keeps it in `localStorage` too, under the same key, so a new tab can connect without re-entering it. The tickbox starts from whether a PAT is remembered. Ticking it stores the PAT in use straight away. Unticking it removes the `localStorage` copy straight away and keeps the PAT for this tab. **Forget PAT** removes it from both and unticks the box. The note under the field says where the token is kept and, when remembered, that anyone using the browser profile could read it. Organisation, project, type choice, selected sprints and the overrun days are remembered in `localStorage`. If all three connection fields are present on load, the sprint list is fetched straight away.
- Which items: WIQL can only match an item's iteration path at a single moment (there's no "was ever" for iteration paths), so the app runs one `ASOF` query per day of each selected sprint plus each sprint's last moment (or "now" for a running sprint), capped at about 60 queries, and takes the union. Items added and removed again within the same day can be missed.
- History: each item's `/updates` history is fetched (6 in flight, paged at 200) and replayed into one revision per change to state, reason, title, iteration path, assigned to or board column. Request count scales with the sprints' size, not the project's.
- Board: alongside the item search, the project default team's stories board is read (`work/backlogconfiguration` for the requirements backlog's name, then `work/boards/{name}`): its columns in order, each column's state per work item type, and the team's own `WEF_…_Kanban.Column` field. Each revision's board column is the one recorded in that field, if it's still a column on the board and consistent with the item's state; otherwise the first column the item's type and state map to (history from before the item was on the board, renamed or removed columns). States no column holds (e.g. Removed) have no column. If the board can't be read, the load still succeeds with state lanes and a note saying why.
- Window: revisions are clipped to the selected sprints' span plus an overrun period (first sprint's start → N days after the last sprint's end, default 7, 0–28, set in the form; capped at now), so work that finishes after the sprint can still be followed. An item's last revision before the window opens is carried in at the window start, so it appears in its lane from the first frame without stretching the timeline back to its creation. Its time in lane still counts from when it really entered the lane, worked out from the full history that's fetched anyway, separately for states and board columns (`stateSince` / `boardColumnSince` on that revision). That includes time spent in the lane before the item moved into the selected sprint. Items never in a selected sprint while the sprints themselves ran are dropped (joining one during the overrun period doesn't count).
- The window is passed on as the explicit timeline range (so the scrubber reaches its end even if nothing changes in the overrun days), and the selected sprints as timeboxes to draw on the scrubber.
- After loading, the iteration filter is pre-set to the selected sprints, so the board shows each item only while it's in one of them (the sprint board view). Clearing the filter shows everything fetched.
- Throttling (429/503) is retried with exponential backoff; a rejected PAT (401, or 203 with a sign-in page), access denied, not found and unreachable organisation each get a specific message.

## Timeline scope

- For a CSV export, the visualised timeline window is the full span of the loaded data: from its earliest to its latest revision timestamp, across every iteration/sprint value present. There is no hardcoded sprint scoping — a differently-scoped export (different sprint numbers, more or fewer sprints) works without code changes.
- For a live Azure DevOps load, the window is the selected sprints plus the overrun days (see above), widened if necessary to cover every revision.
- Each newly loaded dataset starts paused at the beginning of its own window.
- The sprint/iteration filter's chip list (see below) is likewise derived from the distinct iteration-path values found in the loaded file, not a fixed pair of names.

## Swimlanes

- A live Azure DevOps load shows the team board's columns as lanes by default, with a **Lanes: Board columns / States** switch in the header (switching keeps the current position). Board column lanes are every column in board order, even empty ones, then any item states with no column, alphabetically. Cards move when their recorded column changes, so moves between columns that share a state show; split columns (Doing/Done) are one lane.
- Otherwise (a CSV file, the States option, or a board that couldn't be read): one lane per distinct `Work Item Revision State` value. These lanes are NOT hand-mapped/grouped — they reflect the raw ADO states.
- Known states today (11), in workflow order: `New → Active → Blocked → Design review → Code review → Resolved → Fixed → Testing in progress → Partner Preview → Closed → Obsolete`. (`Blocked` is a side-branch off `Active`, not a strict pipeline stage — positioned accordingly.)
- Lane order is data-driven (not hardcoded as a closed enum): unrecognized future state values are appended at the end rather than crashing or being dropped.
- Each lane header shows the current count of visible cards in that lane, e.g. `Active (12 cards)` — this reflects whatever assignee/sprint filters are currently active, so it's always "how many cards are actually shown right now," not a raw total.

## Work item boxes

- Each visible work item (in normal mode) is a box/card showing: ID, title (truncated), current assignee, and how long it's been sitting in its current lane, formatted as `HH:MM`, or `D days HH:MM` once the stay reaches 24 hours or more (e.g. `(14 days 03:30)`) — seconds aren't shown.
  - For a live load this is the true time in the lane, even when the item entered it before the window opened (see Window above).
  - For a CSV file it can only count from the item's first revision in the file. An export that starts partway through its items' histories (e.g. one limited to the sprints' dates) under-counts items that were already in their lane when it starts.
- Boxes within a lane are ordered **oldest-first by time since entering that lane** (i.e. descending age), not by work item ID. This is stable in the sense that matters: for any two items that both remain in the same lane, their relative order never changes purely from time passing — order only shifts when an item's own state actually changes (exactly when it should move) or when compaction closes a gap after another item leaves.
- Hovering over a box (in either mode) shows a tooltip beside it with the full title, ID, assignee, lane and time in lane. It follows the box and keeps counting during playback, and stays in view: it flips to the box's left near the right edge of the visible board, and opens upwards near the bottom. Unassigned items show as "Unassigned", as in the assignee filter.
- Opening a work item in Azure DevOps (a new tab), for live loads and for CSV loads given a project link: in normal mode the card's title is a link; in compact mode, double-click the square (its tooltip says so).
- Lane headers show their full name on hover, for names cut short in compact mode.
- Clicking a box for full detail (revision history, reasons) is **not** in v1 scope — a natural future extension.

## Compact mode

- A "Compact mode" toggle in the timeline controls, off by default.
- **Off**: the app behaves as described above (full-size cards with title/ID/assignee/duration, wide lanes).
- **On**: every lane renders much narrower and every card shrinks to a small, detail-free 16px square (no text at all; hover for the tooltip), 6 per row — sized so all lanes fit on screen at once on a typical window, at the cost of per-card detail. This is a density/count view: watch how many cards are in each lane and how that count flows over time, with the same playback/animation behaviour as normal mode (including the count shown in each lane header).

## Timeline controls

- **Play / Pause** button.
- **Scrubber/slider** spanning the loaded data's timeline window; draggable to jump to any point instantly. For a live load, each selected sprint is drawn as a labelled band under the slider, with a dashed "after sprint" band for the overrun days, and the time readout names the sprint at the current position (or "after <last sprint>") on a second line. The readout has a fixed width, so the scrubber never resizes as the time changes. The slider is custom-drawn with its track inset by half the thumb width, so the track's ends, the thumb's travel and the sprint bands beneath all line up.
- Real-time playback treats the end of the window as a final stop, so a quiet stretch after the last change (e.g. the overrun days) is skipped like any other idle gap.
- **Two playback modes**, user-switchable via a toggle, sharing the same scrubber and play/pause:
  - **Event-stepped**: play advances strictly through the ordered sequence of actual **state-change (lane transition) events** — same-state revisions (reassignment, title/reason edits with no lane movement) are skipped by default, since they're ~76% of all revisions and wouldn't visibly move anything. The delay between steps (ms) is user-adjustable.
  - **Real-time scaled**: play advances using real elapsed calendar time mapped through a configurable compression ratio (sim-seconds per real day, user-adjustable), so pacing reflects true gaps between updates (including quiet nights/weekends), capped so no single idle gap stalls playback indefinitely.
- Switching modes mid-playback preserves the current position.
- **Compact mode** toggle (see above) lives alongside these controls.

## Filters

- Both filters are dropdowns sharing one row with the Lanes switch: a button summarising the selection (`Assignee: All`, `Iteration: Sprint 188`, `Assignee: Alice Smith +2`; highlighted while a filter is active) opens a popup with a short note on how the filter applies, a checkbox per value and a **Show all** button. Nothing ticked means no filter. The popup stays open while ticking, and closes on a click elsewhere, Escape (focus returns to the button) or tabbing away.

## Assignee filter

- One option per assignee (including an explicit "Unassigned" option for the CSV's `Unclassified` value).
- Filtering is **dynamic / time-aware**: a work item is shown or hidden based on **who it's assigned to at the current timeline position**, not a fixed whole-timeline assignee. This means a box can appear or disappear mid-playback if a reassignment event moves it in or out of the selected filter — this is intentional, reflecting true historical ownership at each point in time.
- Filtering never changes the scrubber's date range — it only hides/shows boxes (and updates the lane card counts).

## Sprint / iteration filter

- One option per distinct iteration-path value (last path segment) found in the loaded data.
- Same dynamic/time-aware semantics as the assignee filter: a work item is shown or hidden based on **which sprint/iteration it's tagged to at the current timeline position**. An item that moves between iterations partway through the window will appear or disappear from a single-sprint filter exactly as it crosses that boundary.
- Filtering never changes the scrubber's date range — it only hides/shows boxes (and updates the lane card counts).

## Layout

- The timeline controls, the filter row and the Lanes switch are pinned in a fixed header area at the top of the page.
- The header's first row says what's loaded, with the **Load different data** button beside it. For a live load: the chosen sprints (as named in the sprint picker, oldest first), the project, the work item types, any overrun days and the timeline's date span. For a CSV file: the file name and the date span. The iteration filter lists every sprint the loaded items were in, which can be more than were chosen, so this row is where to check what was actually loaded.
- The swimlane board scrolls independently beneath that header (horizontally to pan across lanes, vertically if a lane has more cards than fit on screen) — panning the board never scrolls the controls out of view.

## Non-goals for v1

- No login/auth, no multi-user/collaboration features.
- No editing of work item data (read-only visualisation).
- No box click-through detail panel, no free-text search (candidates for a later iteration).

## Future extensions

- Box click-through detail panel and free-text search/filter by title/ID.
- Board columns for CSV loads (would need a Board Column column in the export) and a choice of team for live loads (currently the project's default team).
