const score = require('./score.js');
const { rate } = score;
const { DURATION } = require('../contracts/timeline.js');

function renderWav(seconds = DURATION, start = 0, music = score) {
  if (!Number.isFinite(seconds) || !Number.isFinite(start) ||
      seconds < 0 || start < 0 || start + seconds > DURATION) {
    throw new RangeError('Expected a window within the score');
  }
  const frames = Math.round(seconds * rate);
  const wav = Buffer.alloc(44 + frames * 4);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 4, 40);

  let offset = 44;
  for (let i = 0; i < frames; i += rate) {
    const count = Math.min(rate, frames - i);
    const { channels: [left, right] } = music.render(Math.round(start * rate) + i, count);
    for (let j = 0; j < count; j++) {
      wav.writeInt16LE(Math.round(left[j] * 32767), offset);
      wav.writeInt16LE(Math.round(right[j] * 32767), offset + 2);
      offset += 4;
    }
  }
  return wav;
}

module.exports = { renderWav };
if (require.main === module) {
  const [, , path, seconds = DURATION, start = 0] = process.argv;
  if (!path) throw new Error('Usage: node render-wav.js output.wav [seconds] [start]');
  require('node:fs').writeFileSync(path, renderWav(Number(seconds), Number(start)));
}
