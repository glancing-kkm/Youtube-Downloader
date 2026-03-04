const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs/promises');
const { createReadStream } = require('fs');
const { randomUUID } = require('crypto');
const { spawn } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;
const TMP_ROOT = path.join(os.tmpdir(), 'youtube-downloader-web');

const ALLOWED_FORMATS = new Set(['video', 'mp3']);
const ALLOWED_QUALITIES = new Set(['best', '1080', '720', '480']);

app.use(express.json());
app.use(express.static(__dirname));

function isValidYouTubeUrl(input) {
  try {
    const parsed = new URL(input);
    const host = parsed.hostname.replace(/^www\./, '');
    return ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host);
  } catch {
    return false;
  }
}

function sanitizeFilename(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function cleanupDirectory(dirPath) {
  try {
    await fs.rm(dirPath, { recursive: true, force: true });
  } catch {
    // Ignore cleanup errors.
  }
}

async function findDownloadedFile(dirPath) {
  const files = await fs.readdir(dirPath);
  const mediaFile = files.find((file) => /\.(mp4|mkv|webm|m4a|mp3)$/i.test(file));
  if (!mediaFile) {
    throw new Error('다운로드된 파일을 찾지 못했습니다.');
  }
  return path.join(dirPath, mediaFile);
}

function buildVideoFormatSelector(quality) {
  if (quality === 'best') {
    return 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best';
  }

  return `bestvideo[height<=${quality}][ext=mp4]+bestaudio[ext=m4a]/best[height<=${quality}][ext=mp4]/best[height<=${quality}]`;
}

function createYtDlpArgs(url, format, quality, outputTemplate) {
  const common = ['--no-playlist', '--no-warnings'];

  if (format === 'mp3') {
    return [
      ...common,
      '-f',
      'bestaudio/best',
      '-x',
      '--audio-format',
      'mp3',
      '--audio-quality',
      '0',
      '-o',
      outputTemplate,
      url
    ];
  }

  return [
    ...common,
    '-f',
    buildVideoFormatSelector(quality),
    '--merge-output-format',
    'mp4',
    '-o',
    outputTemplate,
    url
  ];
}

app.post('/api/download', async (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const targetFormat = typeof req.body?.format === 'string' ? req.body.format.trim() : 'video';
  const targetQuality = typeof req.body?.quality === 'string' ? req.body.quality.trim() : 'best';

  if (!rawUrl || !isValidYouTubeUrl(rawUrl)) {
    return res.status(400).json({ message: '유효한 YouTube URL을 입력해주세요.' });
  }

  if (!ALLOWED_FORMATS.has(targetFormat)) {
    return res.status(400).json({ message: '지원하지 않는 포맷입니다.' });
  }

  if (!ALLOWED_QUALITIES.has(targetQuality)) {
    return res.status(400).json({ message: '지원하지 않는 화질 옵션입니다.' });
  }

  const jobId = randomUUID();
  const workDir = path.join(TMP_ROOT, jobId);

  try {
    await fs.mkdir(workDir, { recursive: true });
    const outputTemplate = path.join(workDir, '%(title).160B.%(ext)s');
    const ytdlpArgs = createYtDlpArgs(rawUrl, targetFormat, targetQuality, outputTemplate);

    const ytdlp = spawn('yt-dlp', ytdlpArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

    let stderr = '';
    let settled = false;

    ytdlp.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    ytdlp.on('error', async (err) => {
      if (settled) return;
      settled = true;
      await cleanupDirectory(workDir);
      res.status(500).json({ message: `다운로더 실행 실패: ${err.message}` });
    });

    ytdlp.on('close', async (code) => {
      if (settled) return;
      settled = true;

      if (code !== 0) {
        await cleanupDirectory(workDir);
        return res.status(500).json({
          message: `다운로드에 실패했습니다. (${stderr.split('\n')[0] || '알 수 없는 오류'})`
        });
      }

      try {
        const downloadedPath = await findDownloadedFile(workDir);
        const originalName = path.basename(downloadedPath);
        const safeName = sanitizeFilename(originalName);

        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);

        const stream = createReadStream(downloadedPath);

        stream.on('close', async () => {
          await cleanupDirectory(workDir);
        });

        stream.on('error', async () => {
          await cleanupDirectory(workDir);
          if (!res.headersSent) {
            res.status(500).json({ message: '파일 전송 중 오류가 발생했습니다.' });
          }
        });

        stream.pipe(res);
      } catch (err) {
        await cleanupDirectory(workDir);
        res.status(500).json({ message: err.message || '파일 처리 중 오류가 발생했습니다.' });
      }
    });
  } catch (err) {
    await cleanupDirectory(workDir);
    res.status(500).json({ message: err.message || '서버 오류가 발생했습니다.' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log('Note: yt-dlp and ffmpeg must be installed on your system.');
});
