const Customer = require('../models/Customer');
const DailyKPI = require('../models/DailyKPI');
const LostSale = require('../models/LostSale');
const Commission = require('../models/Commission');
const Payout = require('../models/Payout');
const Sequence = require('../models/Sequence');
const ConnectedDevice = require('../models/ConnectedDevice');
const SystemSetting = require('../models/SystemSetting');
const Quotation = require('../models/Quotation');
const aiService = require('../services/aiService');
const { sendServerError } = require('../utils/httpError');

/**
 * Wipe all customer data, follow-ups, KPIs, lost sales, and reset sequences.
 * Requires verification against DEV_KEY in .env.
 */
exports.wipeDatabase = async (req, res) => {
  try {
    const { devKey } = req.body;

    // wiping everything is only allowed on the CRM PC itself
    const from = req.socket?.remoteAddress || '';
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(from)) {
      return res.status(403).json({ success: false, message: 'The database can only be wiped on the CRM PC itself.' });
    }

    const expectedDevKey = require('../utils/secrets').getDevKey();
    if (!expectedDevKey) {
      return res.status(500).json({
        success: false,
        message: 'Data wipe is switched off: set your own DEV_KEY in the backend .env file (the built-in example keys are not accepted).',
      });
    }

    if (!devKey || String(devKey).trim() !== String(expectedDevKey).trim()) {
      return res.status(403).json({
        success: false,
        message: 'Invalid Developer Key. Verification failed. Check DEV_KEY in backend .env.',
      });
    }

    // 1. Delete all Customer records (including dynamic follow-up states)
    const customerDeleteResult = await Customer.deleteMany({});

    // 2. Delete all Daily KPI tracking entries
    const kpiDeleteResult = await DailyKPI.deleteMany({});

    // 3. Delete all Lost Sale records
    const lostSaleDeleteResult = await LostSale.deleteMany({});

    // 3b. Commission and payments belong to the deleted customers (the referrers themselves are kept)
    await Commission.deleteMany({});
    await Payout.deleteMany({});
    // quotations belong to the deleted customers (the product catalog and quotation settings are kept)
    await Quotation.deleteMany({});
    await Sequence.updateOne({ key: 'quotation_no' }, { $set: { currentValue: 0 } });

    // 4. Reset Customer ID Sequence generator to 0 and record wipe timestamp
    await Sequence.findOneAndUpdate(
      { key: 'customer_id' },
      { currentValue: 0, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    const wipeTimestamp = Date.now();
    await Sequence.findOneAndUpdate(
      { key: 'last_wiped_at' },
      { currentValue: wipeTimestamp, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    console.log(`🧹 [DEV WIPE] Database wiped by developer key.`);
    console.log(`   - Customers deleted: ${customerDeleteResult.deletedCount}`);
    console.log(`   - KPIs deleted: ${kpiDeleteResult.deletedCount}`);
    console.log(`   - Lost Sales deleted: ${lostSaleDeleteResult.deletedCount}`);
    console.log(`   - Sequence counter reset to 0.`);
    console.log(`   - Wipe timestamp recorded: ${wipeTimestamp}`);

    return res.status(200).json({
      success: true,
      message: 'All CRM data has been successfully wiped and sequence counters reset.',
      summary: {
        customersDeleted: customerDeleteResult.deletedCount,
        kpisDeleted: kpiDeleteResult.deletedCount,
        lostSalesDeleted: lostSaleDeleteResult.deletedCount,
        sequenceReset: true,
      },
    });
  } catch (error) {
    console.error('Error during database wipe:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to wipe database.',
    });
  }
};

const { listLanInterfaces } = require('../utils/network');

/**
 * Get Mobile Pairing QR Code Payload & Active Local Network Interfaces
 * @route GET /api/settings/mobile-pairing
 */
exports.getMobilePairingInfo = async (req, res) => {
  try {
    // best candidate first; everything that is not virtual is offered to the phone (it tests them all in parallel)
    const networkInterfaces = listLanInterfaces();
    const serverIp = networkInterfaces.length > 0 ? networkInterfaces[0].ip : '127.0.0.1';
    const port = Number(process.env.PORT) || 5000;
    const apiBaseUrl = `http://${serverIp}:${port}/api`;

    const physicalIps = networkInterfaces.filter((item) => !item.isVirtual).map((item) => item.ip);
    if (!physicalIps.includes(serverIp)) physicalIps.unshift(serverIp);
    const allHostUrls = [...new Set(physicalIps)].map((ip) => `http://${ip}:${port}/api`);

    const pairingPayload = {
      type: 'VASANTHAM_CRM_PAIR',
      v: 1,
      appName: 'Vasantham CRM',
      serverIp,
      port,
      apiBaseUrl,
      allHostUrls,
      healthUrl: `http://${serverIp}:${port}/api/health`,
      ts: Date.now(),
    };

    return res.status(200).json({
      success: true,
      data: {
        serverIp,
        port,
        apiBaseUrl,
        allHostUrls,
        pairingPayload,
        pairingString: JSON.stringify(pairingPayload),
        networkInterfaces,
      },
    });
  } catch (error) {
    console.error('Error retrieving mobile pairing info:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to retrieve pairing info',
    });
  }
};

/**
 * Record or update Mobile Device Heartbeat
 * @route POST /api/settings/device-heartbeat
 */
exports.recordDeviceHeartbeat = async (req, res) => {
  try {
    const { deviceId, deviceName, platform, appVersion, userProfile, action } = req.body;

    if (!deviceId || (typeof deviceId !== 'string' && typeof deviceId !== 'number')) {
      return res.status(400).json({
        success: false,
        message: 'deviceId is required.',
      });
    }

    // this route is open (the phone reports in before signing in), so limit what an unknown caller can create
    if (String(deviceId).length > 100) {
      return res.status(400).json({ success: false, message: 'deviceId is too long.' });
    }
    if (!(await ConnectedDevice.exists({ deviceId: String(deviceId) })) && (await ConnectedDevice.estimatedDocumentCount()) >= 100) {
      return res.status(429).json({ success: false, message: 'Too many devices are registered. Remove old ones on the desktop.' });
    }

    const rawIp = String(req.socket?.remoteAddress || req.ip || '').trim();
    const cleanIp =
      rawIp === '::1' || rawIp === '::ffff:127.0.0.1'
        ? '127.0.0.1'
        : rawIp.replace(/^::ffff:/, '').trim() || 'Local Client';

    const now = new Date();
    const updateData = {
      deviceName: String(deviceName || (platform === 'ios' ? 'Apple iPhone' : 'Android Smartphone')).slice(0, 80),
      platform: String(platform || 'android').slice(0, 20),
      appVersion: String(appVersion || 'unknown').slice(0, 20),
      ipAddress: cleanIp,
      isOnline: true,
      lastAction: String(action || 'Active Session').slice(0, 80),
      lastSeenAt: now,
    };

    if (userProfile && typeof userProfile === 'object') {
      updateData.userProfile = {
        name: userProfile.name || 'Showroom Staff',
        role: userProfile.role || 'employee',
        email: userProfile.email || '',
        icon: userProfile.icon || (userProfile.role === 'owner' ? '👑' : '👔'),
      };
    }

    const device = await ConnectedDevice.findOneAndUpdate(
      { deviceId },
      {
        $set: updateData,
        $setOnInsert: { pairedAt: now, deviceId },
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({
      success: true,
      message: 'Device heartbeat recorded.',
      data: device,
    });
  } catch (error) {
    console.error('Error recording device heartbeat:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to record device heartbeat',
    });
  }
};

/**
 * Get all connected mobile devices with live status
 * @route GET /api/settings/connected-devices
 */
exports.getConnectedDevices = async (req, res) => {
  try {
    const devices = await ConnectedDevice.find().sort({ lastSeenAt: -1 }).lean();
    const now = Date.now();

    const formatted = devices.map((d) => {
      const lastSeenMs = d.lastSeenAt ? new Date(d.lastSeenAt).getTime() : 0;
      const diffSeconds = Math.max(0, Math.floor((now - lastSeenMs) / 1000));

      let status = 'offline';
      let statusLabel = 'Offline';

      if (diffSeconds < 45) {
        status = 'active';
        statusLabel = 'Active Now';
      } else if (diffSeconds < 300) {
        status = 'idle';
        statusLabel = `Idle (${Math.floor(diffSeconds / 60)}m ago)`;
      } else {
        status = 'offline';
        const mins = Math.floor(diffSeconds / 60);
        if (mins < 60) {
          statusLabel = `${mins}m ago`;
        } else {
          const hours = Math.floor(mins / 60);
          statusLabel = `${hours}h ago`;
        }
      }

      return {
        ...d,
        status,
        statusLabel,
        diffSeconds,
        isOnline: status === 'active',
      };
    });

    const activeCount = formatted.filter((d) => d.status === 'active').length;
    const idleCount = formatted.filter((d) => d.status === 'idle').length;

    return res.status(200).json({
      success: true,
      count: formatted.length,
      activeCount,
      idleCount,
      data: formatted,
    });
  } catch (error) {
    console.error('Error fetching connected devices:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch connected devices',
    });
  }
};

/**
 * Disconnect or remove a device session
 * @route DELETE /api/settings/connected-devices/:deviceId
 */
exports.disconnectDevice = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const result = await ConnectedDevice.findOneAndDelete({ deviceId });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Device not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: `Device ${result.deviceName || deviceId} disconnected successfully.`,
    });
  } catch (error) {
    console.error('Error disconnecting device:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to disconnect device',
    });
  }
};

