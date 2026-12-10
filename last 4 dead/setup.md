# LAST EVAC: Setup Guide

haiii :3 This guide takes you from "I just unzipped a folder" to "my friends and I are playing online" step by step. You need about 15 minutes, a Google account and a desktop browser (Chrome, Edge or Firefox). Firebase's free plan covers everything here, so you don't have to add a payment method.

LAST EVAC is a first person, 4 player co-op zombie shooter in the style of Left 4 Dead. You play as one of five survivor classes, fight through three maps full of common and special infected, then hold out during a finale until the rescue vehicle arrives. Empty player slots are filled by AI bots.

---

## 0. What's in the folder

```
last-evac/
  index.html              the game page
  style.css               menus and HUD styling
  lib/three.module.js     the 3D engine (three.js r187, bundled so the game works offline)
  js/
    firebase-config.js    YOU EDIT THIS FILE in step 6
    main.js               menus, lobby, game loop
    core/                 renderer, input, physics, audio, particles, textures
    models/               all the 3D models (survivors, infected, weapons, props, vehicles)
    game/                 gameplay: player, weapons, AI, director, bots, maps, HUD
    net/                  multiplayer code (Firebase and local test modes)
  database.rules.json     security rules you paste into Firebase in step 5
  firebase.json           settings for Firebase Hosting (step 8)
  setup.md                this file
```

---

## 1. Play right now, no Firebase needed

The game uses modern JavaScript modules, which browsers refuse to load from a plain double-clicked file. You need a tiny local web server. Pick one:

**Option A, Python (already installed on macOS and most Linux; on Windows get it from python.org):**

```bash
cd path/to/last-evac
python3 -m http.server 8000
```

On Windows the command is usually `py -m http.server 8000`.

**Option B, Node.js (from nodejs.org):**

```bash
cd path/to/last-evac
npx serve -l 8000 .
```

Then open **http://localhost:8000** in your browser.

What works without Firebase:

- **Play Solo**: you plus three AI bot teammates.
- **Local 2-Tab Test**: real multiplayer between two browser tabs on the same computer. Click it in tab one and create a room, then open a second tab at the same address, type the room code in the CODE box and press Join. It's great for checking that everything works before you set up Firebase.

Click inside the game window to capture the mouse. Press Esc to pause.

---

## 2. Create a Firebase project

1. Go to **https://console.firebase.google.com** and sign in with your Google account.
2. Click **Create a project** (some accounts show **Add project** or **Get started with a Firebase project**).
3. Type a name such as `last-evac`. Firebase turns it into a project ID like `last-evac-1a2b3`. You'll need that ID later.
4. Google Analytics and the Gemini/AI assistance toggles are optional. The game doesn't use them, so you can switch them off.
5. Click **Create project** and wait until it says your project is ready, then click **Continue**.

---

## 3. Turn on Anonymous sign-in

Players don't need accounts. Each browser gets a temporary anonymous login, and that login is what the security rules check.

1. In the left sidebar open **Security > Authentication**. On older layouts it's under **Build > Authentication**.
2. Click **Get started** if you see it.
3. Open the **Sign-in method** tab.
4. Click **Anonymous**, flip the switch to **Enable**, and click **Save**.

---

## 4. Create the Realtime Database

1. In the sidebar open **Databases & Storage > Realtime Database** (older layouts: **Build > Realtime Database**).
2. Click **Create database**.
3. Pick the location closest to you and your friends. Every player connects to this one server, so closer means less lag.
4. Choose **Start in locked mode**. You'll replace the rules in the next step anyway.
5. Click **Enable**.

At the top of the **Data** tab you'll now see your database URL. It looks like one of these:

```
https://YOUR-PROJECT-ID-default-rtdb.firebaseio.com                     (United States)
https://YOUR-PROJECT-ID-default-rtdb.europe-west1.firebasedatabase.app  (other regions)
```

Copy it somewhere, because you'll need it in step 6.

---

## 5. Paste the security rules

1. Still in Realtime Database, open the **Rules** tab.
2. Delete everything in the editor.
3. Open `database.rules.json` from the game folder in any text editor, copy all of it, and paste it into the Rules editor.
4. Click **Publish**.

What these rules do:

