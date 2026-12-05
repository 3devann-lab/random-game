# random-game

**Cafeteria & Backrooms: Lunch Rush 3D**: one big `index.html` with several levels, including **DOORS mode**: a 100-room hotel run with Rush, Ambush, Screech, Eyes, Halt, Alex chases, Mrs. C's Library and the Room 100 finale in **Mrs. G's Cafeteria**.

DOORS mode can be played **solo** or **with friends online**. Multiplayer uses **Google Firebase (Realtime Database)**. It's free, and everything still lives in `index.html`.

---

## ▶️ Playing

1. Open `index.html` in Chrome, Edge or Firefox. You can double-click it, or host it anywhere (see "Sharing with friends" below).
2. Pick **🚪 5. DOORS** and press start.
3. After the loading screen you arrive in the **hotel lobby**, a real 3D room you can walk around in:
   - **Check-in desk:** pick the seed and difficulty (rebuilds the hotel).
   - **Knob-O-Matic:** the pre-run shop. **Corkboard:** modifiers.
   - **Trophy case:** your achievements and best runs. **Chalkboard:** how to play.
   - **Red phone booth:** 👥 play with friends (multiplayer).
   - **Elevator:** back to the main menu.
4. Open **Door 001** when you're ready. The run timer starts then.

### 🕰️ Legacy version
Want the very first version of DOORS (the original upload from November 19, 2026)? Add **`/legacy`** to the end of the link, for example `https://<you>.github.io/random-game/legacy`. If you're playing from the file, open `legacy/index.html` instead.

It's the original game as it was first pushed, with one tiny fix: a bug that stopped the timer, progress bar and music from loading. Your achievements, knobs and best room are shared between the legacy and the current version.

### Controls

| Key | Action |
| --- | --- |
| WASD | move |
| Space | run |
| Shift / C | crouch |
| E | interact / open doors / hide |
| 1-8 | pick item |
| F / click | use item |
| Esc / P | pause (in multiplayer the game keeps going) |
| **T** (or Enter) | chat *(multiplayer)* |
| **Q** | ping the thing you're looking at *(multiplayer)* |
| **G** | wave *(multiplayer)* |
| ← → / click | switch who you spectate when dead *(multiplayer)* |

### 🎮 Controller

Plug in an Xbox, PlayStation or other standard controller and press any button. It works in the menus, the lobby, DOORS and the other levels, and the prompts switch to controller buttons.

| Button | DOORS | Other levels |
| --- | --- | --- |
| Left stick | move (tilt a little to sneak) | move |
| Right stick | look | look |
| A / ✕ | interact, stir, skip cutscenes | dodge / honk |
| X / ▢ | use item | throw a tater tot |
| Y / △ | next item | get in / out of the car |
| LB / RB | previous / next item | |
| RT | run (or click the left stick) | sprint |
| LT or B / ◯ | crouch (B toggles) | honk (B) |
| D-pad | ← → items, ↑ use item, ↓ crouch | |
| Start | pause | pause |
| Back / View / Share | admin panel (solo only) | admin panel |
| Menus | D-pad / stick to move, A to press, B to go back, right stick to scroll, LB / RB to switch tabs | |
| Admin panel | same as menus; ↑ ↓ change numbers, A on the room number teleports, Back / Start / B closes it | |

Heartbeat minigame: LB / RB (or flick the left stick) for left / right. The controller rumbles when Alex lunges or something falls on you. Moving the mouse or pressing a key switches back to keyboard prompts.

---

## 🔥 Setting up multiplayer (Firebase)

You do this **once**, and it takes about 5 minutes. You need a Google account. The free "Spark" plan is enough; no credit card is required.

### 1. Create a Firebase project
1. Go to <https://console.firebase.google.com> and click **Create a project** (or **Add project**).
2. Give it any name, like `doors-with-friends`. Google Analytics can be turned **off**.
3. Click **Create project** and wait for it to finish.

### 2. Turn on the Realtime Database
1. In the left menu open **Build → Realtime Database**. (Use **Realtime Database**, not "Firestore".)
2. Click **Create Database**.
3. Pick a location (any is fine) and press **Next**.
4. Choose **Start in test mode** and press **Enable**.

### 3. Set the database rules
Test mode switches itself off after 30 days. Set rules that keep working:

1. In **Realtime Database**, open the **Rules** tab.
2. Replace everything with this and press **Publish**:

```json
{
  "rules": {
    "doorsMP": {
      ".read": true,
      ".write": true
    },
    ".read": false,
    ".write": false
  }
}
```

