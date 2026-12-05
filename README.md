# Zeek Log Dictionary

A dark hunting console for [Zeek](https://zeek.org/) logs. It maps how the logs join, and it pulls the example records from the current [Book of Zeek](https://docs.zeek.org/en/current/reference/logs/index.html) so you can pivot on a real `uid`, file id, or hostname.

**Live:** [tylerjhill.com/zeek](https://tylerjhill.com/zeek/)

![Zeek Dictionary in dark mode: the log list, the relationship graph centered on conn.log, and the field inspector](docs/screenshots/console.jpg)

Thirty-four logs. Six categories. Dark by default, light one click away.

## Arm a pivot

Every useful join in Zeek is a key that shows up in more than one log.

| Key | What it follows |
| --- | --- |
| `uid` | One connection, across every log Zeek wrote for it |
| File id | A file from the protocol that carried it into `files.log`, hashes, and certificates |
| Address | A host when the logs do not share a `uid` |
| Hostname | The same name in DNS, HTTP Host, and TLS SNI |
| Hash | The same bytes, wherever they moved |
| Certificate | A serial from the handshake to `x509.log` |

Click the pivot mark on a field. The graph keeps that neighborhood, the dock lists the logs on the path, and Play walks them.

![Connection UID armed. The graph lights every log that carries uid, and the dock lists the path.](docs/screenshots/pivot.jpg)

The Pivots tab writes the `zeek-cut` for that path. Copy it and run it on a sensor.

![The Pivots tab for conn.log, with Connection UID armed and a zeek-cut query for conn, dns, http, ssl, and files](docs/screenshots/joins.jpg)

Double-click a node to isolate its neighbors. `Esc` clears the pivot.

## Pull the book

Wire fetches the current log pages from docs.zeek.org, pulls the JSON examples out of them, and lists the records with the keys you can pivot.

![The Wire tab showing Book of Zeek 9.0.2 examples, including DNS and PostgreSQL records](docs/screenshots/wire.jpg)

Click a value. The feed keeps only that chain, including the hop from a file id back to the connection that carried it. If the book does not answer, the console falls back to excerpts from the same pages.

![A DNS uid from the Book of Zeek, followed. The feed shows the two records on that pivot and the graph dims everything else.](docs/screenshots/wire-pivot.jpg)

## Jump

| Key | Does |
| --- | --- |
| `/` | Focus search across logs and fields |
| `Ctrl` `K` or `Cmd` `K` | Open the palette |
| `1` `2` `3` `4` | Fields, Pivots, Hunt, Wire |
| `Esc` | Close the palette, or clear the pivot |

![The command palette searching server_name, with hits in ssl.log and quic.log](docs/screenshots/palette.jpg)

Hunt is the worked examples: a suspicious connection, a file, a certificate. Each one is a short `zeek-cut` path you can copy.

## Run it

```bash
npm install
npm run dev
```

```bash
npm run build
npm run preview
```

A local `npm run dev` serves the app at `/`. The copy at [tylerjhill.com/zeek](https://tylerjhill.com/zeek/) is built with `vite build --base /zeek/`.

## Where things live

| Path | What it is |
| --- | --- |
| `src/data/zeekLogs.ts` | Schemas, fields, and the edges between logs |
| `src/lib/pivots.ts` | Join families and the `zeek-cut` query |
| `src/lib/liveLogs.ts` | Book of Zeek fetch, record parsing, and multi-hop chains |
| `src/components/` | Graph, dock, inspector, palette, and wire |

React, TypeScript, Vite, Tailwind, D3, and Framer Motion.

The example records belong to the Book of Zeek. They are fetched when you open the console, not stored in this repo.
