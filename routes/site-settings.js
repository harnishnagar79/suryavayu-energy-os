// Website settings: public read endpoint plus boss-only admin read/write/upload.
const express = require('express'), multer = require('multer');
const router = express.Router();
const { requireBoss } = require('../middleware/auth');
const { safeError } = require('../services/logger');
const S = require('../services/site-settings');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 4, fieldSize: 200 } });

function fail(res, e, label) {
  if (!e.status) safeError(label, e);
  return res.status(e.status || 500).json({ error: e.status ? e.message : 'Unable to complete the request' });
}

// Public: cached briefly because public pages read this on load.
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json({ success: true, settings: await S.getSiteSettings() });
  } catch (e) { fail(res, e, 'site_settings_public'); }
});

// Public: serve uploaded website images from encrypted document storage.
router.get('/photo/:file', async (req, res) => {
  try {
    const photo = await S.readSitePhoto(req.params.file);
    if (!photo) return res.status(404).json({ error: 'Image not found' });
    res.set('Cache-Control', 'public, max-age=300');
    res.type(photo.mime).send(photo.bytes);
  } catch (_) { res.status(404).json({ error: 'Image not found' }); }
});

// Admin read: boss only.
router.get('/admin', requireBoss, async (req, res) => {
  try {
    const settings = await S.getSiteSettings();
    let changes = [];
    try { changes = await S.lastChanges(10); } catch (_) {}
    res.json({ success: true, settings, defaults: S.DEFAULTS, rows: S.rowsFrom(settings), groups: S.groups, lastChanges: changes });
  } catch (e) { fail(res, e, 'site_settings_admin_read'); }
});

// Admin save: single key/value or bulk changes. Boss only.
router.put('/admin', requireBoss, async (req, res) => {
  try {
    const settings = await S.saveSiteSettings({ [String(req.body.key || '')]: req.body.value }, req.session.user);
    res.json({ success: true, settings, rows: S.rowsFrom(settings), message: 'Website settings saved' });
  } catch (e) { fail(res, e, 'site_settings_admin_save'); }
});

// Reset one row to default. Boss only.
router.post('/admin/reset', requireBoss, async (req, res) => {
  try {
    const key = String(req.body.key || '');
    const settings = await S.resetSiteSetting(key, req.session.user);
    res.json({ success: true, settings, rows: S.rowsFrom(settings), message: 'Reset to default' });
  } catch (e) { fail(res, e, 'site_settings_admin_reset'); }
});

// Upload/replace a website photo. Boss only.
router.post('/admin/photo', requireBoss, (req, res) => {
  upload.single('file')(req, res, async err => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 5 MB or smaller' : 'Could not read the image upload' });
    try {
      if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG or WebP image' });
      const result = await S.uploadSitePhoto(String(req.body.key || ''), req.file.buffer, req.session.user);
      res.json({ success: true, url: result.url, settings: result.settings, rows: S.rowsFrom(result.settings), message: 'Photo saved' });
    } catch (e) { fail(res, e, 'site_settings_admin_photo'); }
  });
});

module.exports = router;
