import { Alert } from 'react-native';
import { openWhatsAppChat } from '../utils/contact';

export function useWhatsAppSender({ branding, currentProfile, setWhatsAppModalCustomer }) {
const openWhatsApp = (phoneOrCustomer, customerName = '', requirement = '', extraInfo = {}) => {
    if (typeof phoneOrCustomer === 'object' && phoneOrCustomer !== null) {
      setWhatsAppModalCustomer(phoneOrCustomer);
      return;
    }

    let phone = '';
    let name = '';
    let req = '';
    let customerId = '';
    let approxQuantity = '';
    let quotationValue = '';
    let tileBudget = '';
    let sanitaryRequirement = '';
    let adhesiveRequirement = '';
    let salesperson = '';
    let nextFollowUp = '';
    let status = '';

    if (typeof phoneOrCustomer === 'object' && phoneOrCustomer !== null) {
      const c = phoneOrCustomer;
      const d = c.data instanceof Map ? Object.fromEntries(c.data) : (c.data || c);
      phone = d.phone || c.phone || '';
      name = d.customerName || c.customerName || '';
      customerId = d.customerId || c.customerId || '';
      req = d.requirement || c.requirement || '';
      approxQuantity = d.approxQuantity || c.approxQuantity || '';
      quotationValue = d.quotationValue || c.quotationValue || '';
      tileBudget = d.tileBudget || c.tileBudget || '';
      sanitaryRequirement = d.sanitaryRequirement || c.sanitaryRequirement || '';
      adhesiveRequirement = d.adhesiveRequirement || c.adhesiveRequirement || '';
      salesperson = d.salesperson || c.salesperson || currentProfile?.name || '';
      nextFollowUp = d.nextFollowUp || c.nextFollowUp || '';
      status = d.status || c.status || '';
    } else {
      phone = phoneOrCustomer || '';
      name = customerName || '';
      req = requirement || '';
      if (typeof extraInfo === 'object' && extraInfo !== null) {
        customerId = extraInfo.customerId || '';
        approxQuantity = extraInfo.approxQuantity || '';
        quotationValue = extraInfo.quotationValue || '';
        tileBudget = extraInfo.tileBudget || '';
        sanitaryRequirement = extraInfo.sanitaryRequirement || '';
        adhesiveRequirement = extraInfo.adhesiveRequirement || '';
        salesperson = extraInfo.salesperson || currentProfile?.name || '';
        nextFollowUp = extraInfo.nextFollowUp || '';
        status = extraInfo.status || '';
      }
    }

    if (!phone) {
      Alert.alert('No Phone Number', 'This customer record does not have a phone number.');
      return;
    }

    const brandName = branding.appName || branding.appShortName || 'BuildCRM Showroom';
    const brandTagline = branding.tagline || 'Excellence in Tiles & Sanitary Solutions';

    // Construct professional, structured showroom business message
    const lines = [
      `🏛️ *${brandName}*`,
      `✨ _${brandTagline}_`,
      '',
      `Dear *${name || 'Valued Customer'}*${customerId ? ` (Ref: #${customerId})` : ''},`,
      '',
      `Thank you for connecting with *${brandName}*! Here is the summary of your project & inquiry details:`,
      '',
    ];

    if (req) {
      lines.push(`📌 *Tile Requirements:* ${req}${approxQuantity ? ` (${approxQuantity} sq.ft)` : ''}`);
    }
    if (sanitaryRequirement) {
      lines.push(`🚿 *Sanitary Ware:* ${sanitaryRequirement}`);
    }
    if (adhesiveRequirement) {
      lines.push(`🧱 *Adhesives & Grouts:* ${adhesiveRequirement}`);
    }
    if (quotationValue && Number(quotationValue) > 0) {
      lines.push(`💰 *Quotation Shared:* ₹${Number(quotationValue).toLocaleString('en-IN')}`);
    } else if (tileBudget && Number(tileBudget) > 0) {
      lines.push(`💵 *Estimated Budget:* ₹${Number(tileBudget).toLocaleString('en-IN')}`);
    }
    if (status) {
      lines.push(`🏷️ *Current Stage:* ${status}`);
    }
    if (nextFollowUp) {
      lines.push(`📅 *Next Follow-up / Appointment:* ${nextFollowUp}`);
    }
    if (salesperson) {
      lines.push(`👨‍💼 *Dedicated Sales Representative:* ${salesperson}`);
    }

    lines.push('');
    lines.push(`We invite you to experience our live showroom displays and premium mockups.`);
    lines.push(`Please feel free to reply directly here for samples, catalogue links, or pricing inquiries.`);
    lines.push('');
    lines.push(`Warm regards,`);
    lines.push(`*${brandName} Team*`);

    const textMsg = lines.join('\n');
    openWhatsAppChat(phone, textMsg);
  };

  return { openWhatsApp };
}
