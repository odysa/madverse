# How should Madison look?

Which parts of these scenes would you keep? Pick a number, a location and one detail. For example, “03 at the Terrace for the light on the lake, but 02 on State Street so the sidewalks stay easy to read.”

**00 is the game.** The other rows are AI concept art for discussion. No rendering mode has changed. Look left for Memorial Union Terrace in the morning and right for State Street at night.

![Two in-game views above six paired concepts, from bright anime skies to inked comic shadows](overview.jpg)

## Open a full comparison

Each board puts the game above the concept. The first five titles informed the art direction. The sixth study used American comic inking and halftone printing. The film is a comparison chosen afterward.

| Board | Art direction | Game or film | What to compare |
| --- | --- | --- | --- |
| [01](01-luminous-anime.jpg) | Luminous anime fantasy · 明快幻想二次元 | Genshin Impact · 原神 | Does the bright sky compete with the mascot? |
| [02](02-industrial-anime.jpg) | Industrial anime realism · 工业写实二次元 | Arknights: Endfield · 明日方舟：终末地 | Do the chairs stand out against muted concrete and metal? |
| [03](03-cinematic-anime.jpg) | Cinematic anime · 电影感二次元 | Wuthering Waves · 鸣潮 | How do the sunbeams and cool shadows lead your eye? |
| [04](04-dark-realism.jpg) | Dark cinematic realism · 东方暗调写实 | Black Myth: Wukong · 黑神话：悟空 | Can you still see the curb under the trees? |
| [05](05-urban-realism.jpg) | Urban realism · 现代都市写实 | Grand Theft Auto · 侠盗猎车手 | How much detail do the shop interiors need? |
| [06](06-comic-ink.jpg) | American comic art · 美漫硬墨线 | Compare with Spider-Man: Into the Spider-Verse · 蜘蛛侠：平行宇宙 | Which outlines stay readable at a distance? |

## Across campus

Red Gym and Bascom Hill add two tests. Can you separate the red brick from the fall leaves? Does the distant building still draw you up the hill?

![The Terrace, Red Gym, Bascom Hill and State Street in the game and in four additional styles](campus.jpg)

The letters identify a separate study. We chose the following visual comparisons after generating the illustrations.

| Column | Style | Visual comparison |
| --- | --- | --- |
| A | In-game 3D · 游戏实拍 | Madverse |
| B | Photorealism · 照片级写实 | Forza Horizon 5 · 极限竞速：地平线 5 |
| C | Painted gouache · 水粉厚涂 | The Wind Rises · 起风了 |
| D | Cel shading · 赛璐璐渲染 | The Legend of Zelda: The Wind Waker · 塞尔达传说：风之杖 |
| E | Low poly · 低多边形 | art of rally · 拉力赛艺术 |

## How we made the boards

We captured 00 and A from [Madverse at b8dd87d](https://github.com/odysa/madverse/tree/b8dd87d116c5becd457aca0f53c1b2ff6ab4375d) in Chromium with SwiftShader, WebGL2 High, rays off, clear autumn weather and a 1280 × 720 canvas. The concepts use earlier [79f3b7f](https://github.com/odysa/madverse/tree/79f3b7f523a1233625b46de185af9415bff15015) captures at the same camera positions. We refreshed the game panels after the window changes in [#589](https://github.com/odysa/madverse/pull/589).

| Camera | X, Z | Yaw, pitch | Light |
| --- | --- | --- | --- |
| Memorial Union Terrace | 41.15, 30.75 | 359°, −6° | Morning |
| Red Gym | 102, 144 | 25°, 13° | Afternoon |
| Bascom Hill | −226, 198 | 278°, 5° | Morning |
| State Street | 305, 234 | 85°, 5° | Night |

The illustrations can change lettering, props, people, geometry and lighting. Use them to discuss mood and readability. For real storefront details see [#591](https://github.com/odysa/madverse/issues/591). All source frames came from Madverse. No images from the named games or films were imported.
