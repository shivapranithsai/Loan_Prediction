const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
try {
  require('dotenv').config();
} catch (_) {}

const app = express();
app.use(cors());
app.use(express.json());
const ML_URL = 'http://127.0.0.1:5001';
const DB_FILE = path.join(__dirname, 'local_applications.json');
console.log('INFO: Running in offline mode with local JSON database.');

// ── Mongoose Application Model ──────────────────────────────
const applicationMongoSchema = new mongoose.Schema({
  _id: { type: String, default: () => crypto.randomUUID() },
  application_id: String,
  selected_bank: String,
  applicant: {
    name: String, aadhar_number: String, pan_number: String,
    date_of_birth: String, gender: String, address: String,
    pincode: String, father_name: String, account_number: String,
    ifsc_code: String, bank_name: String, branch: String,
    monthly_income: String, employer: String, employment_type: String,
    mobile: String, email: String, marital_status: String,
    education: String, civil_score: String, city: String, state: String
  },
  documents: {
    aadhar: { url: String, public_id: String },
    pan: { url: String, public_id: String },
    passbook: { url: String, public_id: String },
    salary_slip: { url: String, public_id: String },
    bank_statement: { url: String, public_id: String }
  },
  extracted_data: mongoose.Schema.Types.Mixed,
  status: { type: String, default: 'submitted' },
  submitted_at: { type: Date, default: Date.now },
  timestamp: { type: Date, default: Date.now }
}, { strict: false });
const ApplicationModel = mongoose.model('Application', applicationMongoSchema);

async function migrateLocalJsonToMongo() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const localData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (localData && localData.length > 0) {
        const mongoCount = await ApplicationModel.countDocuments();
        if (mongoCount === 0) {
          console.log(`🚀 Migrating ${localData.length} records from local JSON to MongoDB...`);
          await ApplicationModel.insertMany(localData);
          console.log("✅ Migration completed successfully!");
        }
      }
    }
  } catch (err) {
    console.error("⚠️ Migration error:", err.message);
  }
}

// ── MongoDB Connection ──────────────────────────────────────
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/tai_db';
let isMongoConnected = false;
mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB');
    isMongoConnected = true;
    migrateLocalJsonToMongo();
  })
  .catch(err => {
    console.log('⚠️  MongoDB not connected (using local JSON):', err.message);
    isMongoConnected = false;
  });

function readLocalDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (err) {}
  return [];
}

function saveLocalDb(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 4));
  } catch (err) {
    console.error(`Error saving local DB: ${err}`);
  }
}
async function dbInsertApplication(record) {
  if (process.env.STORAGE_MODE === 'mongodb' || isMongoConnected) {
    console.log("Using MongoDB for insert.");
    const doc = new ApplicationModel(record);
    const saved = await doc.save();
    return saved._id.toString();
  } else {
    console.log("Using local JSON DB for insert.");
    const apps = readLocalDb();
    if (!record._id) record._id = crypto.randomUUID();
    if (record.timestamp && typeof record.timestamp !== 'string') {
       record.timestamp = new Date(record.timestamp).toISOString();
    }
    apps.push(record);
    saveLocalDb(apps);
    return record._id;
  }
}

async function dbUpdateApplication(appId, updateFields) {
  if (process.env.STORAGE_MODE === 'mongodb' || isMongoConnected) {
    console.log("Using MongoDB for update.");
    let query = {};
    if (mongoose.isValidObjectId(appId)) {
      query._id = appId;
    } else {
      query.$or = [{ _id: appId }, { application_id: appId }];
    }
    const res = await ApplicationModel.updateOne(query, { $set: updateFields });
    return res.matchedCount > 0;
  } else {
    const apps = readLocalDb();
    let updated = false;
    for (let app of apps) {
      if (String(app._id) === String(appId)) {
        for (const [key, val] of Object.entries(updateFields)) {
          if (key.includes('.')) {
            const [parent, child] = key.split('.');
            if (!app[parent]) app[parent] = {};
            app[parent][child] = val;
          } else {
            app[key] = val;
          }
        }
        updated = true;
        break;
      }
    }
    if (updated) saveLocalDb(apps);
    return updated;
  }
}

async function dbGetApplications(queryBank = null) {
  if (process.env.STORAGE_MODE === 'mongodb' || isMongoConnected) {
    console.log("Using MongoDB for getApplications.");
    let query = {};
    if (queryBank) {
      query.selected_bank = new RegExp(queryBank, 'i');
    }
    const results = await ApplicationModel.find(query).sort({ timestamp: -1 }).lean();
    return results;
  } else {
    const results = [];
    const localApps = readLocalDb();
    for (let app of localApps) {
      if (queryBank) {
        if (app.selected_bank && String(app.selected_bank).toLowerCase().includes(queryBank.toLowerCase())) {
          results.push(app);
        }
      } else {
        results.push(app);
      }
    }
    
    const seen = new Set();
    const uniqueResults = [];
    for (const r of results) {
      const rid = String(r._id);
      if (!seen.has(rid)) {
        seen.add(rid);
        uniqueResults.push(r);
      }
    }
    
    uniqueResults.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return uniqueResults;
  }
}

async function dbGetApplication(appId) {
  if (process.env.STORAGE_MODE === 'mongodb' || isMongoConnected) {
    console.log("Using MongoDB for getApplication.");
    let query = {};
    if (mongoose.isValidObjectId(appId)) {
      query._id = appId;
    } else {
      query.$or = [{ _id: appId }, { application_id: appId }];
    }
    const app = await ApplicationModel.findOne(query).lean();
    return app;
  } else {
    const apps = readLocalDb();
    return apps.find(a => String(a._id) === String(appId)) || null;
  }
}


app.get('/health', (req, res) => {
  res.json({ status: 'online', type: 'node_express', ml_service: ML_URL, storage: 'local_json' });
});
app.post('/predict', async (req, res) => {
  try {
    console.log("Relaying prediction request to ML microservice...");
    const mlResponse = await fetch(`${ML_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body)
    });
    const result = await mlResponse.json();
    
    if (!mlResponse.ok) return res.status(mlResponse.status).json(result);
    
    try {
      const record = {
        input: req.body,
        prediction: result,
        status: 'predicted',
        selected_bank: null,
        timestamp: new Date().toISOString()
      };
      const appId = await dbInsertApplication(record);
      result.application_id = appId;
    } catch (err) {
      console.log('DB Error (Prediction not saved):', err);
      result.application_id = null;
    }
    
    res.json(result);
  } catch (err) {
    console.error("Error calling ML service:", err.message);
    res.status(500).json({ error: 'ML service is unreachable. Did you start Python ml_service.py on port 5001?' });
  }
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Node.js/Express API Server running on http://localhost:${PORT}`);
});
