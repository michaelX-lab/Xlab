// Streams a Suno song as MP3, transcoded on the fly from Suno's
// Opus-in-M4A stream (which iOS Safari cannot decode). This lets the
// site's own player start playback on the first tap everywhere.
const { spawn } = require('child_process');
const { Readable } = require('stream');
const ffmpegPath = require('ffmpeg-static');

module.exports = async (req, res) => {
  const id = (req.query && req.query.id) || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    res.statusCode = 400;
    res.end('Invalid song id');
    return;
  }
  const upstream = await fetch(
    'https://d2lwuy8qc234o3.cloudfront.net/1/clip/' + id + '.m4a'
  );
  if (!upstream.ok || !upstream.body) {
    res.statusCode = 502;
    res.end('Could not fetch song audio');
    return;
  }
  res.writeHead(200, {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  const ff = spawn(ffmpegPath, [
    '-hide_banner', '-loglevel', 'error',
    '-i', 'pipe:0',
    '-vn', '-codec:a', 'libmp3lame', '-b:a', '128k',
    '-f', 'mp3', 'pipe:1',
  ]);
  ff.on('error', (e) => { console.error('ffmpeg spawn error', e); try { res.end(); } catch (err) {} });
  ff.stderr.on('data', (d) => console.error('ffmpeg:', String(d).slice(0, 500)));
  Readable.fromWeb(upstream.body).pipe(ff.stdin);
  ff.stdin.on('error', () => {});
  ff.stdout.pipe(res);
  req.on('close', () => { try { ff.kill('SIGKILL'); } catch (e) {} });
};
