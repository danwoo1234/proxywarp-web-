// ===== ProxyWarp Proxy Management System =====

class ProxyService {
    constructor() {
        this.activeConnections = new Map();
        this.requestLog = [];
    }

    // Get user's proxies
    async getUserProxies(userId) {
        await window.db.ready;
        return await window.db.getAllByIndex('proxies', 'userId', userId);
    }

    // Get proxy by ID
    async getProxy(proxyId) {
        await window.db.ready;
        return await window.db.get('proxies', proxyId);
    }

    // Generate new proxy credentials
    async generateProxy(userId, options = {}) {
        const user = await window.db.get('users', userId);
        if (!user) throw new Error('사용자를 찾을 수 없습니다.');

        const planLimits = window.riskSystem.getPlanLimits(user.plan);
        const existingProxies = await this.getUserProxies(userId);

        // Check proxy limit
        if (planLimits.maxConnections !== -1 && existingProxies.length >= planLimits.maxConnections) {
            throw new Error(`프록시 한도에 도달했습니다. (${planLimits.maxConnections}개)`);
        }

        // Get available IP from pool
        const ipPool = await window.db.getAll('ipHistory');
        const usedIPs = existingProxies.map(p => p.ip);
        
        let availableIP;
        
        // Premium users get never-used IPs first
        if (user.plan === 'premium') {
            availableIP = ipPool.find(ip => 
                !usedIPs.includes(ip.ip) && 
                ip.status === 'clean' && 
                ip.usageScore < 10
            );
        }
        
        // Fall back to any available IP
        if (!availableIP) {
            availableIP = ipPool.find(ip => !usedIPs.includes(ip.ip));
        }

        if (!availableIP) {
            // Generate a new random IP
            availableIP = {
                ip: `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
                status: 'clean',
                firstSeen: new Date().toISOString().split('T')[0],
                usageScore: 0,
                riskExposure: 0,
                location: options.location || 'US - New York',
                type: options.type || 'residential'
            };
            await window.db.update('ipHistory', availableIP);
        }

        const proxy = {
            userId,
            ip: availableIP.ip,
            port: 8080 + Math.floor(Math.random() * 9000),
            type: options.type || availableIP.type,
            location: options.location || availableIP.location,
            status: availableIP.status,
            protocol: user.plan === 'basic' ? 'HTTP/HTTPS' : 'HTTP/HTTPS/SOCKS5',
            username: `user_${userId}_${Math.random().toString(36).substr(2, 8)}`,
            password: Math.random().toString(36).substr(2, 16),
            createdAt: Date.now(),
            lastUsed: null,
            requestCount: 0,
            dataUsed: 0,
            riskScore: availableIP.riskExposure * 100,
            autoRotate: options.autoRotate || false,
            rotationInterval: options.rotationInterval || 300
        };

        const proxyId = await window.db.add('proxies', proxy);
        proxy.id = proxyId;

        return proxy;
    }

    // Rotate proxy IP
    async rotateIP(proxyId) {
        const proxy = await this.getProxy(proxyId);
        if (!proxy) throw new Error('프록시를 찾을 수 없습니다.');

        const user = await window.db.get('users', proxy.userId);
        const planLimits = window.riskSystem.getPlanLimits(user.plan);

        if (!planLimits.autoRotate) {
            throw new Error('현재 플랜에서는 IP 로테이션을 지원하지 않습니다.');
        }

        // Get new IP
        const ipPool = await window.db.getAll('ipHistory');
        const userProxies = await this.getUserProxies(proxy.userId);
        const usedIPs = userProxies.map(p => p.ip);

        let newIP = ipPool.find(ip => 
            !usedIPs.includes(ip.ip) && 
            ip.status !== 'hot'
        );

        if (!newIP) {
            // Generate new IP
            newIP = {
                ip: `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
                status: 'clean',
                firstSeen: new Date().toISOString().split('T')[0],
                usageScore: 0,
                riskExposure: 0,
                location: proxy.location,
                type: proxy.type
            };
            await window.db.update('ipHistory', newIP);
        }

        // Update proxy with new IP
        proxy.ip = newIP.ip;
        proxy.status = newIP.status;
        proxy.lastRotated = Date.now();
        proxy.riskScore = newIP.riskExposure * 100;

        await window.db.update('proxies', proxy);

        return proxy;
    }

    // Delete proxy
    async deleteProxy(proxyId) {
        await window.db.delete('proxies', proxyId);
    }

    // Get proxy connection string
    getConnectionString(proxy, format = 'url') {
        switch (format) {
            case 'url':
                return `http://${proxy.username}:${proxy.password}@${proxy.ip}:${proxy.port}`;
            case 'host:port':
                return `${proxy.ip}:${proxy.port}`;
            case 'host:port:user:pass':
                return `${proxy.ip}:${proxy.port}:${proxy.username}:${proxy.password}`;
            case 'curl':
                return `-x http://${proxy.username}:${proxy.password}@${proxy.ip}:${proxy.port}`;
            default:
                return `http://${proxy.username}:${proxy.password}@${proxy.ip}:${proxy.port}`;
        }
    }

