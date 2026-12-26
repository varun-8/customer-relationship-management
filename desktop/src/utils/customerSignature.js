/**
 * Builds a compact O(n) change signature for customer list responses so silent
 * polls/SSE echoes avoid expensive full-payload JSON.stringify allocations.
 */
export function buildCustomerListSignature(rows, pagination, summary) {
  const list = Array.isArray(rows) ? rows : [];
  let rowSig = `${list.length}`;
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i];
    if (!c) continue;
    const d = c.data instanceof Map ? null : (c.data || {});
    const st = c.data instanceof Map ? c.data.get('status') : d.status;
    const qv = c.data instanceof Map ? c.data.get('quotationValue') : d.quotationValue;
    rowSig += `|${c._id || c.customerId || i}:${c.updatedAt || ''}:${st || ''}:${qv ?? ''}`;
  }
  const pg = pagination
    ? `${pagination.total ?? 0}:${pagination.page ?? 1}:${pagination.limit ?? 10}:${pagination.pages ?? 1}`
    : '';
  const sm = summary
    ? `${summary.total ?? 0}:${summary.buildingOwnersCount ?? 0}:${summary.totalQuotationsValue ?? 0}:${summary.activeFollowupsCount ?? 0}:${summary.confirmedOrdersCount ?? 0}`
    : '';
  return `${rowSig}#${pg}#${sm}`;
}
