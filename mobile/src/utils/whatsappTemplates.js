export const DEFAULT_STATUS_TEMPLATES = {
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

export const STATUS_DISPLAY = {
  new_lead: { label: 'New Lead', color: '#0284C7', bg: '#E0F2FE' },
  today_followup: { label: 'Follow-up Due Today', color: '#2563EB', bg: '#EFF6FF' },
  overdue_followup: { label: 'Overdue Follow-up', color: '#DC2626', bg: '#FEF2F2' },
  followup: { label: 'Scheduled Follow-up', color: '#1D4ED8', bg: '#DBEAFE' },
  quotation: { label: 'Quotation Shared', color: '#0369A1', bg: '#E0F2FE' },
  negotiation: { label: 'Price Negotiation', color: '#B45309', bg: '#FEF3C7' },
  future_requirement: { label: 'Future Requirement', color: '#0F766E', bg: '#F0FDFA' },
  order_confirmed: { label: 'Order Confirmed', color: '#15803D', bg: '#DCFCE7' },
  lost: { label: 'Deal Lost / Win-Back', color: '#991B1B', bg: '#FEE2E2' },
};

const localTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDateDMY = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || 'soon');
};

const unwrapCustomer = (raw = {}) => {
  if (!raw || typeof raw !== 'object') return {};
  const nested = raw.data instanceof Map ? Object.fromEntries(raw.data) : (raw.data && typeof raw.data === 'object' ? raw.data : null);
  return nested ? { ...nested, customerId: raw.customerId || nested.customerId, bucket: raw.bucket || nested.bucket } : raw;
};

export const resolveWhatsAppTemplateKey = (rawCustomer = {}) => {
  const c = unwrapCustomer(rawCustomer);
  const s = String(c.status || c.pipelineStatus || '').trim().toLowerCase();
  const bucket = String(c.bucket || '').toLowerCase();
  const nextFollowUp = /^\d{4}-\d{2}-\d{2}/.test(String(c.nextFollowUp || '')) ? String(c.nextFollowUp).slice(0, 10) : '';
  const today = localTodayStr();

  if (s === 'order confirmed' || s.includes('confirmed') || s === 'won') return 'order_confirmed';
  if (s === 'lost' || s === 'lost sale' || s === 'sale lost' || s.includes('lost')) return 'lost';
  if (s.includes('negotiat')) return 'negotiation';
  if (s.includes('quot')) return 'quotation';
  if (s.includes('future')) return 'future_requirement';

  const isOverdue = bucket === 'overdue' || (nextFollowUp && nextFollowUp < today);
  const isToday = bucket === 'today' || (nextFollowUp && nextFollowUp === today);

  if (isOverdue) return 'overdue_followup';
  if (isToday) return 'today_followup';
  if (s === 'new lead' || s === 'newly contacted' || s === 'requirement collected') return 'new_lead';
  return 'followup';
};

export const renderWhatsAppMessageText = (customerData = {}, branding = {}, templateKeyOverride = null, templatesOverride = null) => {
  const c = unwrapCustomer(customerData);
  const appName = branding?.appName || branding?.appShortName || 'Vasantham Tiles & Sanitary Wares';
  const storePhone = branding?.phone || '9840123456';
  const customerName = c.customerName || 'Valued Customer';
  const status = c.status || c.pipelineStatus || 'Follow-up';

  let requirement = 'Tiles & Sanitary Wares';
  const rawReq = c.requirement || c.requirements;
  if (Array.isArray(rawReq) && rawReq.length > 0) {
    requirement = rawReq.join(', ');
  } else if (typeof rawReq === 'string' && rawReq.trim()) {
    requirement = rawReq.replace(/([a-z])([A-Z])/g, '$1, $2').replace(/,/g, ', ');
  }

  const rawValue = Number(c.quotationValue) || Number(c.orderValue) || Number(c.tileBudget) || 0;
  const formattedValue = rawValue > 0 ? `₹${rawValue.toLocaleString('en-IN')}` : '';

  const templates = { ...DEFAULT_STATUS_TEMPLATES, ...(templatesOverride || {}) };
  const key = templateKeyOverride || resolveWhatsAppTemplateKey(c);
  const rawTemplate = templates[key] || DEFAULT_STATUS_TEMPLATES[key] || DEFAULT_STATUS_TEMPLATES.followup;

  let text = rawTemplate
    .replace(/\{customerName\}/g, customerName)
    .replace(/\{appName\}/g, appName)
    .replace(/\{storePhone\}/g, storePhone)
    .replace(/\{phone\}/g, storePhone)
    .replace(/\{requirement\}/g, requirement)
    .replace(/\{products\}/g, requirement)
    .replace(/\{nextFollowUp\}/g, formatDateDMY(c.nextFollowUp))
    .replace(/\{status\}/g, status)
    .replace(/\{salesperson\}/g, c.salesperson || 'Showroom Team')
    .replace(/\{customerId\}/g, c.customerId || '');

  if (formattedValue) {
    text = text.replace(/\{quoteValue\}/g, formattedValue);
  } else {
    text = text
      .replace(/\s*\(\{quoteValue\}\)/g, '')
      .replace(/\{quoteValue\}/g, 'as discussed');
  }

  return text;
};