/**
 * GET /api/settings/ai-config
 */
exports.getAiConfig = async (req, res) => {
  try {
    const [providerSetting, keySetting, modelSetting, openAiKeySetting, openAiModelSetting] = await Promise.all([
      SystemSetting.findOne({ key: 'aiProvider' }),
      SystemSetting.findOne({ key: 'geminiApiKey' }),
      SystemSetting.findOne({ key: 'geminiModel' }),
      SystemSetting.findOne({ key: 'openaiApiKey' }),
      SystemSetting.findOne({ key: 'openaiModel' }),
    ]);

    const provider = providerSetting?.value || process.env.AI_PROVIDER || 'openai';

    // Gemini
    const rawKey = keySetting?.value || process.env.GEMINI_API_KEY || '';
    const maskedKey = rawKey
      ? rawKey.length > 8
        ? `${rawKey.slice(0, 4)}••••••••${rawKey.slice(-4)}`
        : '••••••••'
      : '';

    // OpenAI
    const rawOpenAiKey = openAiKeySetting?.value || process.env.OPENAI_API_KEY || '';
    const maskedOpenAiKey = rawOpenAiKey
      ? rawOpenAiKey.length > 8
        ? `${rawOpenAiKey.slice(0, 4)}••••••••${rawOpenAiKey.slice(-4)}`
        : '••••••••'
      : '';

    return res.json({
      success: true,
      provider,
      // Gemini
      hasApiKey: Boolean(rawKey),
      maskedKey,
      model: modelSetting?.value || 'gemini-1.5-flash',
      // OpenAI ChatGPT
      hasOpenAiKey: Boolean(rawOpenAiKey),
      maskedOpenAiKey,
      openaiModel: openAiModelSetting?.value || 'gpt-4o-mini',
    });
  } catch (err) {
    console.error('Error fetching AI config:', err);
    return sendServerError(res, err, 'settingsController', 'Failed to update AI settings.');
  }
};

