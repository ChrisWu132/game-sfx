# Game Sound Effects

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-chriswu132-game-sfx-f36530d7/badge.svg)](https://www.tensorblock.co/mcp/servers/github-chriswu132-game-sfx-f36530d7)

997 real sound effects your coding agent can fetch by itself: jump, coin, hit, game over, win, explosion, gunshot, footsteps, doors, rain, thunder, water, animals, bells, car horns, UI clicks.

Tell the agent what happens in your game and pick a style. It gets a sound for each event we have, already trimmed and leveled, with direct MP3 links and a command that downloads them all. CC0: free for commercial games, no credit required.

[Listen to every sound](https://anvolworks.com/games)

## Connect

```bash
claude mcp add --transport http game-sfx https://anvolworks.com/games/mcp
```

Codex:

```bash
codex mcp add game-sfx --url https://anvolworks.com/games/mcp
```

Any client that speaks MCP over HTTP works. You need no account to start: every common sound and the first three real recordings in each answer come without one.

Then ask: *"Add sound effects to my game: jump, coin, hit and game over."*

## Hear and swap the sounds while you play

An agent cannot hear, so the last word is yours. For web games there is a script that puts a Sounds button in the corner of your game. The page your agent links to has a message that adds it, or do it yourself:

```bash
mkdir -p sounds && curl -fsSo sounds/picker.js https://anvolworks.com/games/picker.js
```

```html
<script src="sounds/picker.js" data-set="style=retro&want=jump,coin,game over"></script>
```

Put the line before your other scripts. Press "Sounds · Share", set a volume or pick another take, and the game uses it at once; "Copy for my agent" turns your picks into a message for your coding agent. The button shows only when the page is opened from a file or from localhost, and asks the network for nothing until you press it. Takes marked Real are rough copies from the paid full library. "Put my game online" copies a message that has your agent publish the game with [Game Link](https://anvolworks.com/game-link), free for 7 days. Delete the line to remove it.

## One line, no download

Also works in Claude chats and artifacts, which block sounds from other sites but allow npm files. Put this before your game script:

```html
<script src="https://cdn.jsdelivr.net/npm/game-sound-effects@0.2/sfx.js" data-sounds="jump=digital-audio/phaseJump1 coin=rpg-audio/handleCoins,rpg-audio/handleCoins2"></script>
```

Then call `sfx("jump")` or `sfx("coin", 0.5)`. Several sounds for one name take turns. Find names on the [sound list](https://anvolworks.com/games/sounds-list).

To work offline, put the sounds inside the file instead:

```bash
git clone -q --depth 1 https://github.com/ChrisWu132/game-sfx
node game-sfx/embed.mjs game.html jump=digital-audio/phaseJump1 coin=rpg-audio/handleCoins
```

The MP3 files are also in the package: `npm i game-sound-effects`, then `node_modules/game-sound-effects/public/sounds/`.

## Styles

| Style | Good for |
|---|---|
| `retro` | 8-bit and arcade games |
| `realistic` | recorded foley: punches, coins, doors, footsteps |
| `casual` | puzzle and mobile games |
| `scifi` | space and machines |

## Tools

- `get_game_sounds(events, style, format, account, unlock)`: all your events in one call, as MP3 links. When a style has no version of a sound, or we only have something close, a `note` says so. Anything the library lacks comes back in `missing`. If you ask for WAV, OGG or a loop, `limit_note` says how to make one from the MP3 for free, and what the paid pack has. Things the free library lacks come from the full library, 627 kinds of real recordings (CC0): the first three in each answer are free for anyone (`from_full_library`). For more, the answer has a link (`sign_in`) where you sign in with your email, and you get 30 every 30 days, free. [$19 once](https://anvolworks.com/games/#pack) takes the limit away. Their MP3s are not in this repository; `full.json` lists every one with its Freesound id.
- `search_sounds(query)`: find one specific sound.

The server logs which sounds were asked for and which were missing, so we know what to add.

## Run it yourself

```bash
npx wrangler dev --port 8790
npm test
```

`build.py` rebuilds the library from the original packs and `build-more.py` adds the OpenGameArt recordings (needs Python with numpy, and ffmpeg).

## License

Sounds: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). 606 are by [Kenney](https://kenney.nl), 294 come from authors on [OpenGameArt](https://opengameart.org) and 97 from [Freesound](https://freesound.org) authors through the [FSD50K](https://zenodo.org/records/4060432) dataset (only clips its metadata marks CC0), listed file by file in `more-sounds.json`. We trimmed the silence, evened out the loudness and saved them as mono MP3. If you like them, [support Kenney](https://kenney.nl/donate). Not affiliated with or endorsed by Kenney or OpenGameArt.

Code: MIT.
