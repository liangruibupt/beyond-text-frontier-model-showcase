Generate a 10-second short video of a pelican riding a bicycle forward. It pedals continuously, the front and rear wheels spin in sync, its feet press the pedals naturally, and its body sways slightly with the ride. The video opens on a side shot: the pelican rides forward steadily and the camera follows it smoothly. The camera then cuts naturally to a front view, where the pelican rides along an S-shaped path. The handlebars clearly turn left and right, the front wheel steers naturally with the direction, and the change in the front of the bike is easy to see. The pelican's feet keep pedaling the whole time, the motion is smooth and continuous, and both wheels keep spinning. The picture is sharp, in a realistic and fun short-video style.

Output requirements:
- Output only one complete, self-contained HTML file inside a single ```html code block, with nothing outside the code block.
- Do not reference any external resources (no CDN, images, fonts or audio); draw everything with code. You may use Canvas 2D, SVG, CSS or WebGL.
- The frame is 1280×720. The page starts playing automatically from second 0 when opened, ends at exactly 10 seconds, and holds the last frame.
- Drive the animation with requestAnimationFrame and time it with performance.now(). We will capture it frame by frame at 30 fps in a headless browser and encode an MP4; no sound is needed.
