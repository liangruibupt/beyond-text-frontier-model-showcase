# 云端电车 · Cloud Tram

![绿皮电车驶过浮岛间的海桥](docs/screenshot.png)

黄昏时，电车载着乘客穿过侧风，驶向芒果潮站。

驾驶复古电车从盐光总站出发，穿过云海上的长桥，到芒果潮站接送乘客。双击本目录的 [index.html](index.html) 即可在浏览器中游玩（`file://`，无需服务器）。

## 玩法与操作

入弯前减速，让车速保持在弯道安全速度以内。急加速、急刹车、弯道超速和桥上侧风都会降低乘坐舒适度。持续平稳行驶能累积连击，赚取更多小费。

进站前减速，看到「站台内 · 请停车」时在站台内停稳。车门会自动打开，乘客上下车后再发车。平稳到站可获 75 小费，急停或越过停车点会少拿。往返一趟后，电车进入奥利弗的云端工坊。

| 操作 | 效果 |
| --- | --- |
| 按住 W 或 ↑，或用鼠标、手指按住「动力」 | 加速，松开即撤去动力 |
| 按住 S 或 ↓，或用鼠标、手指按住「制动」 | 刹车，松开即解除制动 |
| 「动力」或「制动」按钮获得焦点时，按住空格或回车 | 操作对应按钮，松开即释放 |
| 按 ← / →，或点击、轻触视角按钮 | ← 切到上一视角，→ 或视角按钮切到下一视角。可在追车、侧方、驾驶和轨道全景之间循环 |
| 在轨道全景中用鼠标左键拖动或单指滑动 | 环绕轨道观察 |
| 在轨道全景中滚动滚轮或双指捏合、张开 | 拉近或拉远视角 |
| 在轨道全景中用鼠标右键拖动或双指同向滑动 | 平移视角 |
| 点击或轻触「静音」 | 关闭或恢复声音 |
| 在工坊点击或轻触可购买的零件 | 花小费安装零件，完工后自动返回海岸线 |
| 在工坊点击或轻触「返回海岸线」 | 跳过改装，直接发车 |

### 开发者接口

`window.__showcase.track.safeSpeedAt(distance)` 接收沿轨道的距离（米），返回该处的安全速度（km/h）。`CloudTramGame.registerSystem(fn)` 注册模拟更新函数，每个固定时间步以秒数调用 `fn`，调用返回的函数即可取消注册。

## Original prompt (product owner)
> Create a single-file HTML/JS 3D game (Three.js) that can be played directly in the browser, with a warm, low-poly but polished indie game style, evoking the feel of a Ghibli seaside town combined with the smoothness of Zelda's mine cart tracks.
> 【Core Gameplay】 The player drives a retro aerial tram, traveling between islands floating above a sea of clouds and the ocean surface. - The track is a continuous 3D railway, featuring straight sections, uphill slopes, downhill slopes, elevated curves, and long bridges across the sea - Controls: W to accelerate (Power), S to brake (Brake), left and right for fine-tuning or switching the view - Real-time display: speed in km/h, number of passengers on board (e.g., 12/16 aboard), road conditions (Steady / Crosswind) - Passenger comfort system: sudden acceleration, hard braking, taking corners too fast, and crosswinds all reduce "leg comfort"; arriving at the destination smoothly earns bonus points (e.g., +75 at arrival) - Streak: driving too bumpily will trigger the message "Streak broken. Find your balance to rebuild your tips." - Arrive at the station, open the doors for passengers to get on and off. On the platform, there are townsfolk queuing up, with subtitles such as "Doors opening - Mango Tide," "Please wait..."
> [World and Stations] At least two routes/two islands: 1. Saltlight Terminus 2. Mango Tide. The island is a rocky island floating above the clouds, with small Mediterranean/Southern European-style houses with red-tiled roofs, a lighthouse, a dock, green trees, streetlights, and warm yellow windows at night. In the distance, there are more floating islands and circling orbits. The sky is a blue-purple gradient from dusk to night, with stars and thick clouds, and below is azure seawater.
> [Tram Exterior] Retro tram: dark green body, wood-colored chassis, curved glass windows, roof luggage, green awning/vine decorations, and various passengers sitting inside. While moving, there is a slight swaying motion and a sense of track sounds (which can be conveyed with simple sound effects or visual cues).
> [Scene 2: Workshop Modification] Switch to the top-down isometric view of the workshop "Cloudworks / Oliver Cloudworks / Oliver's home island." Players can swap parts for the tram, with an interface like an upgrade pop-up: - Hearth leaves -- Lifting the old part - Little Companion -- Preparing the tram. Progress bar + "Sit back and watch the workshop." Changes to the tram's appearance after modification (e.g., green roof, added luggage rack, lanterns, vines), then it drives out of the workshop, subtitles "All aboard." / "Next stop: the Coastal Line."
> [UI] Clean modern casual game UI: destination and currency/streak in the top-left, speed bar and Power/Brake buttons at the bottom, comfort progress bar connecting the two station names. No clutter, don't make it horror or cyberpunk.
> [Technical Requirements] - Single file or minimal files, Three.js - Use curves for the track (CatmullRom, etc.) so the tram follows the rails, camera follows with a slight rail feel - Simple physics feel: acceleration inertia, braking deceleration, body roll when cornering - On mobile, try to also support tap to accelerate/brake - Readable code, with comments, playable as soon as it's opened.

