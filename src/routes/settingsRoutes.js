const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../config/db');
const { authenticateToken, requireRoles } = require('../middleware/auth');
const { mapSettings } = require('../utils/mappers');

const router = express.Router();
router.use(authenticateToken);

const BRANDING_DIR = path.join(__dirname, '..', '..', 'uploads', 'branding');

function removeExistingLogoFiles() {
  if (!fs.existsSync(BRANDING_DIR)) return;
  for (const file of fs.readdirSync(BRANDING_DIR)) {
    if (file.startsWith('logo.')) {
      fs.unlinkSync(path.join(BRANDING_DIR, file));
    }
  }
}

router.get('/', async (_req, res, next) => {
  try {
    const row = await db('settings').where({ id: 1 }).first();
    res.json({ settings: mapSettings(row) });
  } catch (err) {
    next(err);
  }
});

router.put('/', requireRoles('admin'), async (req, res, next) => {
  try {
    const existing = await db('settings').where({ id: 1 }).first();
    const payload = {
      name: req.body.name ?? existing?.name ?? 'MotoFix Pro - Taller & Repuestos',
      nit: req.body.nit ?? existing?.nit ?? '',
      phone: req.body.phone ?? existing?.phone ?? '',
      address: req.body.address ?? existing?.address ?? '',
      currency: req.body.currency ?? existing?.currency ?? '$',
      invoice_footer: req.body.invoiceFooter ?? existing?.invoice_footer ?? '',
      logo_url: req.body.logoUrl !== undefined ? req.body.logoUrl : existing?.logo_url ?? '',
      updated_at: new Date()
    };

    if (existing) {
      await db('settings').where({ id: 1 }).update(payload);
    } else {
      await db('settings').insert({ id: 1, ...payload });
    }

    const updated = await db('settings').where({ id: 1 }).first();
    res.json({ settings: mapSettings(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/logo', requireRoles('admin'), async (req, res, next) => {
  try {
    const imageBase64 = String(req.body.imageBase64 || '');
    const match = imageBase64.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: 'Formato inválido. Usa PNG, JPG o WEBP.' });
    }

    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      return res.status(400).json({ error: 'El logotipo no debe superar 2 MB.' });
    }

    fs.mkdirSync(BRANDING_DIR, { recursive: true });
    removeExistingLogoFiles();

    const filename = `logo.${ext}`;
    fs.writeFileSync(path.join(BRANDING_DIR, filename), buffer);

    const logoUrl = `/uploads/branding/${filename}?v=${Date.now()}`;
    const existing = await db('settings').where({ id: 1 }).first();

    if (existing) {
      await db('settings').where({ id: 1 }).update({
        logo_url: logoUrl,
        updated_at: new Date()
      });
    } else {
      await db('settings').insert({
        id: 1,
        name: 'MotoFix Pro - Taller & Repuestos',
        currency: '$',
        logo_url: logoUrl,
        updated_at: new Date()
      });
    }

    const updated = await db('settings').where({ id: 1 }).first();
    return res.json({ settings: mapSettings(updated) });
  } catch (err) {
    return next(err);
  }
});

router.delete('/logo', requireRoles('admin'), async (_req, res, next) => {
  try {
    removeExistingLogoFiles();
    const existing = await db('settings').where({ id: 1 }).first();
    if (existing) {
      await db('settings').where({ id: 1 }).update({
        logo_url: '',
        updated_at: new Date()
      });
    }
    const updated = await db('settings').where({ id: 1 }).first();
    res.json({ settings: mapSettings(updated) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
