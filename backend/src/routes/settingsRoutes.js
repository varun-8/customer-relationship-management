const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { protect } = require('../middlewares/authMiddleware');
const { requireOwnerOrAdmin } = require('../middlewares/roleMiddleware');
const { readCache } = require('../middlewares/readCache');

// POST /api/settings/wipe-data
router.post('/wipe-data', protect, requireOwnerOrAdmin, settingsController.wipeDatabase);

// GET /api/settings/mobile-pairing
router.get('/mobile-pairing', protect, settingsController.getMobilePairingInfo);

// POST /api/settings/device-heartbeat (intentionally open for pre-login QR pairing heartbeats)
router.post('/device-heartbeat', settingsController.recordDeviceHeartbeat);

// GET /api/settings/connected-devices
router.get('/connected-devices', protect, readCache(15000), settingsController.getConnectedDevices);

// DELETE /api/settings/connected-devices/:deviceId
router.delete('/connected-devices/:deviceId', protect, settingsController.disconnectDevice);

// WhatsApp status-driven message templates (synced across Desktop & Mobile)
router.get('/whatsapp-templates', protect, settingsController.getWhatsAppTemplates);
router.put('/whatsapp-templates', protect, requireOwnerOrAdmin, settingsController.updateWhatsAppTemplates);

// Resource / Performance Mode (Standard vs Low-Resource Lite)
router.get('/resource-profile', protect, settingsController.getResourceProfile);
router.put('/resource-profile', protect, requireOwnerOrAdmin, settingsController.updateResourceProfile);

// AI Intelligence Configuration (Developer Mode)
router.get('/ai-config', protect, requireOwnerOrAdmin, settingsController.getAiConfig);
router.post('/ai-config', protect, requireOwnerOrAdmin, settingsController.updateAiConfig);
router.post('/ai-config/test', protect, requireOwnerOrAdmin, settingsController.testAiConfig);

module.exports = router;

