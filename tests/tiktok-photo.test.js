'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  normalizeTikTokUrl,
  isTikTokPhotoUrl,
  downloadTikTokPhotos
} = require('../core/tiktok-photo');

const PHOTO = 'https://www.tiktok.com/@noman_akram_/photo/7714239749656956167';

test('TikTok photo URLs are recognized without treating videos or other sites as photos', () => {
  assert.equal(isTikTokPhotoUrl(PHOTO + '?_r=1&_t=test'), true);
  assert.equal(isTikTokPhotoUrl('https://m.tiktok.com/@name/photo/123'), true);
  assert.equal(isTikTokPhotoUrl('https://www.tiktok.com/@name/video/123'), false);
  assert.equal(isTikTokPhotoUrl('https://www.tiktok.com.evil.example/@name/photo/123'), false);
  assert.equal(isTikTokPhotoUrl('not a URL'), false);
  assert.equal(normalizeTikTokUrl(PHOTO + '?_r=1&_t=test#share'), PHOTO);
});

test('TikTok photo gallery downloader collects all images and ignores audio', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-gallery-test-'));
  const directory = path.join(root, 'photo');
  const calls = [];
  try {
    const result = await downloadTikTokPhotos(PHOTO + '?_r=1', {
      uid: () => 'photo',
      tmpDir: () => { fs.mkdirSync(directory, { recursive: true }); return directory; },
      downloaderBinary: (name, env) => {
        assert.equal(name, 'gallery-dl');
        assert.equal(env, 'GALLERYDL_PATH');
        return 'gallery-dl';
      },
      run: async (binary, args, options) => {
        calls.push({ binary, args, options });
        assert.equal(args.at(-1), PHOTO);
        fs.writeFileSync(path.join(directory, 'slide-01.jpg'), 'image');
        fs.writeFileSync(path.join(directory, 'slide-02.png'), 'image');
        fs.writeFileSync(path.join(directory, 'audio.mp3'), 'sound');
      },
      collectMediaFiles: dir => fs.readdirSync(dir)
        .map(file => path.join(dir, file))
    });
    assert.deepEqual(result.files.map(file => path.basename(file)), [
      'slide-01.jpg', 'slide-02.png'
    ]);
    assert.equal(result.url, result.files[0]);
    assert.equal(result.directory, directory);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.timeout, 600000);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Failed gallery extraction removes temporary media', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-gallery-fail-'));
  const directory = path.join(root, 'photo');
  try {
    await assert.rejects(downloadTikTokPhotos(PHOTO, {
      uid: () => 'photo',
      tmpDir: () => { fs.mkdirSync(directory); return directory; },
      downloaderBinary: () => 'gallery-dl',
      run: async () => { throw new Error('blocked by TikTok'); },
      collectMediaFiles: () => []
    }), /TikTok photo slideshow extraction failed: blocked by TikTok/);
    assert.equal(fs.existsSync(directory), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
