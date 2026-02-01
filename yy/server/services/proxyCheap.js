// ===== Proxy-Cheap API Service =====
// Documentation: https://docs.proxy-cheap.com/

const axios = require('axios');

const PROXY_CHEAP_API_KEY = process.env.PROXYCHEAP_API_KEY;
const BASE_URL = process.env.PROXYCHEAP_BASE_URL || 'https://api.proxy-cheap.com';

// Create axios instance with default config
const api = axios.create({
    baseURL: BASE_URL,
    headers: {
        'Authorization': `Bearer ${PROXY_CHEAP_API_KEY}`,
        'Content-Type': 'application/json'
    }
});

// Available proxy types
const PROXY_TYPES = {
    RESIDENTIAL: 'residential',
    DATACENTER: 'datacenter',
    MOBILE: 'mobile',
    ISP: 'isp'
};

// Get account balance
async function getBalance() {
    try {
        const response = await api.get('/v2/account/balance');
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap getBalance error:', error.response?.data || error.message);
        // Return mock data if API key not configured
        if (!PROXY_CHEAP_API_KEY) {
            return { balance: 0, currency: 'USD', message: 'API key not configured' };
        }
        throw error;
    }
}

// Get available products/pricing
async function getProducts() {
    try {
        const response = await api.get('/v2/products');
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap getProducts error:', error.response?.data || error.message);
        // Return mock products if API fails
        return {
            products: [
                {
                    id: 'residential',
                    name: 'Residential Proxies',
                    description: 'Real residential IPs from ISPs',
                    pricePerGB: 2.5,
                    pricePerIP: 0.5,
                    minQuantity: 1,
                    features: ['195+ Countries', 'Unlimited Bandwidth Option', 'HTTP/HTTPS/SOCKS5']
                },
                {
                    id: 'datacenter',
                    name: 'Datacenter Proxies',
                    description: 'Fast datacenter IPs',
                    pricePerIP: 1.0,
                    pricePerMonth: 3.0,
                    minQuantity: 1,
                    features: ['Dedicated IPs', 'Unlimited Bandwidth', 'HTTP/HTTPS/SOCKS5']
                },
                {
                    id: 'mobile',
                    name: 'Mobile Proxies',
                    description: '4G/5G Mobile IPs',
                    pricePerGB: 5.0,
                    minQuantity: 1,
                    features: ['Real Mobile IPs', 'Auto-rotation', '100+ Countries']
                },
                {
                    id: 'isp',
                    name: 'ISP Proxies',
                    description: 'Static residential IPs',
                    pricePerIP: 2.0,
                    pricePerMonth: 5.0,
                    minQuantity: 1,
                    features: ['Static IPs', 'Residential Quality', 'Unlimited Bandwidth']
                }
            ]
        };
    }
}

// Get available locations
async function getLocations(proxyType = 'residential') {
    try {
        const response = await api.get(`/v2/locations/${proxyType}`);
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap getLocations error:', error.response?.data || error.message);
        // Return mock locations if API fails
        return {
            locations: [
                { code: 'US', name: 'United States', cities: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Miami'] },
                { code: 'GB', name: 'United Kingdom', cities: ['London', 'Manchester', 'Birmingham'] },
                { code: 'DE', name: 'Germany', cities: ['Berlin', 'Munich', 'Frankfurt'] },
                { code: 'JP', name: 'Japan', cities: ['Tokyo', 'Osaka', 'Yokohama'] },
                { code: 'KR', name: 'South Korea', cities: ['Seoul', 'Busan'] },
                { code: 'SG', name: 'Singapore', cities: ['Singapore'] },
                { code: 'AU', name: 'Australia', cities: ['Sydney', 'Melbourne'] },
                { code: 'CA', name: 'Canada', cities: ['Toronto', 'Vancouver', 'Montreal'] },
                { code: 'FR', name: 'France', cities: ['Paris', 'Lyon', 'Marseille'] },
                { code: 'NL', name: 'Netherlands', cities: ['Amsterdam', 'Rotterdam'] }
            ]
        };
    }
}

// Purchase proxy
async function purchaseProxy(options) {
    const { productType, quantity, duration, location, protocol } = options;

    try {
        // Build request based on product type
        const requestBody = {
            product: productType,
            quantity: quantity || 1,
            period: duration || 30, // days
            country: location,
            protocol: protocol || 'http'
        };

        const response = await api.post('/v2/orders', requestBody);
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap purchaseProxy error:', error.response?.data || error.message);
        
        // If API key not configured, return mock success for demo
        if (!PROXY_CHEAP_API_KEY) {
            const mockProxies = [];
            for (let i = 0; i < quantity; i++) {
                mockProxies.push({
                    id: `proxy_${Date.now()}_${i}`,
                    ip: `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
                    port: 8080 + Math.floor(Math.random() * 9000),
                    username: `user_${Math.random().toString(36).substr(2, 8)}`,
                    password: Math.random().toString(36).substr(2, 16),
                    type: productType,
                    location: location,
                    protocol: protocol || 'HTTP'
                });
            }
            
            return {
                success: true,
                orderId: `order_${Date.now()}`,
                totalPrice: calculatePrice(productType, quantity, duration),
                proxies: mockProxies,
                message: 'Demo mode - API key not configured'
            };
        }
        
        throw error;
    }
}

// Get proxy details/status
async function getProxyStatus(proxyId) {
    try {
        const response = await api.get(`/v2/proxies/${proxyId}`);
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap getProxyStatus error:', error.response?.data || error.message);
        throw error;
    }
}

// Rotate IP (for residential/mobile)
async function rotateIP(proxyId) {
    try {
        const response = await api.post(`/v2/proxies/${proxyId}/rotate`);
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap rotateIP error:', error.response?.data || error.message);
        throw error;
    }
}

// Calculate estimated price
function calculatePrice(productType, quantity, duration) {
    const prices = {
        residential: 2.5,
        datacenter: 1.0,
        mobile: 5.0,
        isp: 2.0
    };
    
    const basePrice = prices[productType] || 2.0;
    return (basePrice * quantity * (duration / 30)).toFixed(2);
}

// Get usage statistics
async function getUsageStats() {
    try {
        const response = await api.get('/v2/usage');
        return response.data;
    } catch (error) {
        console.error('Proxy-Cheap getUsageStats error:', error.response?.data || error.message);
        return { 
            bandwidth: { used: 0, limit: 0 },
            requests: { total: 0 }
        };
    }
}

module.exports = {
    PROXY_TYPES,
    getBalance,
    getProducts,
    getLocations,
    purchaseProxy,
    getProxyStatus,
    rotateIP,
    getUsageStats,
    calculatePrice
};
