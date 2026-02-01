// ===== ProxyWarp Backend Server =====
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const proxyCheapService = require('./services/proxyCheap');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'proxywarp-secret-key-2024';

// Initialize SQLite Database
const db = new sqlite3.Database(path.join(__dirname, 'proxywarp.db'));

// Promisify database methods
const dbRun = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) reject(err);
            else resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
};

const dbGet = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
};

const dbAll = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
};

// Create tables
db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            plan TEXT DEFAULT 'free',
            plan_expiry INTEGER,
            created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
            last_login INTEGER,
            risk_score REAL DEFAULT 0,
            total_requests INTEGER DEFAULT 0,
            total_data INTEGER DEFAULT 0,
            api_key TEXT,
            settings TEXT DEFAULT '{}'
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token TEXT UNIQUE NOT NULL,
            created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
            expires_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS proxies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            proxy_cheap_id TEXT,
            ip TEXT,
            port INTEGER,
            type TEXT,
            location TEXT,
            status TEXT DEFAULT 'active',
            protocol TEXT,
            username TEXT,
            password TEXT,
            created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
            expires_at INTEGER,
            data_used INTEGER DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL,
            amount REAL NOT NULL,
            currency TEXT DEFAULT 'USD',
            status TEXT DEFAULT 'pending',
            proxy_cheap_order_id TEXT,
            created_at INTEGER DEFAULT (strftime('%s', 'now') * 1000),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

    db.run(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_proxies_user ON proxies(user_id)`);
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..')));

// Auth Middleware
const authenticateToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const session = await dbGet('SELECT * FROM sessions WHERE token = ? AND expires_at > ?', [token, Date.now()]);

        if (!session) {
            return res.status(401).json({ error: 'Session expired' });
        }

        req.user = await dbGet('SELECT * FROM users WHERE id = ?', [decoded.userId]);
        req.token = token;
        next();
    } catch (err) {
        return res.status(403).json({ error: 'Invalid token' });
    }
};

// Helper function to generate API key
const generateApiKey = () => {
    return 'pk_live_' + [...Array(32)].map(() => Math.random().toString(36)[2]).join('');
};

// ===== AUTH ROUTES =====

// Register
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }

        const existingUser = await dbGet('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
        if (existingUser) {
            return res.status(400).json({ error: 'Email already registered' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const apiKey = generateApiKey();

        const result = await dbRun(
            `INSERT INTO users (name, email, password, api_key, last_login) VALUES (?, ?, ?, ?, ?)`,
            [name.trim(), email.toLowerCase().trim(), hashedPassword, apiKey, Date.now()]
        );

        const userId = result.lastID;
        const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
        const expiresAt = Date.now() + (7 * 24 * 60 * 60 * 1000);

        await dbRun('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)', [userId, token, expiresAt]);

        const user = await dbGet('SELECT id, name, email, plan, api_key, created_at FROM users WHERE id = ?', [userId]);

        res.json({ user, token });
    } catch (err) {
        console.error('Register error:', err);
        res.status(500).json({ error: 'Registration failed' });
    }
});

// Login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const user = await dbGet('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // Update last login
        await dbRun('UPDATE users SET last_login = ? WHERE id = ?', [Date.now(), user.id]);

        const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '7d' });
        const expiresAt = Date.now() + (7 * 24 * 60 * 60 * 1000);

        await dbRun('INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)', [user.id, token, expiresAt]);

        delete user.password;
        res.json({ user, token });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
    const user = { ...req.user };
    delete user.password;
    res.json({ user });
});

// Logout
app.post('/api/auth/logout', authenticateToken, async (req, res) => {
    await dbRun('DELETE FROM sessions WHERE token = ?', [req.token]);
    res.json({ message: 'Logged out successfully' });
});

// ===== PROXY-CHEAP ROUTES =====

// Get available products
app.get('/api/proxy/products', authenticateToken, async (req, res) => {
    try {
        const products = await proxyCheapService.getProducts();
        res.json(products);
    } catch (err) {
        console.error('Get products error:', err);
        res.status(500).json({ error: 'Failed to fetch products' });
    }
});

// Get available locations
app.get('/api/proxy/locations', authenticateToken, async (req, res) => {
    try {
        const { type } = req.query;
        const locations = await proxyCheapService.getLocations(type);
        res.json(locations);
    } catch (err) {
        console.error('Get locations error:', err);
        res.status(500).json({ error: 'Failed to fetch locations' });
    }
});

// Purchase proxy
app.post('/api/proxy/purchase', authenticateToken, async (req, res) => {
    try {
        const { productType, quantity, duration, location, protocol } = req.body;

        // Create order with proxy-cheap
        const order = await proxyCheapService.purchaseProxy({
            productType,
            quantity: quantity || 1,
            duration: duration || 30,
            location,
            protocol
        });

        // Record transaction
        await dbRun(
            `INSERT INTO transactions (user_id, type, amount, currency, status, proxy_cheap_order_id) VALUES (?, ?, ?, ?, ?, ?)`,
            [req.user.id, 'proxy_purchase', order.totalPrice || 0, 'USD', 'completed', order.orderId]
        );

        // Save proxy details
        if (order.proxies && order.proxies.length > 0) {
            for (const proxy of order.proxies) {
                await dbRun(
                    `INSERT INTO proxies (user_id, proxy_cheap_id, ip, port, type, location, protocol, username, password, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        req.user.id,
                        proxy.id,
                        proxy.ip,
                        proxy.port,
                        productType,
                        location,
                        protocol || 'HTTP',
                        proxy.username,
                        proxy.password,
                        Date.now() + (duration * 24 * 60 * 60 * 1000)
                    ]
                );
            }
        }

        res.json({ 
            success: true, 
            order,
            message: 'Proxy purchased successfully'
        });
    } catch (err) {
        console.error('Purchase error:', err);
        res.status(500).json({ error: err.message || 'Failed to purchase proxy' });
    }
});

