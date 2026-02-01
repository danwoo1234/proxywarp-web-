// ===== ProxyWarp Authentication System =====

class AuthService {
    constructor() {
        this.currentUser = null;
        this.sessionToken = null;
        this.init();
    }

    async init() {
        await window.db.ready;
        
        // Check for existing session
        const token = localStorage.getItem('sessionToken');
        if (token) {
            const session = await window.db.get('sessions', token);
            if (session && session.expiresAt > Date.now()) {
                const user = await window.db.get('users', session.userId);
                if (user) {
                    this.currentUser = user;
                    this.sessionToken = token;
                    this.updateUIForUser();
                }
            } else {
                localStorage.removeItem('sessionToken');
            }
        }
    }

    // Hash password (simple hash for demo - use bcrypt in production)
    hashPassword(password) {
        let hash = 0;
        for (let i = 0; i < password.length; i++) {
            const char = password.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return 'hash_' + Math.abs(hash).toString(16);
    }

    // Generate session token
    generateToken() {
        return 'token_' + Date.now() + '_' + Math.random().toString(36).substr(2, 16);
    }

    // Register new user
    async register(name, email, password) {
        await window.db.ready;

        // Validate inputs
        if (!name || !email || !password) {
            throw new Error('모든 필드를 입력해주세요.');
        }

        if (password.length < 8) {
            throw new Error('비밀번호는 최소 8자 이상이어야 합니다.');
        }

        if (!this.validateEmail(email)) {
            throw new Error('유효한 이메일 주소를 입력해주세요.');
        }

        // Check if email already exists
        const existingUser = await window.db.getByIndex('users', 'email', email.toLowerCase());
        if (existingUser) {
            throw new Error('이미 등록된 이메일 주소입니다.');
        }

        // Create user
        const user = {
            name: name.trim(),
            email: email.toLowerCase().trim(),
            password: this.hashPassword(password),
            plan: 'free',
            planExpiry: null,
            createdAt: Date.now(),
            lastLogin: Date.now(),
            riskScore: 0,
            totalRequests: 0,
            totalData: 0,
            settings: {
                autoRotate: false,
                rotationInterval: 300,
                preferredCountry: 'US',
                notifications: true
            },
            freeTrial: {
                used: false,
                startDate: null,
                endDate: null
            }
        };

        const userId = await window.db.add('users', user);
        user.id = userId;

        // Create session
        await this.createSession(user);

        // Initialize user's proxy pool
        await this.initializeUserProxies(userId);

        return user;
    }

    // Login user
    async login(email, password) {
        await window.db.ready;

        if (!email || !password) {
            throw new Error('이메일과 비밀번호를 입력해주세요.');
        }

        const user = await window.db.getByIndex('users', 'email', email.toLowerCase());
        
        if (!user) {
            throw new Error('등록되지 않은 이메일입니다.');
        }

        if (user.password !== this.hashPassword(password)) {
            throw new Error('비밀번호가 일치하지 않습니다.');
        }

        // Update last login
        user.lastLogin = Date.now();
        await window.db.update('users', user);

        // Create session
        await this.createSession(user);

        return user;
    }

    // Create session
    async createSession(user) {
        const token = this.generateToken();
        const session = {
            token,
            userId: user.id,
            createdAt: Date.now(),
            expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000) // 7 days
        };

        await window.db.add('sessions', session);
        
        this.currentUser = user;
        this.sessionToken = token;
        localStorage.setItem('sessionToken', token);
        
        this.updateUIForUser();
    }

    // Logout
    async logout() {
        if (this.sessionToken) {
            await window.db.delete('sessions', this.sessionToken);
        }
        
        this.currentUser = null;
        this.sessionToken = null;
        localStorage.removeItem('sessionToken');
        
        window.location.href = '/';
    }

    // Initialize user proxies
    async initializeUserProxies(userId) {
        const ipPool = await window.db.getAll('ipHistory');
        
        // Assign some IPs to the new user
        const assignedIPs = ipPool.slice(0, 3);
        
        for (const ip of assignedIPs) {
            const proxy = {
                userId,
                ip: ip.ip,
                port: 8080 + Math.floor(Math.random() * 1000),
                type: ip.type,
                location: ip.location,
                status: ip.status,
                protocol: 'HTTP/HTTPS',
                username: `user_${userId}_${Math.random().toString(36).substr(2, 6)}`,
                password: Math.random().toString(36).substr(2, 12),
                createdAt: Date.now(),
                lastUsed: null,
                requestCount: 0,
                dataUsed: 0,
                riskScore: ip.riskExposure * 100
            };
            
            await window.db.add('proxies', proxy);
        }
    }

    // Update UI for logged in user
    updateUIForUser() {
        if (!this.currentUser) return;

        // Update nav buttons
        const navButtons = document.querySelector('.nav-buttons');
        if (navButtons) {
            navButtons.innerHTML = `
                <div class="nav-user">
                    <div class="nav-user-info">
                        <div class="nav-user-name">${this.currentUser.name}</div>
                        <div class="nav-user-plan">${this.getPlanDisplayName(this.currentUser.plan)}</div>
                    </div>
                    <a href="/dashboard.html" class="btn btn-primary btn-small">
                        <i class="fas fa-tachometer-alt"></i>
                        대시보드
                    </a>
                    <button class="btn btn-ghost btn-small" onclick="auth.logout()">
                        <i class="fas fa-sign-out-alt"></i>
                    </button>
                </div>
            `;
        }
    }

