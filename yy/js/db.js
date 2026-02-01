// ===== ProxyWarp Database (IndexedDB) =====

const DB_NAME = 'ProxyWarpDB';
const DB_VERSION = 1;

class Database {
    constructor() {
        this.db = null;
        this.ready = this.init();
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                resolve(this.db);
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;

                // Users store
                if (!db.objectStoreNames.contains('users')) {
                    const usersStore = db.createObjectStore('users', { keyPath: 'id', autoIncrement: true });
                    usersStore.createIndex('email', 'email', { unique: true });
                }

                // Sessions store
                if (!db.objectStoreNames.contains('sessions')) {
                    const sessionsStore = db.createObjectStore('sessions', { keyPath: 'token' });
                    sessionsStore.createIndex('userId', 'userId', { unique: false });
                }

                // Proxies store
                if (!db.objectStoreNames.contains('proxies')) {
                    const proxiesStore = db.createObjectStore('proxies', { keyPath: 'id', autoIncrement: true });
                    proxiesStore.createIndex('userId', 'userId', { unique: false });
                    proxiesStore.createIndex('status', 'status', { unique: false });
                }

                // Usage store
                if (!db.objectStoreNames.contains('usage')) {
                    const usageStore = db.createObjectStore('usage', { keyPath: 'id', autoIncrement: true });
                    usageStore.createIndex('userId', 'userId', { unique: false });
                    usageStore.createIndex('date', 'date', { unique: false });
                }

                // Transactions store
                if (!db.objectStoreNames.contains('transactions')) {
                    const transactionsStore = db.createObjectStore('transactions', { keyPath: 'id', autoIncrement: true });
                    transactionsStore.createIndex('userId', 'userId', { unique: false });
                }

                // IP History store
                if (!db.objectStoreNames.contains('ipHistory')) {
                    const ipStore = db.createObjectStore('ipHistory', { keyPath: 'ip' });
                    ipStore.createIndex('status', 'status', { unique: false });
                }
            };
        });
    }

    async getStore(storeName, mode = 'readonly') {
        await this.ready;
        const transaction = this.db.transaction(storeName, mode);
        return transaction.objectStore(storeName);
    }

    // Generic CRUD operations
    async add(storeName, data) {
        const store = await this.getStore(storeName, 'readwrite');
        return new Promise((resolve, reject) => {
            const request = store.add(data);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async get(storeName, key) {
        const store = await this.getStore(storeName);
        return new Promise((resolve, reject) => {
            const request = store.get(key);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getByIndex(storeName, indexName, value) {
        const store = await this.getStore(storeName);
        const index = store.index(indexName);
        return new Promise((resolve, reject) => {
            const request = index.get(value);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAllByIndex(storeName, indexName, value) {
        const store = await this.getStore(storeName);
        const index = store.index(indexName);
        return new Promise((resolve, reject) => {
            const request = index.getAll(value);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAll(storeName) {
        const store = await this.getStore(storeName);
        return new Promise((resolve, reject) => {
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async update(storeName, data) {
        const store = await this.getStore(storeName, 'readwrite');
        return new Promise((resolve, reject) => {
            const request = store.put(data);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async delete(storeName, key) {
        const store = await this.getStore(storeName, 'readwrite');
        return new Promise((resolve, reject) => {
            const request = store.delete(key);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async clear(storeName) {
        const store = await this.getStore(storeName, 'readwrite');
        return new Promise((resolve, reject) => {
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }
}

// Create global database instance
window.db = new Database();

// Initialize with sample data
async function initializeSampleData() {
    await window.db.ready;

    // Check if already initialized
    const existingUsers = await window.db.getAll('users');
    if (existingUsers.length > 0) return;

    // Sample IP History
    const sampleIPs = [
        { ip: '192.168.1.100', status: 'clean', firstSeen: '2024-01-15', usageScore: 15, riskExposure: 0.1, location: 'US - New York', type: 'residential' },
        { ip: '192.168.1.101', status: 'clean', firstSeen: '2024-02-20', usageScore: 8, riskExposure: 0.05, location: 'US - Los Angeles', type: 'residential' },
        { ip: '192.168.1.102', status: 'warm', firstSeen: '2024-01-10', usageScore: 45, riskExposure: 0.35, location: 'JP - Tokyo', type: 'datacenter' },
        { ip: '192.168.1.103', status: 'hot', firstSeen: '2023-12-01', usageScore: 78, riskExposure: 0.7, location: 'KR - Seoul', type: 'mobile' },
        { ip: '192.168.1.104', status: 'clean', firstSeen: '2024-03-01', usageScore: 3, riskExposure: 0.02, location: 'DE - Frankfurt', type: 'residential' },
        { ip: '192.168.1.105', status: 'warm', firstSeen: '2024-01-25', usageScore: 35, riskExposure: 0.25, location: 'UK - London', type: 'datacenter' },
    ];

    for (const ip of sampleIPs) {
        try {
            await window.db.update('ipHistory', ip);
        } catch (e) {
            console.log('IP already exists:', ip.ip);
        }
    }

    console.log('Sample data initialized');
}

// Run initialization
initializeSampleData();
