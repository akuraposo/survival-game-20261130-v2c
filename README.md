[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/akuraposo/survival-game-20261130-v2c/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/akuraposo/survival-game-20261130-v2c/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Rooftop Harvest

A rooftop garden survival game for the [best-survival-game-20261130-2200](https://make.fun/bounty/best-survival-game-20261130-2200) bounty on make.fun.

You are a gardener on a city rooftop after the storm. Plant seeds, water the beds, harvest vegetables before night falls — and keep the rats and raccoons from eating your crop. Survive all **5 days** to win.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080). No network needed; everything is local.

| Key | Action |
| --- | --- |
| WASD / arrows | Move around the roof |
| E | Use — plant, water, harvest, gather, scoop |
| Space / click | Swing the trowel (shoo pests) |
| Q | Eat a vegetable (+hunger) |
| R | Drink water (+thirst) |
| B then 1–4, click | Build — rain barrel, fence, trap, planter bed |
| Esc | Pause · M mute |

## The survival loop

- **Grow:** plant seeds in a bed, water them (watered crops grow 50% faster), harvest ripe tomatoes for vegetables and new seeds.
- **Water is two resources in one:** drink it to stay alive, or pour it on the crops. Rain fills your barrels and wets the soil — a barrel left out in a storm is worth more than a puddle.
- **Gather:** scrap wood piles, rain puddles and a seed packet are scattered on the roof.
- **Build:** rain barrels catch storms, fences block the pests (they chew through them), traps snap shut on the first pest that steps in, extra beds grow more food.
- **Night:** rats slip in fast and steal crops; raccoons are tougher and bite harder. A ripe crop is a smell they can follow across the roof.

## Structure

```
game/
  index.html        page shell
  src/
    config.js       tuning numbers, palette, recipes
    random.js       seeded RNG (mulberry32)
    world.js        clock, rain, beds, crops, barrels, satchel
    player.js       movement, interactions, eating & drinking
    input.js        keyboard + mouse
    audio.js        procedural WebAudio sounds (no audio files)
    craft.js        recipes, placement, build menu
    pests.js        rat & raccoon AI: seek, chew, steal, flee
    render.js       skyline, roof, garden, pests, rain, HUD, screens
    shots.js        staged screenshot scenes (?shot=day|night|gather|craft)
    main.js         boot, fixed-step loop, screens
```

All art is procedural canvas drawing and all sound is synthesized WebAudio — no borrowed assets. Screenshots in `screenshots/` are real renders of this game, staged through `?shot=` with the same seed.

## License

MIT — see [LICENSE](LICENSE).