    // Simulate proxy request
    async makeRequest(proxyId, target, options = {}) {
        const proxy = await this.getProxy(proxyId);
        if (!proxy) throw new Error('프록시를 찾을 수 없습니다.');

        const user = await window.db.get('users', proxy.userId);
        const planLimits = window.riskSystem.getPlanLimits(user.plan);

        // Check if target is allowed
        const targetCheck = window.riskSystem.isTargetAllowed(target, user.plan);
        if (!targetCheck.allowed) {
            throw new Error(targetCheck.reason);
        }

        // Calculate request risk
        const requestRisk = window.riskSystem.calculateRiskScore(
            target,
            options.requestsPerMinute || 10,
            options.behavior || 'normal'
        );

        // Apply QoS based on risk
        const qos = window.riskSystem.getQoS(requestRisk, user.plan);

        // Simulate latency
        const baseLatency = 50 + Math.random() * 100;
        const actualLatency = baseLatency * qos.latencyMultiplier;

        await new Promise(resolve => setTimeout(resolve, actualLatency));

        // Update proxy stats
        proxy.requestCount++;
        proxy.dataUsed += Math.random() * 0.01; // Simulate data usage
        proxy.lastUsed = Date.now();
        await window.db.update('proxies', proxy);

        // Update user stats
        user.totalRequests++;
        user.totalData += Math.random() * 0.01;
        await window.db.update('users', user);

        // Update user risk score
        await window.riskSystem.updateUserRiskScore(user.id, {
            target,
            requestsPerMinute: options.requestsPerMinute || 10,
            behavior: options.behavior || 'normal'
        });

        // Log request
        this.logRequest({
            proxyId,
            userId: user.id,
            target,
            timestamp: Date.now(),
            latency: actualLatency,
            riskScore: requestRisk,
            qos
        });

        // Check if forced rotation is needed
        if (qos.rotationForced && planLimits.autoRotate) {
            await this.rotateIP(proxyId);
        }

        return {
            success: true,
            latency: Math.round(actualLatency),
            riskScore: requestRisk,
            warning: qos.warning,
            ipPoolTier: qos.poolQuality
        };
    }

    // Log request
    logRequest(request) {
        this.requestLog.push(request);
        
        // Keep only last 1000 requests
        if (this.requestLog.length > 1000) {
            this.requestLog.shift();
        }
    }

    // Get request history
    getRequestHistory(userId, limit = 100) {
        return this.requestLog
            .filter(r => r.userId === userId)
            .slice(-limit)
            .reverse();
    }

    // Get usage statistics
    async getUsageStats(userId) {
        const proxies = await this.getUserProxies(userId);
        const user = await window.db.get('users', userId);

        const totalRequests = proxies.reduce((sum, p) => sum + p.requestCount, 0);
        const totalData = proxies.reduce((sum, p) => sum + p.dataUsed, 0);
        const activeProxies = proxies.filter(p => p.lastUsed && (Date.now() - p.lastUsed) < 3600000).length;

        return {
            totalProxies: proxies.length,
            activeProxies,
            totalRequests,
            totalData: totalData.toFixed(2),
            averageRiskScore: user.riskScore,
            plan: user.plan,
            planExpiry: user.planExpiry
        };
    }

    // Get IP history report (Premium feature)
    async getIPHistoryReport(ip) {
        const ipData = await window.db.get('ipHistory', ip);
        if (!ipData) return null;

        const status = window.riskSystem.getIPStatus(ipData.usageScore, ipData.riskExposure);
        const recommendations = window.riskSystem.getRecommendedUseCase(ipData);

        return {
            ...ipData,
            status,
            recommendations,
            healthScore: 100 - (ipData.usageScore * 0.6 + ipData.riskExposure * 40),
            lastChecked: Date.now()
        };
    }

    // Bulk export proxies
    async exportProxies(userId, format = 'txt') {
        const proxies = await this.getUserProxies(userId);
        
        switch (format) {
            case 'txt':
                return proxies.map(p => this.getConnectionString(p, 'host:port:user:pass')).join('\n');
            case 'json':
                return JSON.stringify(proxies.map(p => ({
                    host: p.ip,
                    port: p.port,
                    username: p.username,
                    password: p.password,
                    protocol: p.protocol,
                    location: p.location
                })), null, 2);
            case 'csv':
                const header = 'IP,Port,Username,Password,Protocol,Location,Type,Status\n';
                const rows = proxies.map(p => 
                    `${p.ip},${p.port},${p.username},${p.password},${p.protocol},${p.location},${p.type},${p.status}`
                ).join('\n');
                return header + rows;
            default:
                return proxies.map(p => this.getConnectionString(p)).join('\n');
        }
    }

    // Test proxy connection
    async testConnection(proxyId) {
        const proxy = await this.getProxy(proxyId);
        if (!proxy) throw new Error('프록시를 찾을 수 없습니다.');

        // Simulate connection test
        await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));

        const success = Math.random() > 0.1; // 90% success rate
        const latency = 50 + Math.random() * 200;

        return {
            success,
            latency: Math.round(latency),
            ip: proxy.ip,
            location: proxy.location,
            timestamp: Date.now()
        };
    }
}

// Create global proxy service instance
window.proxyService = new ProxyService();
