# Architecture

```
packages/core        1. core: board pages, jCal model, translations
packages/adapter     2. adaptation layer: Thunderbird's calendar API over CalDAV
  src/client            runs in the pages
  src/node              runs in Node.js
apps/thunderbird     3. platform: manifest, calendar experiments, platform.js
apps/android         3. platform: Capacitor project, accounts page, platform.js
scripts              assembles core + platform in dist/
```

`icanban-thunderbird` uses layers 1 and 3 only: Thunderbird provides the
calendar API. `icanban-android` uses all of them.

## From the core to the platform

The core is plain JavaScript, without any build step, and knows nothing about
the platform. It imports `../platform/platform.js`, which each application
provides, with these exports:

| Export | Role |
| --- | --- |
| `calendars`, `items` | same methods and events as `messenger.calendar` in the Thunderbird experiments |
| `i18n.getMessage(key)` | translated text |
| `storage.get(key)`, `storage.set(key, value)` | asynchronous preferences |
| `notifyError(error)` | tells the user about a failure |
| `setupPage()` | optional; called before the first display, may fill `#platformActions` in the toolbar |

Beware of the order of the arguments: `items.move(fromCalendarId, id, toCalendarId)`.

## Scripts of the board

| Script | Role |
| --- | --- |
| `kanban.js` | entry point: state of the board, columns, drag and drop, refresh |
| `cards.js` | cards |
| `theme.js` | light or dark theme of the system, for every page |
| `taskdialog.js`, `filterdialog.js`, `sortdialog.js`, `columnsettings.js`, `licenses.js` | dialogs |
| `taskedit.js`, `filter.js`, `sort.js`, `columns.js`, `subtasks.js`, `dates.js` | rules, without any access to the page: tested in `packages/core/test` |

`kanban.js` owns the state. The dialogs read it through functions, and give the
choices of the user back through others (`onApply`, `onSave`).

A refresh reads all the tasks again, but only replaces the cards of those which
changed: the others keep what the user unfolded, the focus and their place.

## Security

Tasks may come from shared calendars: their content is never trusted.

- `scripts/description.js` renders the descriptions. It only keeps text and
  links; images become links, as loading them would tell who reads the task.
- Everything else is inserted as text, never as HTML.
- Each page has a `Content-Security-Policy`: no inline script, nothing loaded
  from or sent to another host. On Android, only Node.js reaches the servers.
- The libraries of the pages are npm dependencies of `packages/core`, with exact
  versions, so that `npm audit` covers them. `scripts/lib.js` copies them to
  `vendor/`.

## Columns

`scripts/columns.js` decides which column shows a task, from its `STATUS` and,
for `IN-PROCESS` tasks, its `CATEGORIES`. The configuration is a preference of
each device (`icanban-columns`), it is not sent to the calendars.

- Moving a task to a column gives it the category of that column and removes
  those of the other columns. All its other categories are kept.
- The first `IN-PROCESS` column also shows the tasks which have the category of
  none of these columns. They are not modified until they are moved or saved.
- Categories are compared regardless of case.
- `CANCELLED` tasks are shown in the last column and keep their status.

## Editing a task

`scripts/taskedit.js` compares the dialog with what it showed first, and only
writes the fields the user changed in the latest version of the task. If one of
them was also changed elsewhere meanwhile, the user is asked before it is
replaced.

## icanban-android

```
board.html ── platform.js ── adapter/client ══ Capawesome bridge ══ adapter/node ── CalDAV
                   └── Android Keystore (accounts)
```

- Pages and Node.js exchange `{ id, method, params }` requests and their
  responses over the plugin's message bridge. No network port is opened.
- Accounts are stored encrypted by the pages, and handed over to Node.js, which
  only keeps them in memory.
- The application works online only. Each display of the board asks the servers
  what changed: in the calendars whose `ctag` differs, only the tasks whose `ETag`
  does are downloaded again.
- Operations on an account run one at a time. A server has 15 s to start answering
  a request, and an operation 45 s, waiting included: nothing goes on once the
  pages, after 60 s, have given up. Accounts which could not be read are listed
  above the board, in `#platformStatus`.
- Changes are sent with the last known `ETag` of the task: one modified since then
  is reported as a conflict.
- `adapter/node/vtodo.js` converts tasks. The pages work with UTC or device
  time; dates which were not edited keep their original time zone.
- `account.auth.type` selects an entry of `adapter/node/auth.js`. Only `basic`
  exists; OAuth would be another entry. Google is out of reach this way: its
  CalDAV interface does not support `VTODO`.
