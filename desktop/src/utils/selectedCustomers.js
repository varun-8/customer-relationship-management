// The table holds only one page. Fetch each selected record with current permissions,
// in small batches, and fail the whole export rather than silently omitting a row.
export async function loadSelection(ids, fetchCustomer) {
  const keys = [...ids];
  const records = [];
  for (let i = 0; i < keys.length; i += 4) {
    const batch = await Promise.all(keys.slice(i, i + 4).map(async (id) => {
      const result = await fetchCustomer(id);
      if (!result?.success || result.data?._id !== id) {
        throw new Error('A selected customer is unavailable. Refresh your selection and try again.');
      }
      return result.data;
    }));
    records.push(...batch);
  }
  return records;
}

export function togglePage(selection, rows) {
  const next = new Set(selection);
  const remove = rows.every(({ _id }) => next.has(_id));
  for (const { _id } of rows) {
    if (remove) next.delete(_id);
    else next.add(_id);
  }
  return next;
}
