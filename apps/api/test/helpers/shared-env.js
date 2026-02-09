const NodeEnvironment = require('jest-environment-node').TestEnvironment;
const fs = require('fs');
const path = require('path');

const STATE_FILE = path.join(__dirname, '.test-state.json');

// Module-level singleton for the NestJS app instance.
// This IS shared across environments because it lives in the
// outer Node.js require cache (not in the VM sandbox).
const shared = { app: null };

// Clean up stale state file from previous runs (once per process)
let initialized = false;

class SharedEnvironment extends NodeEnvironment {
  async setup() {
    await super.setup();
    if (!initialized) {
      initialized = true;
      try { fs.unlinkSync(STATE_FILE); } catch {}
    }
    this.global.__shared = shared;
  }
}

module.exports = SharedEnvironment;
