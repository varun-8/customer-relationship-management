require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User = require('../models/User');
const Sequence = require('../models/Sequence');
const CustomerForm = require('../models/CustomerForm');
const Customer = require('../models/Customer');
const { DEFAULT_INITIAL_FIELDS } = require('../controllers/formController');

// `demo: true` (npm run seed -- --demo, and the tests) also adds a sample staff login and sample customers.
// A real installation must never get either.
const runSeedingLogic = async ({ demo = false } = {}) => {
  console.log('[Seed] Initializing Vasantham CRM default database records...');

  const adminUsername = (process.env.ADMIN_USERNAME || 'vasantham').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'vasantham@2026';
  const adminEmail = `${adminUsername}@vasantham.com`;

  // 1. Seed / Sync Admin Owner User
  let owner = await User.findOne({
    $or: [
      { email: adminEmail },
      { email: 'owner@vasantham.com' },
      { name: 'Vasantham Admin' },
      { role: 'owner' },
    ],
  });

  if (!owner) {
    owner = await User.create({
      name: 'Vasantham Admin',
      email: adminEmail,
      password: adminPassword,
      role: 'owner',
      phone: '9840123456',
    });
    console.log(`[Seed] Created default Admin account (${owner.email})`);
  } else {
    console.log(`[Seed] Admin account already exists (${owner.email}); its password is left unchanged`);
  }

  let employee = await User.findOne({ email: 'employee@vasantham.com' });
  if (!employee && demo) {
    employee = await User.create({
      name: 'Karthik Raja',
      email: 'employee@vasantham.com',
      password: 'employee123',
      role: 'employee',
      phone: '9840987654',
    });
    console.log(`[Seed] Created DEMO employee account (${employee.email})`);
  }

  // 2. Seed Sequence
  const sequenceExists = await Sequence.findOne({ key: 'customer_id' });
  if (!sequenceExists) {
    const sequence = await Sequence.create({
      key: 'customer_id',
      prefix: 'CUS-',
      currentValue: 0,
      startValue: 1,
      padding: 6,
      step: 1,
      description: 'Main Vasantham Customer Code Sequence',
    });
    console.log(`[Seed] Initialized Sequence ${sequence.prefix}000001`);
  }

  // 3. Seed Published Form & Draft Form
  const publishedFormExists = await CustomerForm.findOne({ status: 'published' });
  if (!publishedFormExists) {
    await CustomerForm.create({
      name: 'Vasantham 23-Field CRM Form',
      version: 1,
      status: 'published',
      fields: DEFAULT_INITIAL_FIELDS,
      createdBy: owner._id,
      publishedBy: owner._id,
      publishedAt: new Date(),
      changelog: 'Official 23-field specification for Vasantham Tiles & Sanitary Wares showroom',
    });

    await CustomerForm.create({
      name: 'Draft Customer Form',
      version: 2,
      status: 'draft',
      fields: DEFAULT_INITIAL_FIELDS,
      createdBy: owner._id,
    });
    console.log(`[Seed] Created 23-field Published CRM Form v1 & Draft v2`);
  }

  // 4. Seed Initial Sample Customers if none exist
  const customerCount = await Customer.countDocuments({});
  if (demo && customerCount === 0) {
    const sampleCustomers = [
      {
        customerId: 'CUS-000001',
        formVersion: 1,
        data: {
          entryDate: '2026-08-15',
          customerName: 'Sivaraman & Co (Siva Builders)',
          phone: '9876543210',
          location: 'Madurai Bye-pass Road',
          leadSource: 'Walk-in',
          salesperson: 'Karthik Raja',
          customerType: 'Building Owner',
          houseStage: 'Plastering',
          requirement: ['Tiles', 'Sanitary', 'Adhesive'],
          approxQuantity: 3200,
          tileBudget: 180000,
          sanitaryRequirement: 'Yes',
          adhesiveRequirement: 'Yes',
          quotationValue: 245000,
          quotationDate: '2026-08-16',
          status: 'Quotation',
          nextFollowUp: '2026-08-20',
          lastFollowUp: '2026-08-16',
          followUpCount: 2,
          orderValue: 0,
          lastReason: 'Reviewing 4x2 GVT tile catalogue and wall-hung commode models',
          crossSell: ['Grout & Epoxy', 'Tile Spacers & Levellers', 'Waterproofing Chemicals'],
        },
        createdBy: {
          userId: employee._id,
          name: employee.name,
          role: employee.role,
        },
      },
      {
        customerId: 'CUS-000002',
        formVersion: 1,
        data: {
          entryDate: '2026-08-12',
          customerName: 'Er. Murugesan (Sri Sai Builders)',
          phone: '9841234567',
          location: 'KK Nagar, Madurai',
          leadSource: 'Engineer',
          salesperson: 'Senthil Kumar',
          customerType: 'Architect',
          houseStage: 'Brickwork',
          requirement: ['Tiles', 'Sanitary'],
          approxQuantity: 5500,
          tileBudget: 420000,
          sanitaryRequirement: 'Yes',
          adhesiveRequirement: 'Yes',
          quotationValue: 510000,
          quotationDate: '2026-08-14',
          status: 'Negotiation',
          nextFollowUp: '2026-08-19',
          lastFollowUp: '2026-08-15',
          followUpCount: 3,
          orderValue: 0,
          lastReason: 'Requested 5% bulk discount for commercial complex flooring',
          crossSell: ['Waterproofing Chemicals', 'Bath Fittings & Faucets'],
        },
        createdBy: {
          userId: owner._id,
          name: owner.name,
          role: owner.role,
        },
      },
      {
        customerId: 'CUS-000003',
        formVersion: 1,
        data: {
          entryDate: '2026-08-10',
          customerName: 'M. Jayaprakash (Mason Head)',
          phone: '9444112233',
          location: 'Melur Town',
          leadSource: 'Referral',
          salesperson: 'Karthik Raja',
          customerType: 'Mason',
          houseStage: 'Painting',
          requirement: ['Tiles', 'Clipping', 'Adhesive'],
          approxQuantity: 1200,
          tileBudget: 75000,
          sanitaryRequirement: 'No',
          adhesiveRequirement: 'Yes',
          quotationValue: 88000,
          quotationDate: '2026-08-11',
          status: 'Order Confirmed',
          nextFollowUp: '2026-08-25',
          lastFollowUp: '2026-08-14',
          followUpCount: 4,
          orderValue: 88000,
          lastReason: 'Advance paid ₹25,000. Material delivery scheduled for Friday.',
          crossSell: ['Grout & Epoxy', 'Tile Spacers & Levellers'],
        },
        createdBy: {
          userId: employee._id,
          name: employee.name,
          role: employee.role,
        },
      },
      {
        customerId: 'CUS-000004',
        formVersion: 1,
        data: {
          entryDate: '2026-08-17',
          customerName: 'Dr. Anitha Meenakshi',
          phone: '9840556677',
          location: 'Anna Nagar West',
          leadSource: 'Walk-in',
          salesperson: 'Priya Dharshini',
          customerType: 'Building Owner',
          houseStage: 'Foundation',
          requirement: ['Tiles', 'Sanitary'],
          approxQuantity: 2800,
          tileBudget: 250000,
          sanitaryRequirement: 'Yes',
          adhesiveRequirement: 'No',
          quotationValue: 0,
          quotationDate: null,
          status: 'Newly Contacted',
          nextFollowUp: '2026-08-22',
          lastFollowUp: '2026-08-17',
          followUpCount: 1,
          orderValue: 0,
          lastReason: 'Initial showroom visit, exploring Italian marble finish tile collections',
          crossSell: ['Mirror Cabinets & Vanity', 'Bath Fittings & Faucets'],
        },
        createdBy: {
          userId: employee._id,
          name: employee.name,
          role: employee.role,
        },
      },
    ];
    await Customer.insertMany(sampleCustomers);
    console.log(`[Seed] Inserted ${sampleCustomers.length} showroom demo customers.`);
  }

  console.log('[Seed] Database initialization complete ✨');
};

const autoSeedIfEmpty = async () => {
  try {
    if (mongoose.connection.readyState !== 1) {
      console.log('[Auto-Seed] Database connection not ready yet. Auto-seed deferred.');
      return;
    }
    const userCount = await User.countDocuments({});
    if (userCount === 0) {
      console.log('[Auto-Seed] Empty database detected. Auto-seeding initial defaults...');
      await runSeedingLogic();
    }
  } catch (err) {
    console.warn('[Auto-Seed Warning] Error checking database state:', err.message);
  }
};

const seedData = async () => {
  try {
    console.log('[Seed] Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    await runSeedingLogic({ demo: process.argv.includes('--demo') });
    process.exit(0);
  } catch (error) {
    console.error('[Seed Error]:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  seedData();
}

module.exports = {
  autoSeedIfEmpty,
  seedData,
};
