# Demo: a tour from the dashboard to a phone

Everything runs on one computer. Add a tour folder in the dashboard, publish it, and walk through it on
a simulator or on a phone on the same Wi-Fi.

## What you need

- Docker, Node 24 and pnpm, and `pnpm install` done once.
- A `.env` file at the root, copied from `.env.example`, with an `AUTH_SECRET` of your own.
- The app as a development build on the phone or simulator (below).

## Start

The first time, on an empty local database. This makes your sign-in and the sample houses:

```
pnpm demo --name "Full Name" --email you@example.com
```

Every time after that:

```
pnpm demo
```

It starts the database, the storage, the API, the worker, the dashboard and the app's dev server, and
prints their addresses. Ctrl+C stops them. The database and storage containers go on; `pnpm db:down`
stops those too.

| Option | What it does |
| --- | --- |
| `--host 192.168.1.20` | The address phones use, when the computer is on two networks |
| `--no-app` | Leaves out the app's dev server, and prints the settings for a build |

## Walk through a tour

1. Open the emails at http://localhost:58025, follow the link in the invitation and choose a password.
2. Sign in at http://localhost:3000 and turn on two-factor sign-in.
3. Open 360° tours and choose a house without a tour, for example `UPL-0003`. Add the Pano2VR output folder.
4. Wait until every room is ready, about 6 s a room. Then publish the tour.
5. In the app, open the same house and tap the tour.

No folder at hand? This makes a made-up one with 25 rooms, some of them without a name:

```
pnpm --filter @uplink/tour-viewer test-export ~/Desktop/test-tour --rooms 25
```

## The app

Install the development build once, with the address `pnpm demo` prints under "Phones":

```
cd apps/mobile
EXPO_PUBLIC_API_URL=http://192.168.1.20:4100 EXPO_PUBLIC_SHOW_KIT=1 pnpm ios      # or: pnpm android
```

Add `--device` for a real phone. On Android, build again when the computer gets another address: the
build allows plain http to that one address only.

- **Real there:** areas, search, the map, houses and tours. Home shows the API's hot and newest houses.
- **Not there yet:** call-back requests and "sell your house". The API cannot take them, so the forms say that
  sending failed. Call and WhatsApp work.
- Only team builds (`EXPO_PUBLIC_SHOW_KIT=1`) take an API address for now.
- Without `EXPO_PUBLIC_API_URL` the app runs on its samples alone, as before.

## Who can reach what

The API, the storage and the dashboard listen on this computer only. Phones use one small server
(`scripts/demo/gateway.mjs`) on the Wi-Fi address. It passes on reads of the public API and of public
photos and tours, and nothing else. Anyone on the same Wi-Fi can read those while the demo runs.

The app's dev server (port 8081) is open to the whole network too: it hands out the app's source code. On a
network you do not trust, run `pnpm demo --no-app` with an app that is already built, or do not run the demo.

The demo starts only with the local database, storage and mail of `pnpm db:up`. It refuses when a setting (`.env`
or this terminal) leads anywhere else, also to another port here, which may be a tunnel, or when Docker is set to
another computer.

## When something is wrong

- **A house lost its sample tour** after an update: run `pnpm db:seed`.
- **A port is taken:** something else uses 3000, 4000 or 4100. Stop it and start again.
- **"An owner exists already":** the database has its first owner or the samples. Leave out `--name`
  and `--email`, or start over with `pnpm db:down -v`, which deletes the whole local database and files.
- **The phone shows "offline":** check that it is on the same Wi-Fi, and that a firewall lets it in. On
  an iPhone, allow the app to use the local network.
- **Anything else:** each server writes a log; `pnpm demo` prints the folder.