This lets the game read and write only inside `doorsMP/`. Anyone who has your config could write there, which is fine for a game you only share with friends.

### 4. Get your web config
1. Click the ⚙️ gear next to **Project Overview**, then **Project settings**.
2. Scroll to **Your apps** and click the **`</>`** (Web) button.
3. Give the app any nickname and click **Register app**. You don't need Firebase Hosting.
4. Firebase shows a block like this. Copy it:

```js
const firebaseConfig = {
  apiKey: "AIza....",
  authDomain: "doors-with-friends.firebaseapp.com",
  databaseURL: "https://doors-with-friends-default-rtdb.firebaseio.com",
  projectId: "doors-with-friends",
  storageBucket: "doors-with-friends.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
```

> If there's **no `databaseURL` line**, go back to **Realtime Database**. The URL is shown at the top of the **Data** tab (for example `https://xxxx-default-rtdb.europe-west1.firebasedatabase.app`). Add it to the config as `databaseURL: "..."`.

### 5. Put the config in the game
You can do either of these:

**Option A: in the file (works for everyone you send the file to).**
Open `index.html` in a text editor and search for `PUT YOUR FIREBASE CONFIG HERE`. Just below it is this line:

```js
const firebaseConfig = null;
```

Replace that **one line** with the block you copied from Firebase:

```js
const firebaseConfig = {
  apiKey: "AIza....",
  authDomain: "doors-with-friends.firebaseapp.com",
  databaseURL: "https://doors-with-friends-default-rtdb.firebaseio.com",
  projectId: "doors-with-friends",
  storageBucket: "doors-with-friends.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
```

> ⚠️ Paste **only** the `const firebaseConfig = { ... };` part. Firebase also shows lines like `import { initializeApp } ...` and `const app = initializeApp(...)`. **Don't** paste those, and don't leave the old `const firebaseConfig = null;` line in as well. If something is off, the multiplayer screen tells you the config block has a typo.

**Option B: in-game (saved only on that computer).**
Open **DOORS → 👥 PLAY WITH FRIENDS**, paste the whole `const firebaseConfig = {...}` block into the **Firebase setup** box, and press **💾 SAVE CONFIG**.

### 6. Play!
1. Everyone opens the game (the same file or link) → **DOORS** → walk to the **red phone booth** in the lobby (👥 PLAY WITH FRIENDS) → **🌐 ONLINE**.
2. One person presses **✨ CREATE LOBBY** and shares the 5-letter **code**.
3. Everyone else types the code and presses **JOIN**.
4. Pick a name, a shirt colour, a hat and a skin tone (or press **🟨 CLASSIC NOOB LOOK**). Everyone is a blocky noob-style character, and your character stands in the hotel lobby with everyone else.
5. Friends press **✔ READY**. The host picks the difficulty and modifiers, then presses **▶ START RUN**.

### Sharing with friends
Everyone needs the same `index.html` with the same Firebase config. The easiest ways:
- **GitHub Pages:** in your repo go to *Settings → Pages*, set the source to the `main` branch, and share the link it gives you.
- Or just send friends the `index.html` file. Double-clicking it works.

### No Firebase yet? Use local test mode
On the multiplayer screen, **🧪 LOCAL TEST** connects tabs **in the same browser on the same computer**. Open the game in two tabs to try multiplayer without any setup. It does not work between different computers; that's what Firebase is for.

---

## 👥 How multiplayer works

- **Same hotel for everyone:** the host makes a seed, and every room, drawer, key and padlock code is generated the same way on each computer.
- **Synced:** doors, unlocking, drawers, gold, keys, chests, hint books, the desk note, fuses, the breaker, Dupe doors, Rush/Ambush, Eyes, chandeliers, and who is hiding where. Only one person fits in each wardrobe, bed or locker.
- **Alex (Seek) chases:** when anyone triggers the chase, **everyone is teleported** into the hallway and the cutscene plays for all. Alex chases whoever is furthest behind. The door only slams once the whole team is through.
- **Mrs. C (Library, Room 50):** when anyone walks in, **everyone is pulled in** and the cutscene plays for all. She hears **every** player, so if your friend is loud, she goes for them. The padlock and clues are shared.
- **Mrs. G (Cafeteria, Room 100):** everyone is pulled into the cafeteria together. Ingredients, cooking, the key and Door 101 are shared, so split up: one person cooks while another keeps her busy.
- **Personal scares:** Screech, Halt, Giggle, Snares and the Janitor only target the player they find.
- **Dying:** you spectate your teammates (← → to switch). You **respawn next to them** once the team reaches 2 rooms past where you died (not during a chase or a locked library).
- **End of run:** when everyone has escaped or died, you all see the team results. The host can press **🔁 BACK TO LOBBY** for another round.
- **Fair play:** the admin panel (Tab) is turned off in multiplayer, and the hotel doesn't pause.
- **🤫 Secret (lobby owner only):** hold **A + F** for 5 seconds to unlock the admin panel for that lobby, then press **Tab** (or Back / View on a controller). It opens on a **😈 Troll** tab: pick everyone or one friend and send them Screech, Halt, Timothy, Jack, Giggle, a Snare, a fake Rush, flickering lights, a spin, an earthquake, disco lights or 25 gold. Only they see it. You can also call a real Rush or Ambush on the whole team. The game keeps running while the panel is open, and tools that would break the shared hotel (regenerating rooms, opening every door, skipping chases, time scale) are hidden. If anyone else tries the trick, they're told only the lobby owner can do it.
- Each player keeps their own gold, items, Knobs and pre-run shop purchases.

