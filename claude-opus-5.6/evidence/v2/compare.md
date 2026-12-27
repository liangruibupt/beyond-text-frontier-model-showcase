# First edition and Three.js edition, side by side

`npm run verify:v2` takes these pictures: high quality, 1920x1080, controls hidden, software rendering. The two editions
fly different paths, so each time has three pictures:

- **First edition**: `01-qianli-jiangshan/` as its film shows it at that second.
- **Three.js edition**: `01-qianli-jiangshan-threejs/` at the same second.
- **First edition, same camera**: the first edition's world seen from the Three.js edition's camera. No film shows this
  view. The script swaps the camera in the running page; the files are unchanged.

What follows is what the coding agent saw in the pictures. There is no score: which edition looks better is for people to
judge, and nobody has done so yet.

## 16 s, 入山: the stone bridge

| First edition | Three.js edition | First edition, same camera |
|---|---|---|
| ![](compare/16s-baseline.jpg) | ![](compare/16s-threejs.jpg) | ![](compare/16s-baseline-same-camera.jpg) |

- **Gained:** rock with relief and strata, haze that thickens towards the valley floor, a bridge with turned posts, a
  double-roofed pavilion, a wider view of the gorge.
- **Lost:** the blue-green palette. The mountains are mostly olive and ochre, with blue only near the tops. Waterfalls,
  houses and summit pavilions are gone, and pines stand in a few clusters. The river no longer mirrors the peaks.
- **Not improved:** near ground is smooth and blurred, and pines are still simple flat shapes. The camera passes above the
  bridge, so the low flight over the water is gone.

## 75 s, 神游: the cliff

| First edition | Three.js edition | First edition, same camera |
|---|---|---|
| ![](compare/75s-baseline.jpg) | ![](compare/75s-threejs.jpg) | ![](compare/75s-baseline-same-camera.jpg) |

- **Gained:** a lit and a shaded side, bumpy rock, gold seams, and a view from below that makes the cliff tower.
- **Lost:** the waterfall, the pines on the rock and the ink-wash ranges on the horizon.
- **Not improved:** the outline is still made of straight edges. The shaded side is very dark, and the light on it breaks
  into pale blotches that can look like snow.

## 112 s, 神游: the lone peak above the clouds

| First edition | Three.js edition | First edition, same camera |
|---|---|---|
| ![](compare/112s-baseline.jpg) | ![](compare/112s-threejs.jpg) | ![](compare/112s-baseline-same-camera.jpg) |

- **Gained:** more separate peaks of different shapes, stronger depth, and a higher view over the sea of clouds.
- **Lost:** the layered distant ranges; the horizon is empty haze. No cranes are close at this second.
- **Not improved:** clouds still meet the rock in visible steps, because both editions stack flat layers. Gold lines on the
  far peaks are evenly spaced and look like stripes. The sunbeams look like streaks laid over the picture.

## 165 s, 归隐: the lake at dusk

| First edition | Three.js edition | First edition, same camera |
|---|---|---|
| ![](compare/165s-baseline.jpg) | ![](compare/165s-threejs.jpg) | ![](compare/165s-baseline-same-camera.jpg) |

- **Gained:** sun glitter on moving water, haze lit by the sun, softer light on the slopes.
- **Lost:** the mirror lake, the clearest regression. The first edition reflects mountains, pines and the lit house; the
  Three.js edition reflects only an invented sky and range. The house and its lamp are gone, and so is most of the blue.
- **Not improved:** dark horizontal and vertical ink strokes form a grid on the slopes. White patches on the water, away
  from the sun, look like glare without a source.

## Across the film

- The first edition looks like a painting on silk. The Three.js edition looks more like a lit landscape, with less of the
  scroll's flat colour. Whether that serves the brief better is an open question.
- The first edition ends with a drawn title and seal. The Three.js edition has neither.
- Cranes have separate feathers and trailing legs now, but turn purple at dusk
  ([close-up at 160.5 s](screens/closeup-cranes.jpg)).
- Sound was not compared. Nobody has listened to either score.

## Limits of this comparison

Four moments are not the whole film. Motion was not compared, and neither was a physical GPU. No page code was changed for
this task; the points above are left for a follow-up.
