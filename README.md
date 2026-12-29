<img src="packages/core/images/icanban.svg" alt="" width="96"/>

# iCanban

iCanban shows iCalendar tasks (`VTODO`) as a Kanban board. This repository
holds the two applications and what they share:

| Application | Tasks come from | Output |
| --- | --- | --- |
| [icanban-thunderbird](apps/thunderbird) | the calendars of Thunderbird | XPI add-on |
| [icanban-android](apps/android) | one or several CalDAV accounts | APK |

It replaces the `icanban-thunderbird` and `icanban-express` repositories, whose
histories are part of this one.

## Columns

The *Columns* button renames the columns of the board, and splits "In process"
into several ones, told apart by a category. For a development process:

| Column | Status | Category |
| --- | --- | --- |
| Backlog | `NEEDS-ACTION` | |
| Doing | `IN-PROCESS` | Doing |
| Review | `IN-PROCESS` | Review |
| Done | `COMPLETED` | |

The columns are configured on each device. Use the same categories everywhere to
get the same board.

## Quick start

Node.js 24 or later is required.

```
npm install
npm test
npm run build:thunderbird   # dist/icanban-thunderbird-<version>.xpi
npm run build:android       # APKs, see docs/BUILD.md for the requirements
```

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the three layers and their contracts
- [docs/BUILD.md](docs/BUILD.md): building, trying and testing
- [Releasing on GitHub](docs/BUILD.md#releasing-on-github): signing key and
  publication of the Android application

## License

[MPL-2.0](LICENSE). See [NOTICE.md](NOTICE.md) for third-party components.