- Nothing can be read or written unless the browser is signed in (anonymously).
- Each player can only write their own player entry. Only the host writes the AI bot entries.
- The room list (`lobbies`) is indexed so the **Browse Games** screen stays fast.
- Empty rooms can be deleted by anyone, so old games get cleaned up.

The rules are fine for playing with friends. They don't stop a determined cheater who edits the game code, because the game trusts each player's own hits and health. That's normal for a casual co-op game.

---

## 6. Register a web app and paste your config

1. Click the **Project Overview** (home) icon at the top of the sidebar.
2. In the middle of the page click the **Web** icon, which looks like `</>`. If you already added an app, go to the gear icon, then **Project settings > General > Your apps > Add app > Web**.
3. Give it a nickname, for example `last-evac-web`. You can leave **Also set up Firebase Hosting** unticked, because step 8 covers hosting separately.
4. Click **Register app**. Firebase shows a code snippet containing a `firebaseConfig` object, like this:

```js
const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "last-evac-1a2b3.firebaseapp.com",
  databaseURL: "https://last-evac-1a2b3-default-rtdb.firebaseio.com",
  projectId: "last-evac-1a2b3",
  storageBucket: "last-evac-1a2b3.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
```

5. Open `js/firebase-config.js` in a text editor and replace the placeholder values with yours. Keep the `export const firebaseConfig = { ... };` wrapper exactly as it is, and only swap the values in quotes.
6. **Check `databaseURL`.** If the snippet you copied has no `databaseURL` line (this happens when the app is registered before the database exists), add it yourself using the URL from step 4. Without it, online play cannot connect.
7. Save the file and reload the game page. The main menu should now say **Firebase configured**.

You might wonder about the API key: Firebase web keys are meant to be in the page source. Keeping them secret isn't required, because your data is protected by the sign-in and rules from steps 3 to 5.

---

## 7. Test online play on your own computer

1. Start your local server again (step 1) and open **http://localhost:8000**.
2. Click **Host Online Game**, pick a map and difficulty, then **Create Room**. You'll see a 5-letter room code in the lobby.
3. Open a **private or incognito window** (it counts as a different player because it gets its own anonymous login), go to the same address, type the code and click **Join**.
4. Back in the first window, click **Start Game**.

Players on other computers can't reach your `localhost`, so for real games with friends go on to step 8.

---

## 8. Put the game online with Firebase Hosting

This gives you a free public address like `https://last-evac-1a2b3.web.app` that anyone can open.

1. Install **Node.js** (the LTS version) from **https://nodejs.org**.
2. Open a terminal (Command Prompt or PowerShell on Windows) and install the Firebase command-line tools:

```bash
npm install -g firebase-tools
```

3. Log in. A browser window opens where you approve access with the same Google account:

```bash
firebase login
```

4. Go into the game folder and deploy. Replace `YOUR-PROJECT-ID` with the project ID from step 2:

```bash
cd path/to/last-evac
firebase deploy --only hosting --project YOUR-PROJECT-ID
```

Don't run `firebase init`, because the folder already includes a ready-made `firebase.json`. When the deploy finishes, the terminal prints your **Hosting URL**. Send it to your friends, then host a room and share the code.

Optional: you can also push the security rules from the terminal instead of pasting them in step 5:

```bash
firebase deploy --only database --project YOUR-PROJECT-ID
```

Whenever you change the game files, run the hosting deploy command again to update the live site.

**Other hosts.** GitHub Pages, Netlify, Cloudflare Pages and itch.io also work, as long as the site uses HTTPS and serves the whole folder. If anonymous sign-in fails on a custom domain, add that domain in **Security > Authentication > Settings > Authorized domains**. `localhost` and your own `web.app` and `firebaseapp.com` addresses are already allowed.

---

## 9. How the multiplayer works

- **Rooms.** Every game lives under `rooms/ROOMCODE` in your database. Public rooms also get a small entry in `lobbies/` for the Browse screen.
- **Host.** The first player in the room is the host. The host's browser runs the zombie AI, the AI director (hordes and special infected) and the bots, then streams a compact snapshot of every infected about 10 times per second.
- **Players.** Each player sends their own position, aim and health about 14 times per second, and sends hits on infected to the host in small batches.
- **Host migration.** If the host leaves, the next player who joined takes over automatically, and the infected keep going from where they were.
- **Pickups.** Items are claimed with a database transaction, so two players can't grab the same medkit.

