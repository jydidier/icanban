# TODO

Findings of the audit of 2026-12-29, made on `999cd0e` plus the uncommitted
"configurable columns" work. Line numbers refer to that state: those of
`kanban.js` have moved since. Checked items have been fixed.

How each finding was established:

- **[tested]**: reproduced, in Thunderbird 153 or with the Android pages in a
  desktop browser against a Radicale server.
- **[read]**: deduced from the code, not reproduced.

Nothing was tried on an Android device.

## 1. Data loss or wrong data

- [x] **Saving a task can silently overwrite a change made elsewhere.**
  Only the changed
  fields are written, and a conflict on one of them is submitted to the user.
- [x] **Editing a task erases priorities other than 1, 5 and 9.**
  Shown as the
  nearest level, written only if changed.
- [x] **Editing a task erases its relation when the parent is not in the list.**
  It is listed and kept, as are the relations other than the parent.
- [x] **A double click on Save creates the task twice.**
  Save is disabled during
  the request.
- [x] **The edit dialog may show and save the previous task.**
  It is emptied first,
  usable once loaded, and closed if loading fails.
- [x] **Accounts can be lost after a temporary read error.**
  The error is displayed,
  and replacing the accounts has to be confirmed.

## 2. Security

- [ ] **Update DOMPurify (3.2.7).** `npm audit` on that version reports a high
  severity and about twenty advisories; the latest version is 3.5.2. Most concern options
  iCanban does not use, but at least the mutation XSS one (GHSA-h8r8-wccr-v5f2)
  has to be considered: descriptions come from shared calendars, and a script in
  the page could reach the calendars, and the stored passwords on Android.
- [ ] **Vendored libraries escape `npm audit`.** The files are identical to the
  npm packages (checked), but nothing reports their vulnerabilities. *Fix:* make
  them npm dependencies, copied by `scripts/lib.js`. Also behind: marked 15.0.7
  (18.4.5), Bootstrap 5.3.3 (5.3.9), Bootstrap Icons 1.11.3 (1.13.2).
- [ ] **No Content-Security-Policy in the Android pages.** [read] It would be the
  second barrier if the sanitizer fails. *Fix:* add a `<meta>` policy in
  `scripts/build-android.js`, starting from `default-src 'self'`.
- [ ] **Remote images in descriptions are loaded.** [tested] Whoever shares a
  task learns when it is displayed, and from which address. *Fix:* forbid remote
  images, or load them on request.
- [ ] **Calendar names are inserted as HTML** (`kanban.js:432`). [read] They are
  sanitized, so this is a weakness rather than a hole, but a name containing `<`
  is displayed wrongly. *Fix:* build the elements, as done elsewhere.
- [ ] **Task identifiers become element identifiers** (`kanban.js:717`). [read]
  A task whose `UID` is, for instance, `taskModal` is not displayed. *Fix:* keep
  the cards in a `Map`, or prefix the identifiers.

## 3. Bugs

### Board (both applications)

- [x] **A task without a percentage cannot be saved.**
  It is shown as 0.
- [x] **A due or start date cannot be removed.**
- [ ] **All-day due dates are shown with a time, and a day early west of
  Greenwich.** [tested] 2026-12-30 becomes "12/29/2026, 7:00 PM" in New York. The
  task also becomes overdue at the start of its day (`kanban.js:755`, `:759`).
- [ ] **Thunderbird: due dates in another time zone are wrong.** [tested]
  9:00 in New York shows as 9:00 in Paris instead of 15:00. The Android adapter
  converts them, the core does not. *Fix:* convert in
  `apps/thunderbird/platform/platform.js`, reusing the logic of `vtodo.js`.
- [ ] **Sort dialog: "None" is not selected and Apply fails.** [tested]
  `kanban.js:626` uses `nonePriority` instead of `noneSort`; applying then throws
  (`kanban.js:611`).
- [ ] **Sorting by priority displays a priority on tasks which have none.**
  [tested] The comparison modifies the tasks (`kanban.js:574`, `:581`).
- [x] **Filtering on priority "None" hides tasks without `PRIORITY`.**
  The
  filter uses the same levels as the dialog.
- [ ] **A filter on a deleted calendar empties the board in Thunderbird.**
  [tested] The query fails as a whole and only the console tells why.
  *Fix:* drop unknown calendars from the filter, and display errors.
- [ ] **The same task in two calendars is shown once.** [tested] The second one
  is skipped (`kanban.js:717`). An interrupted move leaves such a duplicate, which
  stays invisible.
- [ ] **Tasks which are each other's parent disappear.** [tested] They are counted
  but never displayed (`kanban.js:837`). *Fix:* show what remains at top level.
- [ ] **Completed tasks have no `COMPLETED` date in Thunderbird**, and the dialog
  can store `STATUS:COMPLETED` with 0 %. [tested] The Android adapter adds the
  date, not the percentage. *Fix:* set both in the core.
- [ ] **Errors are hardly visible in Thunderbird.** [read] `notifyError` only writes to
  the console there; a failed save at least leaves the dialog open.
- [ ] **Recurring tasks are completed as a whole.** [read] Moving one to Done
  completes the series. Decide how they should behave.
