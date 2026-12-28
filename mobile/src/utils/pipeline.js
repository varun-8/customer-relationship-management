// Match the executive dashboard's open deals and estimate fallback order.
export function openPipeline(customers) {
  let count = 0;
  let value = 0;
  for (const customer of customers) {
    const d = customer.data instanceof Map ? Object.fromEntries(customer.data) : customer.data || customer;
    const stage = String(d.status || customer.status || '').trim().toLowerCase();
    if (customer.status === 'archived' || ['archived', 'order confirmed', 'won', 'won - closed', 'confirmed', 'lost', 'lost sale', 'sale lost'].includes(stage)) continue;
    count += 1;
    value += Number(d.quotationValue) || Number(d.orderValue) || Number(d.tileBudget) || 0;
  }
  return { count, value };
}