/**
 * POST /api/settings/ai-config
 */
exports.updateAiConfig = async (req, res) => {
  try {
    const { provider, apiKey, model, openaiApiKey, openaiModel } = req.body;

    if (provider) {
      await SystemSetting.findOneAndUpdate(
        { key: 'aiProvider' },
        { value: String(provider).trim().toLowerCase() },
        { upsert: true, new: true }
      );
    }

    // Gemini keys
    if (apiKey !== undefined) {
      await SystemSetting.findOneAndUpdate(
        { key: 'geminiApiKey' },
        { value: String(apiKey).trim() },
        { upsert: true, new: true }
      );
    }
    if (model) {
      await SystemSetting.findOneAndUpdate(
        { key: 'geminiModel' },
        { value: String(model).trim() },
        { upsert: true, new: true }
      );
    }

    // OpenAI keys
    if (openaiApiKey !== undefined) {
      await SystemSetting.findOneAndUpdate(
        { key: 'openaiApiKey' },
        { value: String(openaiApiKey).trim() },
        { upsert: true, new: true }
      );
    }
    if (openaiModel) {
      await SystemSetting.findOneAndUpdate(
        { key: 'openaiModel' },
        { value: String(openaiModel).trim() },
        { upsert: true, new: true }
      );
    }

    return res.json({
      success: true,
      message: 'AI Configuration saved successfully!',
    });
  } catch (err) {
    console.error('Error updating AI config:', err);
    return sendServerError(res, err, 'settingsController', 'Failed to update AI settings.');
  }
};

/**
 * POST /api/settings/ai-config/test
 */
