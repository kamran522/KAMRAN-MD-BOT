'use strict';

const fs = require('fs');

function normalizeTikTokUrl(value) {
  const parsed = new URL(String(value || '').trim());
  const host = parsed.hostname.toLowerCase();
  if (!['http:', 'https:'].includes(parsed.protocol) ||
      !(host === 'tiktok.com' || host.endsWith('.tiktok.com'))) {
    throw new Error('Expected a TikTok URL.');
  }
  parsed.search = '';
  parsed.hash = '';
  return parsed.href;
}

function isTikTokPhotoUrl(value) {
  try {
    const parsed = new URL(normalizeTikTokUrl(value));
    return /^\/@[A-Za-z0-9_.-]+\/photo\/\d+\/?$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

async function downloadTikTokPhotos(url, { run, downloaderBinary, tmpDir, uid, collectMediaFiles }) {
  const cleanUrl = normalizeTikTokUrl(url);
  if (!isTikTokPhotoUrl(cleanUrl)) {
    throw new Error('Expected a TikTok photo post URL.');
  }

  const directory = tmpDir('tiktok-gallery/' + uid());
  const args = ['--no-part', '--no-mtime', '--directory', directory];
  // Optional authentication for posts the bot account is permitted to view.
  if (process.env.YTDLP_COOKIES_TIKTOK) {
    args.push('--cookies', process.env.YTDLP_COOKIES_TIKTOK);
  }
  args.push(cleanUrl);

  try {
    await run(downloaderBinary('gallery-dl', 'GALLERYDL_PATH'), args, { timeout: 600000 });
    const files = collectMediaFiles(directory, 35)
      .filter(file => /\.(?:jpe?g|png|webp|heic)$/i.test(file));
    if (!files.length) {
      throw new Error('gallery-dl did not return any slideshow images.');
    }
    return { url: files[0], files, directory };
  } catch (error) {
    fs.rmSync(directory, { recursive: true, force: true });
    throw new Error('TikTok photo slideshow extraction failed: ' + (error?.message || error));
  }
}

module.exports = { normalizeTikTokUrl, isTikTokPhotoUrl, downloadTikTokPhotos };
