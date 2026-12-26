// Empties the saved copy of health data before the project is sent off to be built. The installed app reads Apple Health instead.
const fs = require('fs'), path = require('path');
const blank = { 'cardio.json': { topHr: 0, sessions: [] }, 'recovery.json': { nights: [], days: [] } };
for (const [name, data] of Object.entries(blank)) fs.writeFileSync(path.join(__dirname, '..', 'seed', name), JSON.stringify(data));
console.log('Ready. The saved swims, runs, walks, sleep and heart readings are gone from this folder.');
