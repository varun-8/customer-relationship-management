#!/usr/bin/env node
/**
 * Add or remove DEMO customer records. Safe on a live database: it only ever ADDS records tagged
 * data.sampleData = true, and "remove" deletes only those. (Do NOT use "npm --prefix backend run seed:samples"
 * for this: that older script deletes all users and customers first.)
 *
 *   node scripts/sample-data.js add       add the demo records (does nothing if they already exist)
 *   node scripts/sample-data.js remove    delete the demo records and their lost-sale entries
 *   node scripts/sample-data.js status    show how many demo and real records there are
 *
 * Records go through the real API, so the published form's validation and ID numbering apply.
 * Phone numbers are placeholders (90000000xx) - do not call or message them.
 */
const path = require('path');
const http = require('http');

const backend = (p) => require(path.resolve(__dirname, '../backend', p));
const dep = (name) => backend(`node_modules/${name}`);

dep('dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });
const mongoose = dep('mongoose');
const jwt = dep('jsonwebtoken');

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// [name, location, source, type, stage, requirement, sqft, value, status, entryDaysAgo, followUpInDays|null, note]
const SAMPLES = [
  ['Arun Prakash', 'Anna Nagar, Madurai', 'Walk-in', 'Building Owner', 'Plastering', ['Tiles', 'Adhesive'], 1850, 185000, 'Quotation', 9, 0, 'Liked 800x1600 glossy vitrified; wants site-visit measurement'],
  ['Meena Constructions', 'KK Nagar, Madurai', 'Builder', 'Architect', 'Brickwork', ['Tiles', 'Sanitary', 'Adhesive'], 6400, 720000, 'Negotiation', 14, -3, 'Asking bulk rate for 3 villas; owner to approve discount'],
  ['Selvam Mason', 'Melur Town', 'Contractor', 'Mason', 'Painting', ['Adhesive', 'Clipping'], 900, 42000, 'Order Confirmed', 11, null, '40 bags tile adhesive booked'],
  ['Dr. Priya Raman', 'SS Colony, Madurai', 'Referral', 'Building Owner', 'Building Completion', ['Sanitary'], 700, 265000, 'Order Confirmed', 8, null, 'Premium wall-hung closets and rain shower set'],
  ['Karthika Homes', 'Thirunagar', 'Engineer', 'Architect', 'Foundation', ['Tiles', 'Sanitary'], 4200, 0, 'Newly Contacted', 2, 2, 'Engineer shared floor plan; visit planned'],
  ['Muthu Kumar', 'Sellur', 'Walk-in', 'Building Owner', 'Plastering', ['Tiles'], 1100, 96000, 'Follow-up', 12, -1, 'Comparing wood-finish planks for hall'],
  ['Fathima Begum', 'Goripalayam', 'Existing Customer', 'Building Owner', 'Painting', ['Tiles', 'Sanitary'], 1400, 158000, 'Quotation', 6, 1, 'Second floor extension; wants matching bathroom set'],
  ['Rajan & Sons', 'Othakadai', 'Contractor', 'Mason', 'Brickwork', ['Clipping', 'Adhesive'], 500, 18500, 'Walk-in', 1, 5, 'Enquired about levelling clips'],
  ['Vignesh Interiors', 'Chokkikulam', 'Engineer', 'Architect', 'Plastering', ['Tiles', 'Sanitary', 'Adhesive'], 5200, 540000, 'Negotiation', 13, 0, 'Client meeting today to finalise Italian-look slabs'],
  ['Lakshmi Narayanan', 'Villapuram', 'Referral', 'Building Owner', 'Foundation', ['Tiles'], 2600, 0, 'Future Requirement', 10, 30, 'Flooring needed after about two months'],
  ['Suresh Babu', 'Pasumalai', 'Walk-in', 'Building Owner', 'Painting', ['Sanitary'], 450, 87000, 'Lost', 7, null, 'Bought from another dealer on price'],
  ['Anbu Associates', 'Bypass Road, Madurai', 'Builder', 'Architect', 'Plastering', ['Tiles', 'Adhesive'], 8800, 990000, 'Quotation', 4, -2, 'Apartment lobby and corridors; revised quote sent'],
];

const toPayload = (row, index, salesperson) => {
  const [name, location, leadSource, customerType, houseStage, requirement, sqft, value, status, ago, followIn, note] = row;
  const quoted = value > 0 && !['Newly Contacted', 'Walk-in', 'Future Requirement'].includes(status);
  return {
    sampleData: true,
    entryDate: day(-ago),
    customerName: `${name} (Sample)`,
    phone: `90000000${String(index + 1).padStart(2, '0')}`,
    location,
    leadSource,
    salesperson,
    customerType,
    houseStage,
    requirement,
    approxQuantity: sqft,
    tileBudget: value || undefined,
    sanitaryRequirement: requirement.includes('Sanitary') ? 'Yes' : 'No',
    adhesiveRequirement: requirement.includes('Adhesive') ? 'Yes' : 'No',
    quotationValue: quoted ? value : undefined,
    quotationDate: quoted ? day(-Math.max(0, ago - 1)) : undefined,
    status,
    orderValue: status === 'Order Confirmed' ? value : undefined,
    nextFollowUp: followIn === null ? undefined : day(followIn),
    lastReason: note,
    crossSell: requirement.includes('Tiles') ? ['Grout & Epoxy', 'Tile Spacers & Levellers'] : ['Bath Fittings & Faucets'],
  };
};

async function main() {
  const command = process.argv[2] || 'status';
  if (!['add', 'remove', 'status'].includes(command)) {
    console.log('Usage: node scripts/sample-data.js add | remove | status');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vasantham_crm', { serverSelectionTimeoutMS: 5000 });
  const Customer = backend('src/models/Customer');
  const LostSale = backend('src/models/LostSale');
  const User = backend('src/models/User');
  const sampleFilter = { 'data.sampleData': true };

  const report = async (label) => {
    const sample = await Customer.countDocuments(sampleFilter);
    const total = await Customer.countDocuments();
    console.log(`${label}: ${sample} sample + ${total - sample} other = ${total} customers`);
  };

  if (command === 'status') {
    await report('Now');
  } else if (command === 'remove') {
    const docs = await Customer.find(sampleFilter).select('customerId _id').lean();
    const lost = await LostSale.deleteMany({ $or: [{ customerRef: { $in: docs.map((d) => d._id) } }, { customerId: { $in: docs.map((d) => d.customerId) } }] });
    const gone = await Customer.deleteMany(sampleFilter);
    console.log(`Removed ${gone.deletedCount} sample customers and ${lost.deletedCount} sample lost-sale entries.`);
    await report('Now');
  } else {
    if (await Customer.countDocuments(sampleFilter)) {
      await report('Sample records already present, nothing added');
    } else {
      await report('Before');
      const users = await User.find({ active: { $ne: false } }).select('name role passwordVersion').lean();
      const owner = users.find((u) => u.role === 'owner') || users[0];
      const staff = users.filter((u) => !['owner', 'admin', 'superadmin'].includes(u.role));
      const salespeople = (staff.length ? staff : users).map((u) => u.name);
      const { getJwtSecret } = backend('src/utils/secrets');
      const token = owner ? jwt.sign({ id: owner._id, pv: owner.passwordVersion || 0 }, getJwtSecret(), { expiresIn: '5m' }) : '';

      const server = http.createServer(backend('src/app'));
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      const url = `http://127.0.0.1:${server.address().port}/api/customers`;
      const log = console.log;
      let added = 0;
      for (let i = 0; i < SAMPLES.length; i += 1) {
        console.log = () => {}; // silence per-request logging from the API
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ data: toPayload(SAMPLES[i], i, salespeople[i % salespeople.length]) }),
        });
        const json = await res.json().catch(() => ({}));
        console.log = log;
        if (res.ok && json.success) {
          added += 1;
          console.log(`  + ${json.data.customerId}  ${SAMPLES[i][0]}  [${SAMPLES[i][8]}]`);
        } else {
          console.log(`  ! ${SAMPLES[i][0]} was rejected: ${json.message || res.status}`);
        }
      }
      server.close();
      console.log(`Added ${added} of ${SAMPLES.length} sample records (salesperson: ${salespeople.join(', ')}).`);
      await report('After');
    }
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