---

## 🎨 Graphics & sound

### Graphics settings (Options → GRAPHICS)
| Setting | What you get |
| --- | --- |
| **HIGH** | Per-pixel lighting (real pools of light from every lamp), surfaces that catch the light, bloom, a filmic color grade, vignette, film grain and smooth edges |
| **MEDIUM** | The cheaper lighting, but still the color grade, vignette, grain and smooth edges |
| **LOW** | The original look, for weak computers |
| **AUTO** (default) | HIGH on computers, LOW on phones and consoles. If the game keeps running slowly it switches to MEDIUM for next time and tells you. |

Changing between LOW/MEDIUM and HIGH takes effect the next time you open the game.

### What changed
- **Lighting:** lamps light up the floor and walls around them, corners stay dark, furniture has soft shadows underneath, and ceiling lamps cast faint light cones.
- **Post-processing:** lights glow (bloom), the colors are less "cartoon orange", and there's a vignette and subtle film grain. When you die, the colors drain out.
- **First-person arms:** still the classic blocky toy arm (by request).
- **UI:** a new menu and DOORS HUD with cleaner fonts, slim health bar, glass hotbar and movie-style subtitles.
- **Sound:**
  - Everything goes through a mixer (compressor + limiter) and a reverb, so sounds feel like they're in a real place.
  - Every DOORS sound was redone: wooden footsteps, creaky doors with a latch click, slams, drawers, lock rattles, key clicks, bell-like coins, a deep heartbeat, whispers that move between your ears, Screech's "psst", layered jumpscare screams, a growling roar, Rush's rumbling wall of noise, and electrical buzzing.
  - DOORS also has a quiet "hotel room tone" in the background.

## 🆕 Newest update

### 🍝 Room 100: Mrs. G's Cafeteria
The old electrical room finale is gone. Room 100 is now the school cafeteria, run by **Mrs. G**, the lunch teacher.
- She's **friendly at first**. She wants you to make lunch with her, but she follows you around and you must **not let her catch you**.
- Make **4 messy concoctions** (a Sloppy Joe Volcano, a Swamp Smoothie, a Spaghetti Pudding Pie and a Tater Tot Tower). Search fridges, shelves and lunch boxes for the ingredients, bring them to the right station and cook them in a timing minigame.
- Every finished concoction makes her **hungrier and faster**. Her mood goes from 😊 to 😈.
- After all 4, a riddle tells you which concoction the **key** fell into. Dig it out, unlock **Door 101** and escape while she rages.
- Break her line of sight behind tables, crouch to sneak, throw meatballs to distract her, and hide in the walk-in freezer (only for a few seconds, or you freeze).

### 🏃 Harder Alex chases
- Alex is faster, keeps up better when you get far ahead, and chases are longer.
- **He lunges.** The warning bar flashes "HE IS LUNGING!", so dodge sideways. Dodge 3 in one run for the **Matador** achievement.
- **The ceiling falls:** red rings on the floor show where blocks are about to drop.
- New room layouts: **zig-zag walls**, **fake-door rooms** (only the open doorway is real; the closed doors bite) and **dark rooms**. Goo hands reach out of the walls in more rooms.

### 📚 Harder Library
- Mrs. C hears better and gets angrier with every hint book you read.
- **Screamer books** look like hint books but shriek and give away your position.
- **Creaky floorboards** (the lighter planks) make noise unless you crouch.
- She knocks books off shelves on her own, listens longer, and if you dive into a wardrobe right next to her, she walks straight to it. The heartbeat minigame has more, faster beats.
- A wrong padlock code is loud.

