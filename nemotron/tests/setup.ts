import path from 'path'
// Isolate test data from the real demo data store.
process.env.CB_DATA_DIR = path.resolve(path.dirname(import.meta.url), '../.test-data')
