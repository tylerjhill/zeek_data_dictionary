# Zeek Log Dictionary

An interactive dictionary for [Zeek](https://zeek.org/) logs. It maps how the logs join, and it pulls the example records published in the current [Book of Zeek](https://docs.zeek.org/en/current/reference/logs/index.html).

## What you can do

- Browse every core log, its fields, and the logs it can join.
- Arm a pivot (`uid`, file id, hostname, hash, certificate, endpoints) and watch the graph keep only that neighborhood.
- Walk the pivot. The selection moves log to log, and the dock writes a `zeek-cut` query you can copy.
- Open the wire. It fetches the current Book of Zeek pages from docs.zeek.org, pulls the JSON examples out of them, and lets you pivot on a real uid, file id, or host. One hop follows a file id back to the connection that carried it.
- Search with `/`, jump with `Ctrl/Cmd-K`, and keep the console in dark mode. Light mode is one click away.

Dark mode is the default.