### 🏨 Loading screen and 3D lobby
- A real **loading screen** with a progress bar, tips and your seed.
- DOORS starts in a **walkable hotel lobby** instead of a menu (see "Playing" above). Bob the Bellhop is at the desk.

### 🎮 Controller support
See the controller table under "Controls".

### 🖼️ More realistic look (the blocky characters stay)
- **Corner shading:** the edges where walls meet the floor and ceiling are darker, like real rooms.
- **Wear and tear:** water stains, cracks, floor scuffs and cobwebs, different in every room (more of them deeper in the hotel).
- **Glossy floors:** on HIGH, the wooden floors reflect the ceiling lamps.
- Fixed black blocky glitches that could appear on some carpets with HIGH graphics.

## 🆕 Other new DOORS stuff

### Better room generation
- **The hotel zig-zags:** exit doors are often off to the left or right, so you don't just walk in a straight line any more.
- **Room shapes:** normal rooms, wide halls, long galleries, tiny closets, **maze rooms** (partition walls you have to snake through) and **pillar halls**.
- **11 new themed rooms**, each with its own set pieces and sounds:
  - 🍳 **Hotel Kitchen:** stoves, counters, and a walk-in fridge to hide in
  - 💃 **Grand Ballroom:** a dance floor, a chandelier, and a piano that plays by itself
  - 🌿 **Moonlit Greenhouse:** a fountain and blue moonlight
  - 🚻 **Restrooms:** hide in the stalls
  - 🗄️ **Manager's Office:** glowing monitors and a wall safe
  - 🧺 **Laundry Room**
  - 🔥 **Boiler Room:** steam vents and red light
  - 🖼️ **Art Gallery:** statues that turn to face you when you're not looking
  - 🧸 **Abandoned Playroom:** a rocking horse and a music box
  - 🧹 **Broom, linen and coat closets**
- **New hallways:** Portrait Hall (the eyes follow you), Collapsed Corridor and Service Corridor.
- **Every room and hallway now has a hiding spot.** Before, about half the hallways had none, so Rush there meant certain death.
- Rooms in a run don't repeat the same theme back to back. Lamps have colours (moonlight, boiler glow, office screens).

### More stuff happens
- **Cave-ins:** the ceiling collapses, so dodge the red rings on the floor.
- **Blackouts:** every light in the room dies for a while… and something whispers.
- **Poltergeists:** drawers slam, furniture jolts and books fly. It's harmless, but good luck staying calm.
- **Creepy moments:** shadows crossing the room, bulbs bursting, knocking inside the walls.
- **Never too quiet:** after 3 quiet rooms in a row, something is guaranteed to happen.
- **Mimic gold:** if the gold twitches, it bites.

### Puzzles
- 🔐 **Wall safes:** find the sticky note with the code somewhere in the room to open the safe for gold and rare items.
- ⚡ **Power-out rooms:** the room is dark and the door has no power. Find and pull all 3 levers.

All of this is synced in multiplayer.

### Earlier additions
- **The Janitor:** stay in one room too long and the lights go grey, a bell rings, and he comes to mop you up. Keep moving! (Locked-door rooms give you extra time to find the key.)
- **Lockers:** new hiding spots in the new *Staff Locker Room* and *Gym Storage* rooms.
- **Seeds and daily runs:** type a seed, or press **📅 Daily run**, to play the exact same hotel as your friends and race for the best time. Your seed is shown at the end of each run.
- **Run stats:** the end screen shows doors opened, rushes survived, hides, finds and close calls.
- Fixed a bug that stopped the timer, progress bar, music and FPS counter from loading in DOORS mode.
- Fixed hotels sometimes being generated slightly differently for different players (or browsers) with the same seed.

---

## ❓ Troubleshooting

| Problem | Fix |
| --- | --- |
| "Could not connect to your Firebase Realtime Database" | The `databaseURL` is wrong or missing. Copy it from the top of the Realtime Database **Data** tab. |
| "Permission denied" | Set the **Rules** from step 3 and press **Publish**. |
| "The Firebase config block … has a typo" | You pasted extra lines (like `import …`) or left `const firebaseConfig = null;` in. Keep only one `const firebaseConfig = { … };`. |
| "No lobby with code …" | Check the code. Everyone must use the same Firebase config. |
| A friend shows as 📡 | Their connection dropped or their tab is in the background. They come back when they return. |
| Lag | Firebase is fast, but very far-apart players can see small hiccups. Pick a database location near you. |

Old lobbies stay in the database after everyone leaves. They're tiny, but you can delete the `doorsMP` folder in the Realtime Database **Data** tab at any time.
