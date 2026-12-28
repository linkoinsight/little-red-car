# Little Red Car

**[Race it in your browser](https://linkoinsight.github.io/little-red-car/)**, on a phone or a computer. A wind-up car, a playroom floor and three others to beat. Slide through a bend to wind the spring, let go for a boost. When you are done you get a link with your time, and whoever opens it races against your car.

[![A smiling red wind-up car on a toy road. Helen drove 0:59.40. Beat it!](share.jpg)](https://linkoinsight.github.io/little-red-car/)

## How it was made

It started from one sentence, said out loud to [Windfall](https://github.com/linkoinsight/windfall), a free assistant for Windows:

> Hey Windfall, find me a better game. Oh, scratch that, build me one. Make a little red car in Blender, let me watch, and then turn it into a game I can play right now.

Windfall ran the job on Claude Opus 5.6, through the Claude Code that was already on the computer. It modelled the car in Blender, step by step on the screen, and had a first game after about twelve minutes. Then it built the playroom in Blender as well, raced its own test driver through all three laps and mended what it found. A second request asked for a game that can be played on a phone and a link with your time to send to friends. It took a little over an hour in all, with one restart of the computer in the middle.

No person has written any of the code. Put in afterwards: this page, Helen's time as the first one to beat, the picture for links and the line about who made it.

## What is in `source`

- `make_car.py` builds the car. `blender --factory-startup -P make_car.py` does it while you watch.
- `make_world.py` builds the playroom and bakes its light.
- `game.js`, `sound.js`, `track.json`, `page.html` are the game, and `build.ps1` puts it all in one file.
- `little-red-car.blend` is the finished car.

## What is not perfect

- It has been tried in windows the size of a phone, not on many real ones.
- Times in links can be made up by somebody who edits the link. Nothing is sent to any server, so nobody checks.

Did it not run on yours? [Tell what happened](https://github.com/linkoinsight/little-red-car/issues), and with which phone or browser.

## Licences

- The game, the car and the playroom: MIT, see [LICENSE](LICENSE).
- Drawn with [three.js](https://threejs.org/) (MIT), codes for the phone by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), letters: [Baloo 2](https://fonts.google.com/specimen/Baloo+2) (SIL Open Font License).