## Optimised prompt
Make a browser 3D game with Three.js, playable the moment `index.html` is opened: a warm, low-poly but polished indie game in which the player drives a retro aerial tram between rocky islands floating above a sea of clouds. The mood is a sunlit seaside town at dusk turning into night; the ride should feel as smooth and readable as a well-made rail ride. Original art only: no characters, logos or names from existing films or games.

**Files**: `index.html` plus the model directory's shared Three.js bundle; game code in at most a few readable, commented files. No build step to play.

**World**
- Two islands, each a station: **Saltlight Terminus** and **Mango Tide**, plus the workshop island **Oliver's Cloudworks**. Rocky islands with red-tiled Mediterranean houses, a lighthouse, a dock, trees, street lamps, and windows that glow warm yellow as night falls.
- Sky: a dusk-to-night gradient from blue to purple with stars appearing, thick soft clouds below the islands, and azure sea under the clouds. More floating islands and circling rail loops in the distance.
- One continuous rail line built from `CatmullRomCurve3` (or similar) with straights, climbs, descents, banked elevated curves and a long bridge over the sea; supports, sleepers and rails generated along the curve.

**Tram and passengers**
- Dark green body, wood-coloured chassis, curved glass windows, luggage on the roof, a green awning with vines, and seated passengers visible through the windows. Gentle sway while moving and roll into curves.
- Sound: simple Web Audio rail clicks whose rate follows speed, a bell at departure and arrival, door chime. A mute button.

**Driving**
- W / ↑ or the Power button: accelerate. S / ↓ or the Brake button: brake. ← / →: fine speed trim or cycle camera views (chase, side, cab). On touch screens the Power and Brake buttons work by press-and-hold.
- Physics feel: throttle and brake change acceleration gradually (inertia); speed rises on descents and falls on climbs; maximum safe speed per curve from its radius.
- Camera follows the tram along the rail with a little lag and lean.

**Comfort, score and stations**
- Comfort ("leg comfort", 0-100) drops with sudden acceleration (high jerk), hard braking, taking a curve above its safe speed, and crosswind sections; it recovers slowly with smooth driving. Road condition shows **Steady** or **Crosswind**.
- Tips and streak: smooth driving builds a streak that multiplies tips; a sharp drop in comfort breaks it with "Streak broken. Find your balance to rebuild your tips."
- Arriving: stop within the platform zone. A smooth stop earns a bonus (for example "+75 smooth arrival"); overshooting or stopping hard earns less. Doors open with the caption "Doors opening · Mango Tide", passengers walk off and queued townsfolk board with "Please wait…", the count updates (for example 12/16 aboard), then the doors close and the next leg starts.

**Workshop scene**
- After a round trip, the player can visit Oliver's Cloudworks: a top-down isometric workshop view. An upgrade pop-up offers parts (for example green roof, roof luggage rack, lanterns, vines), each costing tips. Installing plays a short sequence with steps such as "Hearth leaves · Lifting the old part" and "Little Companion · Preparing the tram", a progress bar and "Sit back and watch the workshop." The tram's look changes for good, then it rolls out with "All aboard." and "Next stop: the Coastal Line."

**UI**: clean, modern and casual. Top left: destination, tips and streak. Bottom: speed in km/h with a speed bar, Power and Brake buttons, and a comfort bar that runs between the two station names showing progress along the route. Passengers aboard and road condition nearby. Nothing horror or cyberpunk; no clutter.

**Code**: readable, commented, organised by system (track, tram physics, comfort and score, stations, workshop, UI, audio). A fixed-step simulation that the debug handle can step.

**Acceptance** (browser checks through `window.__showcase`)
- Holding Power raises speed with gradual acceleration; Brake lowers it; speed in km/h matches the HUD.
- The tram stays on the rail curve (position matches the curve at its distance) through every section type.
- Taking a curve above its safe speed, a hard brake and a crosswind section each lower comfort; a break triggers the streak message.
- A smooth stop in the platform zone gives the arrival bonus, opens the doors, changes the passenger count and shows the captions.
- The workshop applies an upgrade that changes the tram model and deducts tips; the roll-out captions appear.
- Touch: pressing the on-screen Power and Brake buttons works with emulated touch.
- Screenshots: departure at Saltlight Terminus, long sea bridge, banked curve at night, arrival at Mango Tide with boarding, workshop with the upgrade pop-up, the modified tram. Frame rate recorded.
