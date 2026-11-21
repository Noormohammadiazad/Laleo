# Memory adapter media assets

Machine-generated media for the memory adapter's world. Nothing here comes from a third party: the files are moving color gradients and a sine tone, drawn by FFmpeg with the commands below. They are part of Laleo under GPL-3.0-only.

| File | Used for | Command |
| --- | --- | --- |
| `clip.mp4` | Videos, progressive streaming, story videos | `ffmpeg -f lavfi -i "gradients=size=640x360:rate=30:duration=6:nb_colors=5:c0=0x2e6fd8:c1=0x7a4fd6:c2=0xe0608a:c3=0xf4a259:c4=0x2bb3a3:speed=0.02:x0=0:y0=0:x1=639:y1=359:type=linear" -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -profile:v baseline -movflags +faststart -an clip.mp4` |
| `loop.mp4` | GIFs | `ffmpeg -f lavfi -i "gradients=size=320x320:rate=24:duration=1.5:nb_colors=4:c0=0x2bb3a3:c1=0x3390ec:c2=0x8774e1:c3=0xf2c14e:speed=0.05:seed=11:type=spiral" -filter_complex "[0]split[a][b];[b]reverse[r];[a][r]concat" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -profile:v baseline -movflags +faststart -an loop.mp4` |
| `tone.ogg` | Voice messages and audio files | `ffmpeg -f lavfi -i "sine=frequency=440:duration=12" -af "volume=0.3,afade=t=in:d=0.2,afade=t=out:st=11.5:d=0.5" -c:a libopus -b:a 24k tone.ogg` |

Photos, avatars and animated stickers are drawn at runtime by `../render.ts`, so they need no files.
