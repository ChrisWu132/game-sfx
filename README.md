# Game Sound Effects

842 real sound effects your coding agent can fetch by itself: jump, coin, hit, game over, win, explosion, gunshot, footsteps, doors, rain, thunder, water, animals, bells, car horns, UI clicks.

Tell the agent what happens in your game and pick a style. It gets one matching set, already trimmed and leveled, with direct MP3 links and a command that downloads them all. CC0: free for commercial games, no credit required.

[Listen to every sound](https://anvolworks.com/games)

## Connect

```bash
claude mcp add --transport http game-sfx https://anvolworks.com/games/mcp
```

Codex:

```bash
codex mcp add game-sfx --url https://anvolworks.com/games/mcp
```

Any client that speaks MCP over HTTP works. No account, no key.

Then ask: *"Add sound effects to my game: jump, coin, hit and game over."*

## In Claude chats and artifacts

Links to other sites are blocked there. The tool also returns a command that puts the sounds inside your HTML file, so the game plays them anywhere, even offline:

```bash
git clone -q --depth 1 https://github.com/ChrisWu132/game-sfx
node game-sfx/embed.mjs game.html jump=digital-audio/phaseJump1 coin=rpg-audio/handleCoins
```

Then play one with `sfx("jump")`.

## Styles

| Style | Good for |
|---|---|
| `retro` | 8-bit and arcade games |
| `realistic` | recorded foley: punches, coins, doors, footsteps |
| `casual` | puzzle and mobile games |
| `scifi` | space and machines |

## Tools

- `get_game_sounds(events, style)`: the whole set in one call. Anything the library lacks comes back in `missing`.
- `search_sounds(query)`: find one specific sound.

The server logs which sounds were asked for and which were missing, so we know what to add.

## Run it yourself

```bash
npx wrangler dev --port 8790
npm test
```

`build.py` rebuilds the library from the original packs and `build-more.py` adds the OpenGameArt recordings (needs Python with numpy, and ffmpeg).

## License

Sounds: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). 606 are by [Kenney](https://kenney.nl), 236 come from authors on [OpenGameArt](https://opengameart.org), listed file by file in `more-sounds.json`. We trimmed the silence, evened out the loudness and saved them as mono MP3. If you like them, [support Kenney](https://kenney.nl/donate). Not affiliated with or endorsed by Kenney or OpenGameArt.

Code: MIT.