- [ ] The filter dialog adds a listener each time it opens (`kanban.js:485`) and
  looks for `#categoryPlaceholder`, which does not exist (`:469`). [read]
- [ ] Dropping something else than a card on the board throws (`kanban.js:114`). [read]

### icanban-thunderbird

- [ ] **A container named "icanban" is added each time the background script
  starts.** [tested] It is stopped when idle, so they accumulate, and an open
  board belongs to an older one: another tab is opened instead of selecting it.
  *Fix:* search for the board by its URL and remove the container.
- [ ] **A click may be lost when the background script wakes up.** [read] The
  listeners are registered after an `await` (`background.js`). They must be
  registered first.
- [ ] The menu entry is created each time the background script starts, which logs
  "The menu id kanbanMenuItem already exists". [tested] *Fix:* create it in
  `runtime.onInstalled`.
- [x] **The add-on was refused by Thunderbird 154 and later.** The limit is now
  `162.*`, tested. Try each new version, starting with the beta, then raise
  `strict_max_version`.
- [x] **The board stopped following changes after an update of the add-on**, until
  Thunderbird was restarted: the former module of the experiments stayed in
  memory. Its address now contains the version, which therefore has to be raised
  for each release.
- [ ] `homepage_url` still points to the former repository.

### icanban-android

- [ ] **The pages may be hidden by the system bars.** [read] The application draws
  edge to edge (`viewport-fit=cover`, SDK 37), but no style uses the safe area.
  To check first on a phone. *Fix:* pad with
  `var(--safe-area-inset-top, env(safe-area-inset-top))`, and likewise for the
  other sides.
- [ ] **A server which stops answering blocks its account.** [tested: still
  pending after 20 s] Requests to a server have no time limit of their own and are
  queued. The page gives up after 60 s, but the operation goes on: a task may be
  created after the error, and twice if retried. *Fix:* pass an abort signal to
  the requests, shorter than the 60 s of `rpc.js`.
- [ ] An unreachable server shows the same empty board as "no task", once its
  message has disappeared. [read]

## 4. Tests and tools

- [ ] **Try the application on a device**: Node.js start, bridge, secure storage,
  touch, back button, icons, system bars.
- [ ] **No continuous integration.** Run `npm test`, both builds and `npm audit`
  on each push, with Radicale as a service for the CalDAV tests.
- [ ] **The board has no automated test in the repository.** Only the columns,
  the adapter and the RPC have some. Browser tests of the pages would have
  caught most of section 3.
- [ ] Add a linter: ESLint would point out unused code and forgotten errors.
- [ ] `ExampleInstrumentedTest.java` is the template of Capacitor and expects
  another application identifier: it would fail. Remove or adapt it.

## 5. Maintenance

- [ ] **`kanban.js` (900 lines) does everything**, and reads its state from the
  page. Split cards, task dialog, filter and sort. Moving the
  sort and filter rules out of the page also makes them testable.
- [ ] **Remove the unused experiments.** `calendar_provider` (861 lines),
  `calendarItemAction` and `calendarItemDetails` are loaded at startup, use the
  internals of Thunderbird and may break with any version. iCanban only uses
  `calendars` and `items`. Beware: `calendar_provider` also registers the
  `resource://` address of the shared module, which has to be moved first.
- [ ] Remove unneeded permissions from the manifest: `theme` and
  `menus.overrideContext` now; `cookies` and `contextualIdentities` with the
  container.
- [ ] **Complete `THIRD-PARTY-LICENSES.md`** with what the APK distributes:
  ical.js, tsdav and its dependencies, Capacitor, the Capawesome and Aparajita
  plugins, Node.js. DOMPurify is missing too. To do before the first release.
- [ ] The version is repeated in `package.json`, `manifest.json` and
  `build.gradle`. Raise it for the columns, and derive it from a single place.
- [ ] `FileProvider` is declared with the whole external storage and is not used:
  remove it from `AndroidManifest.xml`.
- [ ] Remove the `console.log` calls which write the content of tasks
  (`kanban.js:827`, `:840`, `:848`).

## 6. Performance and comfort

- [ ] Each card requests its calendar one after the other (`kanban.js:726`): load
  the calendars once per refresh.
- [ ] Each change redraws the whole board, which folds the descriptions back.
- [ ] A changed calendar is downloaded entirely, completed tasks included. Use
  `sync-collection`, or only fetch the tasks whose `ETag` changed.
- [ ] A parent can only be chosen after a task has been created.
- [ ] `data-bs-theme="auto"` is not known to Bootstrap: there is no dark theme.
- [ ] Accessibility: card actions are links without address or label, so they are
  out of reach of the keyboard and unnamed for screen readers; the labels of the
  sort dialog point to missing identifiers; `<html>` has no `lang`.

## Checked, nothing to report

- `npm audit`: no known vulnerability in the npm dependencies.
- No keystore file, and no hard-coded password apart from a test value, found by a
  pattern search of the git history.
- Accounts: encrypted storage, passwords never displayed, application excluded from
  backups, warning before plain `http`.
- No network port is opened by the Android application.
- Interrupted moves duplicate a task rather than lose it.

## Suggested order

1. DOMPurify, the security policy and the licences, before publishing an APK.
2. A trial on a phone, starting with the system bars.
3. Browser tests and continuous integration, before splitting `kanban.js`.
