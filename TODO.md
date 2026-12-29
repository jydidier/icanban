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

- [x] **DOMPurify 3.2.7 had known vulnerabilities.**
  Updated to 3.5.2, with a short list of allowed elements and attributes.
- [x] **Vendored libraries escaped `npm audit`.**
  They are npm dependencies of `packages/core`, updated, and copied by the build.
- [x] **No Content-Security-Policy in the Android pages.**
  Each page has one, the board of Thunderbird included.
- [x] **Remote images in descriptions were loaded.**
  They are replaced by a link.
- [x] **Calendar names were inserted as HTML.**
- [x] **Task identifiers became element identifiers.**
  They have a prefix and contain the calendar.

## 3. Bugs

### Board (both applications)

- [x] **A task without a percentage cannot be saved.**
  It is shown as 0.
- [x] **A due or start date cannot be removed.**
- [x] **All-day due dates are shown with a time, and a day early west of
  Greenwich.** [tested] 2026-12-30 becomes "12/29/2026, 7:00 PM" in New York. The
  task also becomes overdue at the start of its day (`kanban.js:755`, `:759`).
- [x] **Thunderbird: due dates in another time zone are wrong.** [tested]
  9:00 in New York shows as 9:00 in Paris instead of 15:00. The Android adapter
  converts them, the core does not. *Fix:* convert in
  `apps/thunderbird/platform/platform.js`, reusing the logic of `vtodo.js`.
- [x] **Sort dialog: "None" is not selected and Apply fails.** [tested]
  `kanban.js:626` uses `nonePriority` instead of `noneSort`; applying then throws
  (`kanban.js:611`).
- [x] **Sorting by priority displays a priority on tasks which have none.**
  [tested] The comparison modifies the tasks (`kanban.js:574`, `:581`).
- [x] **Filtering on priority "None" hides tasks without `PRIORITY`.**
  The
  filter uses the same levels as the dialog.
- [x] **A filter on a deleted calendar empties the board in Thunderbird.**
  [tested] The query fails as a whole and only the console tells why.
  *Fix:* drop unknown calendars from the filter, and display errors.
- [x] **The same task in two calendars was shown once.**
- [x] **Tasks which are each other's parent disappear.** [tested] They are counted
  but never displayed (`kanban.js:837`). *Fix:* show what remains at top level.
- [x] **Completed tasks have no `COMPLETED` date in Thunderbird**, and the dialog
  can store `STATUS:COMPLETED` with 0 %. [tested] The Android adapter adds the
  date, not the percentage. *Fix:* set both in the core.
- [x] **Errors are hardly visible in Thunderbird.** [read] `notifyError` only writes to
  the console there; a failed save at least leaves the dialog open.
- [x] **Recurring tasks are completed as a whole.** [read] Moving one to Done
  completes the series. They now have a symbol, and
  the board asks before completing the whole series.
- [x] The filter dialog adds a listener each time it opens (`kanban.js:485`) and
  looks for `#categoryPlaceholder`, which does not exist (`:469`). [read]
- [x] Dropping something else than a card on the board throws (`kanban.js:114`). [read]

### icanban-thunderbird

- [x] **A container named "icanban" is added each time the background script
  starts.** [tested] It is stopped when idle, so they accumulate, and an open
  board belongs to an older one: another tab is opened instead of selecting it.
  *Fix:* search for the board by its URL and remove the container.
- [x] **A click may be lost when the background script wakes up.** [read] The
  listeners are registered after an `await` (`background.js`). They must be
  registered first.
- [x] The menu entry is created each time the background script starts, which logs
  "The menu id kanbanMenuItem already exists". [tested] The error is now
  ignored: creating it each time also covers an add-on disabled then enabled.
- [x] **The add-on was refused by Thunderbird 154 and later.** The limit is now
  `162.*`, tested. Try each new version, starting with the beta, then raise
  `strict_max_version`.
- [x] **The board stopped following changes after an update of the add-on**, until
  Thunderbird was restarted: the former module of the experiments stayed in
  memory. Its address now contains the version, which therefore has to be raised
  for each release.
- [x] `homepage_url` pointed to the former repository.

### icanban-android

- [ ] **The pages may be hidden by the system bars.** [read] The application draws
  edge to edge (`viewport-fit=cover`, SDK 37), but no style uses the safe area.
  The pages no longer declare `viewport-fit=cover`: Capacitor then keeps them,
  dialogs included, out of the bars. To confirm on a phone or an emulator, with
  the light and dark themes and the keyboard open.
- [x] **A server which stops answering blocks its account.** [tested: still
  pending after 20 s] Requests to a server have no time limit of their own and are
  queued. The page gives up after 60 s, but the operation goes on: a task may be
  created after the error, and twice if retried. *Fix:* pass an abort signal to
  the requests, shorter than the 60 s of `rpc.js`.
- [x] An unreachable server shows the same empty board as "no task", once its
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

- [x] **`kanban.js` (900 lines) did everything**, and read its state from the
  page. Split cards, task dialog, filter and sort. Moving the
  sort and filter rules out of the page also makes them testable.
- [x] Remove unneeded permissions from the manifest: `theme` and
  `menus.overrideContext`.
- [ ] Remove the `cookies` and `contextualIdentities` permissions once the users
  of 1.3.0 have updated: `background.js` needs them to remove the
  containers left by that version.
- [x] **`THIRD-PARTY-LICENSES.md` was incomplete.** Keep it up to date when a
  dependency is added, and replace `apps/android/licenses/NODEJS-LICENSE.txt` with
  the one of the new version when the Capawesome plugin changes its Node.js.
- [x] The licenses were included in the APK, but no page displayed them. They are
  now in the help dialog of both applications.
- [x] The version was repeated in `package.json`, `manifest.json` and
  `build.gradle`. It is now 1.4.0, only written in the `package.json` of the root.
- [x] `FileProvider` was declared with the whole external storage and was not used.
- [x] Remove the `console.log` calls which write the content of tasks
  (`kanban.js:827`, `:840`, `:848`).

## 6. Performance and comfort

- [x] Each card requested its calendar one after the other. Each calendar is now
  requested once per refresh.
- [x] Each change redrew the whole board, which folded the descriptions back. The
  cards of the tasks which have not changed stay in place.
- [x] A changed calendar was downloaded entirely, completed tasks included. Only the
  tasks whose `ETag` changed are; the first display still downloads all of them.
- [x] A parent could only be chosen after a task had been created.
- [x] `data-bs-theme="auto"` is not known to Bootstrap: there was no dark theme. The
  theme is now the one of the system. To check on a phone.
- [x] Accessibility: card actions were links without address or label, so they were
  out of reach of the keyboard and unnamed for screen readers; the labels of the
  sort dialog pointed to missing identifiers; `<html>` had no `lang`.

## Checked, nothing to report

- `npm audit`: no known vulnerability in the npm dependencies.
- No keystore file, and no hard-coded password apart from a test value, found by a
  pattern search of the git history.
- Accounts: encrypted storage, passwords never displayed, application excluded from
  backups, warning before plain `http`.
- No network port is opened by the Android application.
- Interrupted moves duplicate a task rather than lose it.

## Suggested order

1. A trial on a phone, starting with the system bars.
2. Browser tests and continuous integration.