```
rooms/ABCDE/
  game        map, difficulty, phase, finale timer (written by the host)
  players/    one entry per player and bot: name, class, live state, stats
  world/z     infected snapshot (host)
  world/taken items already picked up
  world/drops weapons players dropped
  hits/       damage from players, consumed by the host
  ev/         short-lived effects: throws, explosions, hordes
  inbox/      damage, revives and heals sent to a specific player
  chat/       chat messages
```

---

## 10. Free plan limits

The free **Spark** plan gives the Realtime Database:

| Limit | Spark (free) |
|---|---|
| Simultaneous connections | 100 (about 25 full games at once) |
| Data stored | 1 GB |
| Data downloaded | 10 GB per month |

A full 4-player game uses very roughly 150 to 250 MB of downloads per hour, so the free plan covers around 40 to 60 hours of 4-player play per month. Solo games don't touch Firebase at all. You can watch usage in **Realtime Database > Usage**. If you hit the monthly cap on the Spark plan, the database stops serving data until the next month. It doesn't charge you.

---

## 11. Troubleshooting

| What you see | What to do |
|---|---|
| Blank page, or errors about modules or CORS | You opened `index.html` directly. Use a local server (step 1) or the hosted URL. |
| Menu says online play needs Firebase | `js/firebase-config.js` still has placeholder values. Redo step 6 and save. |
| "Could not connect to Firebase" or `auth/operation-not-allowed` | Anonymous sign-in is off. Redo step 3. |
| `auth/configuration-not-found` or `invalid-api-key` | The config was pasted incorrectly. Copy it again from Project settings > Your apps. |
| `PERMISSION_DENIED` warnings in the browser console | The rules weren't published, or `databaseURL` points at the wrong database. Redo steps 4 to 6. |
| The game hangs on "Joining" | Check the room code. Ad blockers and strict privacy extensions can block `gstatic.com` or `firebaseio.com`, so try disabling them for the game. |
| Friends can't join, room full | Rooms hold 4 players. Bots leave automatically to make room. |
| Mouse doesn't turn the camera | Click inside the game to capture the mouse. Press Esc to release it. |
| No sound | Browsers block audio until you click once. Click the game. |
| Low frame rate | Open **Settings** and choose **Low** graphics, or close other tabs. **High** adds flashlight shadows. |

To see detailed errors, press F12 and look at the **Console** tab.

---

## 12. Controls

| Key | Action |
|---|---|
| W A S D | Move |
| Mouse | Look |
| Left click | Fire, swing, throw, or use the selected item |
| Right click | Shove. With a medkit, pills or adrenaline out, heals or gives to the teammate you're looking at |
| R | Reload |
| E | Pick up items and ammo, hold to revive a downed teammate, use the radio |
| Space | Jump |
| Ctrl or C | Crouch |
| Shift | Walk quietly |
| F | Flashlight |
| 1 to 5 | Primary, secondary, throwable, health item, pills |
| Q | Previous weapon |
| Z or middle click | Sniper scope |
| Tab | Scoreboard |
| T or Enter | Chat |
| Esc | Pause menu |

**Survival tips**

- Shove (right click) is your best friend. It knocks infected back, knocks a Leaper off a pinned teammate, and frees a teammate from a Strangler's tendril.
- Burn the Brute. Molotovs, gas cans and fire deal huge damage over time.
- Don't shoot near the Weeper, shine your flashlight on her, or run past her. Crouch-walk or Shift-walk by with the light off.
- A Spewer's bile makes every infected nearby come for you. Shoot it from a distance.
- Pipe bombs pull the whole horde to them. Throw one into a crowd and step back.
- Getting knocked down twice without healing puts you on your last life, and the screen turns grey. A first aid kit resets it.

---

## 13. Making it your own

- **Weapons, classes, difficulty:** `js/game/data.js` (damage, fire rate, magazine sizes, class perks and so on).
- **Maps:** `js/game/maps.js`. Each map is built in code from boxes, buildings and props, so you can move things around or add new maps.
- **Infected behaviour:** `js/game/zombies.js` and the AI director in `js/game/director.js`.
- **3D models:** everything in `js/models/` is built from simple shapes, so no external model files are needed.

Have fun, and don't leave anyone behind >w< good luck out there :3