    // Get plan display name
    getPlanDisplayName(plan) {
        const plans = {
            'free': 'Free Trial',
            'basic': 'Shared Basic',
            'shared': 'Shared',
            'dedicated': 'Dedicated',
            'premium': 'Premium'
        };
        return plans[plan] || plan;
    }

    // Validate email format
    validateEmail(email) {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return re.test(email);
    }

    // Check if user is logged in
    isLoggedIn() {
        return this.currentUser !== null;
    }

    // Get current user
    getUser() {
        return this.currentUser;
    }

    // Update user profile
    async updateProfile(updates) {
        if (!this.currentUser) throw new Error('로그인이 필요합니다.');

        const user = { ...this.currentUser, ...updates };
        await window.db.update('users', user);
        this.currentUser = user;
        
        return user;
    }

    // Change password
    async changePassword(currentPassword, newPassword) {
        if (!this.currentUser) throw new Error('로그인이 필요합니다.');

        if (this.currentUser.password !== this.hashPassword(currentPassword)) {
            throw new Error('현재 비밀번호가 일치하지 않습니다.');
        }

        if (newPassword.length < 8) {
            throw new Error('새 비밀번호는 최소 8자 이상이어야 합니다.');
        }

        this.currentUser.password = this.hashPassword(newPassword);
        await window.db.update('users', this.currentUser);

        return true;
    }

    // Upgrade plan
    async upgradePlan(plan, paymentInfo) {
        if (!this.currentUser) throw new Error('로그인이 필요합니다.');

        const planPrices = {
            'basic': 1.49,
            'shared': 9.99,
            'dedicated': 29.99,
            'premium': 79.99
        };

        // Simulate payment processing
        await new Promise(resolve => setTimeout(resolve, 1500));

        // Record transaction
        const transaction = {
            userId: this.currentUser.id,
            type: 'subscription',
            plan,
            amount: planPrices[plan],
            currency: 'USD',
            status: 'completed',
            createdAt: Date.now(),
            paymentMethod: paymentInfo.cardNumber ? 'card' : 'other'
        };

        await window.db.add('transactions', transaction);

        // Update user plan
        const planDuration = 30 * 24 * 60 * 60 * 1000; // 30 days
        this.currentUser.plan = plan;
        this.currentUser.planExpiry = Date.now() + planDuration;
        
        // Handle free trial for basic plan
        if (plan === 'basic' && !this.currentUser.freeTrial.used) {
            this.currentUser.freeTrial = {
                used: true,
                startDate: Date.now(),
                endDate: Date.now() + planDuration
            };
        }

        await window.db.update('users', this.currentUser);

        // Allocate more proxies based on plan
        await this.allocateProxiesForPlan(plan);

        return this.currentUser;
    }

    // Allocate proxies based on plan
    async allocateProxiesForPlan(plan) {
        const ipCounts = {
            'basic': 2,
            'shared': 5,
            'dedicated': 10,
            'premium': 20
        };

        const count = ipCounts[plan] || 2;
        const ipPool = await window.db.getAll('ipHistory');
        const existingProxies = await window.db.getAllByIndex('proxies', 'userId', this.currentUser.id);
        
        // Add more proxies up to the limit
        const toAdd = count - existingProxies.length;
        
        for (let i = 0; i < toAdd && i < ipPool.length; i++) {
            const ip = ipPool[existingProxies.length + i];
            if (!ip) continue;

            const proxy = {
                userId: this.currentUser.id,
                ip: ip.ip,
                port: 8080 + Math.floor(Math.random() * 1000),
                type: ip.type,
                location: ip.location,
                status: ip.status,
                protocol: 'HTTP/HTTPS/SOCKS5',
                username: `user_${this.currentUser.id}_${Math.random().toString(36).substr(2, 6)}`,
                password: Math.random().toString(36).substr(2, 12),
                createdAt: Date.now(),
                lastUsed: null,
                requestCount: 0,
                dataUsed: 0,
                riskScore: ip.riskExposure * 100
            };
            
            await window.db.add('proxies', proxy);
        }
    }

    // Start free trial
    async startFreeTrial() {
        if (!this.currentUser) throw new Error('로그인이 필요합니다.');
        
        if (this.currentUser.freeTrial.used) {
            throw new Error('이미 무료 체험을 사용하셨습니다.');
        }

        const trialDuration = 30 * 24 * 60 * 60 * 1000; // 30 days
        
        this.currentUser.plan = 'basic';
        this.currentUser.planExpiry = Date.now() + trialDuration;
        this.currentUser.freeTrial = {
            used: true,
            startDate: Date.now(),
            endDate: Date.now() + trialDuration
        };

        await window.db.update('users', this.currentUser);
        await this.allocateProxiesForPlan('basic');

        return this.currentUser;
    }
}

// Create global auth instance
window.auth = new AuthService();
