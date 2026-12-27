// Prints what ffprobe finds in a film as JSON and checks it: node tools/probe-v2.cjs [file] [--seconds N]
// The expected length defaults to the one in the record that render-v2.cjs left next to the film.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { FPS, checkMedia } = require('./probe.cjs');
const { OUTPUT, recordPath } = require('./render-v2.cjs');

function expectedSeconds(file) {
  let record;
  try {
    record = JSON.parse(fs.readFileSync(recordPath(file), 'utf8'));
  } catch {
    throw new Error(`there is no render record for ${file}; pass the expected length with --seconds`);
  }
  if (record.status !== 'complete') {
    throw new Error(`the last render is ${record.status} (${record.reason}); pass --seconds to probe an earlier film`);
  }
  return record.to - record.from;
}

// ffprobeExitCode is null if ffprobe did not run. problems is empty if the film is as expected.
function probe(file, seconds) {
  const { error, status, stdout, stderr } = spawnSync('ffprobe', [
    '-v', 'error', '-count_frames', '-count_packets', '-of', 'json', '-show_entries',
    'format=duration:stream=codec_type,codec_name,pix_fmt,width,height,avg_frame_rate,duration,nb_read_frames,nb_read_packets', file
  ], { encoding: 'utf8' });
  const report = { file: path.relative(process.cwd(), file), expectedSeconds: seconds, ffprobeExitCode: status, problems: [] };
  if (error?.code === 'ENOENT') report.problems.push('ffprobe was not found. Install ffmpeg (it includes ffprobe) and put it on PATH.');
  else if (error || status !== 0) report.problems.push(`ffprobe failed: ${error?.message ?? stderr.trim()}`);
  if (report.problems.length) return report;

  const info = JSON.parse(stdout);
  const [video, audio] = ['video', 'audio'].map(type => info.streams.find(stream => stream.codec_type === type));
  Object.assign(report, {
    width: video?.width, height: video?.height, frameRate: video?.avg_frame_rate, frames: Number(video?.nb_read_frames),
    duration: Number(info.format.duration), videoCodec: video?.codec_name, pixelFormat: video?.pix_fmt,
    videoDuration: Number(video?.duration), audioCodec: audio?.codec_name, audioDuration: Number(audio?.duration)
  });
  try {
    checkMedia(info, seconds);
  } catch (mismatch) {
    report.problems.push(mismatch.message);
  }
  // checkMedia counts packets; this counts the frames that really decode.
  const frames = Math.round(seconds * FPS);
  if (report.frames !== frames) report.problems.push(`${report.frames} frames decode, expected ${frames}`);
  return report;
}

if (require.main === module) {
  try {
    const { values, positionals } = parseArgs({ options: { seconds: { type: 'string' } }, allowPositionals: true });
    const file = positionals[0] ?? OUTPUT;
    const report = probe(file, values.seconds === undefined ? expectedSeconds(file) : Number(values.seconds));
    console.log(JSON.stringify(report, null, 2));
    if (report.problems.length) process.exitCode = 1;
  } catch (error) {
    console.error(`probe: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { expectedSeconds, probe };
