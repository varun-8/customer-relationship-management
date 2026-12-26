const Branding = require('../models/Branding');
const { sendServerError } = require('../utils/httpError');

// @desc Get current branding config
// @route GET /api/branding
const getBranding = async (req, res) => {
  try {
    let branding = await Branding.findOne();
    if (!branding) {
      branding = await Branding.create({
        appName: 'BuildCRM',
        appShortName: 'BuildCRM',
        tagline: 'Tiles & Sanitary Wares CRM',
        logoType: 'icon',
        logoIcon: 'Box',
        logoImage: '',
        primaryColor: '#2563EB',
      });
    }
    res.json({ success: true, data: branding });
  } catch (error) {
    return sendServerError(res, error, 'brandingController', 'Failed to load or update branding settings.');
  }
};

// @desc Update branding config
// @route PUT /api/branding
const updateBranding = async (req, res) => {
  try {
    const { appName, appShortName, tagline, logoType, logoIcon, logoImage, primaryColor, address, phone, gstin } = req.body;

    const refuse = (message) => res.status(400).json({ success: false, message });
    const isText = (v, max) => typeof v === 'string' && v.length <= max;
    if (appName !== undefined && (!isText(appName, 60) || !appName.trim())) return refuse('Enter a showroom name of up to 60 characters.');
    if (appShortName !== undefined && (!isText(appShortName, 30) || !appShortName.trim())) return refuse('Enter a short name of up to 30 characters.');
    if (tagline !== undefined && !isText(tagline, 100)) return refuse('The tagline can have up to 100 characters.');
    if (address !== undefined && !isText(address, 200)) return refuse('The address can have up to 200 characters.');
    if (phone !== undefined && !isText(phone, 40)) return refuse('The phone number can have up to 40 characters.');
    if (gstin !== undefined && !isText(gstin, 40)) return refuse('The tax number can have up to 40 characters.');
    if (logoType !== undefined && !['icon', 'image'].includes(logoType)) return refuse('The logo type must be "icon" or "image".');
    if (logoIcon !== undefined && !(typeof logoIcon === 'string' && /^[A-Za-z0-9]{1,30}$/.test(logoIcon))) return refuse('That logo icon is not valid.');
    if (primaryColor !== undefined && !(typeof primaryColor === 'string' && /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(primaryColor))) return refuse('Choose the colour as a hex code such as #2563EB.');
    if (logoImage !== undefined && logoImage !== '') {
      const picture = typeof logoImage === 'string' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(logoImage);
      const link = typeof logoImage === 'string' && /^(https?:\/\/|\/)[^\s"'<>]{1,500}$/.test(logoImage);
      if (!(picture || link)) return refuse('The logo must be a picture (PNG, JPG, GIF, WebP or SVG).');
      if (logoImage.length > 3 * 1024 * 1024) return refuse('The logo picture is too large. Use one under 2 MB.');
    }

    let branding = await Branding.findOne();
    if (!branding) {
      branding = new Branding();
    }

    if (appName !== undefined) branding.appName = appName.trim();
    if (appShortName !== undefined) branding.appShortName = appShortName.trim();
    if (tagline !== undefined) branding.tagline = tagline.trim();
    if (logoType !== undefined) branding.logoType = logoType;
    if (logoIcon !== undefined) branding.logoIcon = logoIcon;
    if (logoImage !== undefined) branding.logoImage = logoImage;
    if (primaryColor !== undefined) branding.primaryColor = primaryColor;
    if (address !== undefined) branding.address = address.trim();
    if (phone !== undefined) branding.phone = phone.trim();
    if (gstin !== undefined) branding.gstin = gstin.trim();
    branding.updatedAt = new Date();

    await branding.save();

    res.json({
      success: true,
      message: 'Branding updated successfully',
      data: branding,
    });
  } catch (error) {
    return sendServerError(res, error, 'brandingController', 'Failed to load or update branding settings.');
  }
};

module.exports = {
  getBranding,
  updateBranding,
};