exports.testAiConfig = async (req, res) => {
  try {
    const { provider = 'openai', apiKey, model, openaiApiKey, openaiModel } = req.body;

    if (provider === 'openai') {
      let key = openaiApiKey;
      if (!key) {
        key = await aiService.getOpenAiApiKey();
      }
      if (!key) {
        return res.status(400).json({
          success: false,
          code: 'NO_OPENAI_API_KEY',
          message: 'No OpenAI API Key found. Please enter your API key from OpenAI (https://platform.openai.com/api-keys) and save settings.',
        });
      }
      const testRes = await aiService.testOpenAiApiKey(key, openaiModel || 'gpt-4o-mini');
      return res.json(testRes);
    } else {
      // Gemini
      let key = apiKey;
      if (!key) {
        key = await aiService.getGeminiApiKey();
      }
      if (!key) {
        return res.status(400).json({
          success: false,
          code: 'NO_API_KEY',
          message: 'No Google Gemini API Key found. Please paste your API key from Google AI Studio (https://aistudio.google.com) and save settings.',
        });
      }
      const testRes = await aiService.testApiKey(key, model || 'gemini-1.5-flash');
      return res.json(testRes);
    }
  } catch (err) {
    console.error('AI Config Test Failed:', err);
    return res.status(400).json({
      success: false,
      message: err.message || 'Verification failed. Please check your AI API Key.',
    });
  }
};

const WHATSAPP_TEMPLATES_KEY = 'whatsapp_status_templates';

const DEFAULT_WHATSAPP_TEMPLATES = {
  new_lead: `Hello {customerName}! 👋✨\n\nThank you for connecting with *{appName}*! 🏛️\nWe noted your inquiry for *{requirement}* and would love to help you choose the right tiles, sanitaryware, and finishes.\n\n📍 Visit our showroom or call us to book a design consultation.\n📞 Showroom Helpline: {storePhone}\n\nHave a great day!`,

  today_followup: `Hello {customerName}! 📅✨\n\nThis is a friendly follow-up from *{appName}* regarding your requirement for *{requirement}* ({quoteValue}).\n\nWe had scheduled a check-in today ({nextFollowUp}). Please let us know a convenient time to speak or visit our showroom to finalize your selection.\n\n📞 Showroom Helpline: {storePhone}`,

  overdue_followup: `Hello {customerName}! 👋\n\nWe tried checking in from *{appName}* regarding your *{requirement}* requirement ({quoteValue}).\n\nWhenever you are ready to proceed with your project, our design & sales team is here to assist with latest stock availability and best pricing.\n\n📞 Reach us anytime: {storePhone}`,

  followup: `Hello {customerName}! 👋✨\n\nThank you for visiting *{appName}*! 🏛️\nWe were delighted to present our premium Vitrified Tiles, Italian Marble finishes, and Luxury Sanitaryware for your project.\n\nRegarding your requirement for *{requirement}* ({quoteValue}),\nour design team is ready to help you finalize the ideal tile layout & shade.\n\n📍 Visit our showroom or call us for sample delivery.\n📞 Showroom Helpline: {storePhone}\n\nHave a great day!`,

  quotation: `Hello {customerName}! 📄✨\n\nHere is your official quotation summary from *{appName}*:\n\n💰 *Quotation Value*: *{quoteValue}*\n📦 *Products*: {requirement}\n\nWe guarantee top-grade A-class quality, anti-skid vitrified tiles, and factory-direct pricing for your home!\n\nFeel free to visit our showroom for a live 3D tile layout preview or call us to confirm your delivery.\n\n📞 Showroom Helpline: {storePhone}`,

  negotiation: `Hello {customerName}! 🤝💎\n\nGreat news from *{appName}*!\nFollowing our price discussion for *{requirement}*, our management has approved a *special promotional discount* on your quote ({quoteValue})!\n\n✨ *Exclusive Perk*: Free complimentary tile spacers & grout levellers included with your booking today!\n\nThis special pricing is locked for your order. Let's confirm your delivery slot to reserve your tile batch.\n\n📞 Showroom Manager: {storePhone}`,

  future_requirement: `Hello {customerName}! 🏗️✨\n\nWarm greetings from *{appName}*!\nWe have noted your upcoming requirement for *{requirement}* (next check-in: {nextFollowUp}).\n\nWhenever your site reaches the flooring & tiling stage, reach out to us for fresh collections, shade samples, and priority pricing.\n\n📞 Showroom Helpline: {storePhone}`,

  order_confirmed: `🎉 *ORDER CONFIRMED!* 🎉\n\nDear {customerName},\n\nThank you for choosing *{appName}* for your dream project! 🏆✨\n\nYour order for *{requirement}* ({quoteValue}) has been successfully booked!\n\n🚛 *Dispatch & Delivery*: Our warehouse team is packing your tile boxes & sanitary fittings for safe delivery to your site.\n\nShould you need any tile adhesive guidelines or mason advice, feel free to reach us.\n\nWarm regards,\n*{appName}* Team\n📞 Helpline: {storePhone}`,

  lost: `Hello {customerName}! 🌸\n\nGreetings from *{appName}*!\nWe noticed your project requirement was on hold. We would love to serve you for any upcoming tile, sanitary, or waterproofing needs!\n\n✨ As a valued visitor, enjoy a *Special 5% Discount* on any future showroom purchase or home renovation.\n\nVisit us anytime or reach us at 📞 {storePhone}.\nHave a wonderful day!`,
};

