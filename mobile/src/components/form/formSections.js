// Look of each step of the customer form, shared by the stepper, the form and the detail tables
export const SECTION_LOOK = {
  contact: { accent: 'teal', icon: 'person', heading: 'Contact details', hint: 'Who is the customer?' },
  requirements: { accent: 'teal', icon: 'cube', heading: 'Project requirements', hint: 'What do they need for the site?' },
  quotation: { accent: 'teal', icon: 'receipt', heading: 'Quotation and status', hint: 'Value, stage and add-on products' },
  followup: { accent: 'teal', icon: 'calendar', heading: 'Follow-up plan', hint: 'When to contact them again' },
};

// Icon shown beside each field label; custom fields fall back to an icon for their type
const BY_NAME = {
  customerId: 'barcode-outline', entryDate: 'calendar-outline', customerName: 'person-outline', phone: 'call-outline',
  mobilePhone: 'call-outline', location: 'location-outline', leadSource: 'megaphone-outline', salesperson: 'briefcase-outline',
  customerType: 'people-outline', houseStage: 'home-outline', requirement: 'grid-outline', approxQuantity: 'resize-outline',
  tileBudget: 'wallet-outline', sanitaryRequirement: 'water-outline', adhesiveRequirement: 'color-fill-outline',
  quotationValue: 'cash-outline', quotationDate: 'calendar-outline', status: 'flag-outline', orderValue: 'bag-check-outline',
  crossSell: 'pricetags-outline', nextFollowUp: 'alarm-outline', lastFollowUp: 'time-outline', followUpCount: 'repeat-outline',
  lastReason: 'chatbox-ellipses-outline',
};
const BY_TYPE = { date: 'calendar-outline', phone: 'call-outline', email: 'mail-outline', currency: 'cash-outline', number: 'calculator-outline', select: 'list-outline', multiselect: 'checkbox-outline', radio: 'radio-button-on-outline', textarea: 'document-text-outline', checkbox: 'checkbox-outline' };

export const fieldIconName = (name, type) => BY_NAME[name] || BY_TYPE[type] || 'create-outline';

export const hasValue = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== '');
