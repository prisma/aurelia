# Music and sound

All cues are served from [public/audio](../public/audio). No network requests to sound libraries are made during a game. Click anywhere or press a key to enable audio. The speaker button remembers the mute setting.

## Score

The original arrangements in [score.py](../scripts/orchestra/score.py) and [movements.py](../scripts/orchestra/movements.py) use brass, strings, woodwinds, harp and percussion. The instruments are from Versilian Studios’ [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/). The [sample manifest](../scripts/orchestra/instruments.json) identifies 78 individual [CC0 source samples](https://github.com/sgossner/VSCO-2-CE).

| Cue                            | Where it plays                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Prologue                       | Fifteen seconds over the in-engine title film, with a short tail for the transition                                |
| Vale                           | The lobby, in a 48-second loop                                                                                     |
| Vanguard                       | Two seconds per extra opponent, playing the last two, four or six seconds of the prelude                           |
| Overture                       | The 20-second army review, with a one-second tail. Hooves, steel, voices and a bow volley follow the camera shots. |
| Advance, Bronze, Embers, River | Four 32-second movements arranged in an eight-part cycle. A synchronized percussion layer rises during contact.    |
| Victory, Defeat                | End-of-battle themes for the winning and losing commanders                                                         |

The [music player](../src/client/music.ts) schedules transitions on the Web Audio clock. Joining late or restoring audio seeks to the current scene time. Only the active and upcoming combat movements and the drum loop need to stay decoded during a battle.

## Effects and credits

The [mixer](../scripts/orchestra/studio.py) trims, filters, layers, pans and pitch-shifts recordings with stereo reflections. [Foley arrangements](../scripts/orchestra/foley.py) include charge calls, brass signals, hoofbeats, weapons and footfalls. The [synthesizer](../scripts/effects.ts) adds six original sounds for blades, bows, shields, flying arrows, hoof strikes and water splashes. The [game mixer](../src/client/audio.ts) places nearby action in stereo and distinguishes an outgoing strike from a hit on your troops.

These [Freesound recordings](../scripts/orchestra/foley.json) were released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Each title links to its source page.

| Recording                                                                                                             | Contributor          |
| --------------------------------------------------------------------------------------------------------------------- | -------------------- |
| [S01-07_Classic horse whinny.wav](https://freesound.org/people/craigsmith/sounds/675418/)                             | craigsmith           |
| [a_herd_of_horses.wav](https://freesound.org/people/gurek/sounds/547967/)                                             | gurek                |
| [R13-19-Muffled Hooves.wav](https://freesound.org/people/craigsmith/sounds/479691/)                                   | craigsmith           |
| [marching-concrete-loop.aif](https://freesound.org/people/stib/sounds/240732/)                                        | stib                 |
| [People screaming in agony when charging into battle](https://freesound.org/people/florianreichelt/sounds/563011/)    | florianreichelt      |
| [Male Yelling out a War Cry 1 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621342/) | WelvynZPorterSamples |
| [Male Yelling out a War Cry 4 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621335/) | WelvynZPorterSamples |
| [Male Yelling out a War Cry 5 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621338/) | WelvynZPorterSamples |
| [Male Yelling out a War Cry 7 - WITHOUT reverb.wav](https://freesound.org/people/WelvynZPorterSamples/sounds/621337/) | WelvynZPorterSamples |
| [Grunts_Various Male.mp3](https://freesound.org/people/SnowFightStudios/sounds/643670/)                               | SnowFightStudios     |
| [Male Fight Grunts](https://freesound.org/people/ale-batec/sounds/511023/)                                            | ale-batec            |
| [Sword hitting a shield](https://freesound.org/people/marchelonia/sounds/588277/)                                     | marchelonia          |
| [heavy sword against sword or shield](https://freesound.org/people/marchelonia/sounds/588278/)                        | marchelonia          |
| [Swords Clash - High Quality #3](https://freesound.org/people/Christopherderp/sounds/364531/)                         | Christopherderp      |
| [sword drawn.wav](https://freesound.org/people/C-V/sounds/592023/)                                                    | C-V                  |
| [Swords Clash and Slide 2](https://freesound.org/people/Christopherderp/sounds/342393/)                               | Christopherderp      |
| [Sword Swings.mp3](https://freesound.org/people/Sam300Productions/sounds/611766/)                                     | Sam300Productions    |
| [Bow Release (Bow and Arrow) 2](https://freesound.org/people/Ali_6868/sounds/384916/)                                 | Ali_6868             |
| [Bow Release (Bow and Arrow) 3](https://freesound.org/people/Ali_6868/sounds/384918/)                                 | Ali_6868             |
| [Arrow Release and Hit.wav](https://freesound.org/people/calvarychurchatlanta/sounds/179996/)                         | calvarychurchatlanta |
| [Arrow Flyby](https://freesound.org/people/modusmogulus/sounds/789389/)                                               | modusmogulus         |
| [PICKINGUP_ARROWS_ARCHERY_FOLEY_01](https://freesound.org/people/JoeDinesSound/sounds/534954/)                        | JoeDinesSound        |
| [arrow_.hits_target.wav](https://freesound.org/people/cyoung510/sounds/521242/)                                       | cyoung510            |

## Optional rebuild

The checked-in audio is ready to play. To regenerate it, run these commands from the repository root. The Python tools use uv, curl and FFmpeg with libmp3lame. The first run downloads the source recordings and instrument samples. They are cached in `output/samples` by default. Set `AURELIA_SAMPLES` to choose another cache folder.

```sh
bun run effects
uv run --with numpy --with scipy --with soundfile python scripts/orchestra/foley.py
uv run --with numpy --with scipy --with soundfile python scripts/orchestra/score.py
uv run --with numpy --with scipy --with soundfile python scripts/orchestra/movements.py
```