// Get user's proxies
app.get('/api/proxy/list', authenticateToken, async (req, res) => {
    const proxies = await dbAll('SELECT * FROM proxies WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json({ proxies });
});

// Get proxy details
app.get('/api/proxy/:id', authenticateToken, async (req, res) => {
    const proxy = await dbGet('SELECT * FROM proxies WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!proxy) {
        return res.status(404).json({ error: 'Proxy not found' });
    }
    res.json({ proxy });
});

// Get account balance from proxy-cheap
app.get('/api/account/balance', authenticateToken, async (req, res) => {
    try {
        const balance = await proxyCheapService.getBalance();
        res.json(balance);
    } catch (err) {
        console.error('Balance error:', err);
        res.status(500).json({ error: 'Failed to fetch balance' });
    }
});

// ===== USER ROUTES =====

// Update profile
app.put('/api/user/profile', authenticateToken, async (req, res) => {
    const { name } = req.body;
    if (name) {
        await dbRun('UPDATE users SET name = ? WHERE id = ?', [name.trim(), req.user.id]);
    }
    const user = await dbGet('SELECT id, name, email, plan, api_key FROM users WHERE id = ?', [req.user.id]);
    res.json({ user });
});

// Change password
app.put('/api/user/password', authenticateToken, async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Both passwords are required' });
    }

    if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const user = await dbGet('SELECT password FROM users WHERE id = ?', [req.user.id]);
    const valid = await bcrypt.compare(currentPassword, user.password);

    if (!valid) {
        return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await dbRun('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, req.user.id]);

    res.json({ message: 'Password updated successfully' });
});

// Regenerate API key
app.post('/api/user/api-key/regenerate', authenticateToken, async (req, res) => {
    const newApiKey = generateApiKey();
    await dbRun('UPDATE users SET api_key = ? WHERE id = ?', [newApiKey, req.user.id]);
    res.json({ apiKey: newApiKey });
});

// Get transactions
app.get('/api/user/transactions', authenticateToken, async (req, res) => {
    const transactions = await dbAll('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json({ transactions });
});

// Start server
app.listen(PORT, () => {
    console.log(`ProxyWarp Server running on http://localhost:${PORT}`);
});

module.exports = app;

// Serve SPA client for any non-API route (so client-side routing works on single-instance deploys)
app.get('*', (req, res) => {
    // If the request is for an API route, let it 404 normally
    if (req.path.startsWith('/api/') || req.path.startsWith('/api')) {
        return res.status(404).json({ error: 'Not found' });
    }
    res.sendFile(path.join(__dirname, '..', 'index.html'));
});