const ALLOWED_WA_KEYS = Object.keys(DEFAULT_WHATSAPP_TEMPLATES);

exports.getWhatsAppTemplates = async (req, res) => {
  try {
    const doc = await SystemSetting.findOne({ key: WHATSAPP_TEMPLATES_KEY }).lean();
    const merged = { ...DEFAULT_WHATSAPP_TEMPLATES, ...(doc?.value && typeof doc.value === 'object' ? doc.value : {}) };
    res.json({ success: true, data: merged });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Could not load WhatsApp templates.' });
  }
};

exports.updateWhatsAppTemplates = async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body.templates || req.body) : null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ success: false, message: 'Templates must be an object.' });
    }
    const doc = await SystemSetting.findOne({ key: WHATSAPP_TEMPLATES_KEY }).lean();
    const next = { ...DEFAULT_WHATSAPP_TEMPLATES, ...(doc?.value && typeof doc.value === 'object' ? doc.value : {}) };
    for (const key of ALLOWED_WA_KEYS) {
      if (body[key] !== undefined) {
        if (typeof body[key] !== 'string' || body[key].length > 2500) {
          return res.status(400).json({ success: false, message: `Template "${key}" must be 2500 characters or fewer.` });
        }
        next[key] = body[key];
      }
    }
    await SystemSetting.updateOne({ key: WHATSAPP_TEMPLATES_KEY }, { $set: { value: next } }, { upsert: true });
    res.json({ success: true, data: next });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Could not save WhatsApp templates.' });
  }
};

/* ---------------------------------------------------------------- Performance / Resource Profile */
const fs = require('fs');
const os = require('os');
const path = require('path');

const getResourceProfileFile = () => {
  const dir = process.env.APPDATA
    ? path.join(process.env.APPDATA, 'vasantham-crm-desktop')
    : path.join(os.homedir(), 'vasantham-crm-desktop');
  return path.join(dir, 'resource-profile.json');
};

exports.getResourceProfile = async (req, res) => {
  try {
    const file = getResourceProfileFile();
    let savedMode = 'auto';
    let source = process.env.VASANTHAM_RESOURCE_SOURCE || 'auto';
    if (fs.existsSync(file)) {
      try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (['auto', 'standard', 'lite'].includes(raw?.mode)) {
          savedMode = raw.mode;
          if (raw.source) source = raw.source;
        }
      } catch (e) {}
    }
    const totalMemGB = Number((os.totalmem() / 1024 ** 3).toFixed(1));
    const cpuCores = (os.cpus() || []).length || 1;
    const activeMode = process.env.VASANTHAM_LOW_END === '1' ? 'lite' : 'standard';
    res.json({
      success: true,
      data: {
        activeMode,
        savedMode,
        source,
        totalMemGB,
        cpuCores,
        hardwareLowEnd: totalMemGB <= 4.5 || cpuCores <= 2,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Could not read performance mode.' });
  }
};

exports.updateResourceProfile = async (req, res) => {
  try {
    const mode = String(req.body?.mode || '').trim().toLowerCase();
    if (!['auto', 'standard', 'lite'].includes(mode)) {
      return res.status(400).json({ success: false, message: 'Mode must be auto, standard, or lite.' });
    }
    const file = getResourceProfileFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ mode, source: 'settings', updatedAt: new Date().toISOString() }, null, 2), 'utf8');
    res.json({
      success: true,
      message: mode === 'lite'
        ? 'Low-Resource (Lite) Mode saved. Animations are turned off now; restart the desktop app to apply memory & database limits.'
        : mode === 'standard'
          ? 'Standard Mode saved. Restart the desktop app to apply full memory & cache settings.'
          : 'Auto Mode saved. Restart the desktop app to auto-tune for this PC.',
      data: { savedMode: mode, source: 'settings' },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Could not save performance mode.' });
  }
};

