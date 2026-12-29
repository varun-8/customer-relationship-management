const { normalizeStaff, isSameStaff } = require('./staff');

const team = (row) => ['showroom team', 'all'].includes(normalizeStaff(row.staffName));
const key = (date, name) => date + '|' + normalizeStaff(name);

// An explicit team sheet supersedes individual sheets on its date for the team view.
// A personal view never reads a team override. Preserve intentional zeroes.
function shiftScope(records, staff) {
  const people = new Map();
  const teams = new Map();
  for (const row of records) {
    if (staff && staff !== 'all' && !isSameStaff(staff, row.staffName)) continue;
    const map = team(row) ? teams : people;
    const id = team(row) ? row.dateString : key(row.dateString, row.staffName);
    const prev = map.get(id);
    if (!prev || new Date(row.updatedAt || 0) >= new Date(prev.updatedAt || 0)) map.set(id, row);
  }
  return {
    sheets: [...teams.values(), ...[...people.values()].filter(r => !teams.has(r.dateString))],
    covers: (day, person) => teams.has(day) || people.has(key(day, person)),
    teamDay: (day) => teams.has(day),
  };
}
module.exports = { shiftScope };
