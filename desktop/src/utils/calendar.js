// Use the showroom PC's calendar day, including before 05:30 in India.
export const localDay = (date = new Date()) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
