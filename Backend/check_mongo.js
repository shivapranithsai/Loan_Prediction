const mongoose = require('mongoose');

async function run() {
  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect('mongodb://localhost:27017/tai_db');
    console.log("Connected!");
    
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    console.log("Collections in tai_db:");
    console.log(collections.map(c => c.name));
    
    for (let col of collections) {
      const count = await db.collection(col.name).countDocuments();
      console.log(`- Collection '${col.name}' has ${count} documents.`);
      if (count > 0) {
        const sample = await db.collection(col.name).findOne();
        console.log(`  Sample doc:`, JSON.stringify(sample).slice(0, 200));
      }
    }
    
    // Also list databases
    const adminDb = mongoose.connection.client.db().admin();
    const dbs = await adminDb.listDatabases();
    console.log("All databases:");
    console.log(dbs.databases.map(d => `${d.name} (${d.sizeOnDisk} bytes)`));
    
  } catch (err) {
    console.error("Error:", err);
  } finally {
    await mongoose.disconnect();
  }
}

run();
