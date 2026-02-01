// ===== ProxyWarp API Client =====
// Communicates with the backend server for authentication and proxy management

const API_BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3000/api'
    : '/api';

class ApiClient {
    constructor() {
        this.token = localStorage.getItem('authToken');
    }

    // Set auth token
    setToken(token) {
        this.token = token;
        if (token) {
            localStorage.setItem('authToken', token);
        } else {
            localStorage.removeItem('authToken');
        }
    }

    // Get auth headers
    getHeaders() {
        const headers = {
            'Content-Type': 'application/json'
        };
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        return headers;
    }

    // Make API request
    async request(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        const config = {
            ...options,
            headers: this.getHeaders()
        };

        try {
            const response = await fetch(url, config);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Request failed');
            }

            return data;
        } catch (error) {
            console.error('API Error:', error);
            throw error;
        }
    }

    // ===== AUTH =====
    
    async register(name, email, password) {
        const data = await this.request('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name, email, password })
        });
        this.setToken(data.token);
        return data;
    }

    async login(email, password) {
        const data = await this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });
        this.setToken(data.token);
        return data;
    }

    async logout() {
        try {
            await this.request('/auth/logout', { method: 'POST' });
        } finally {
            this.setToken(null);
        }
    }

    async getCurrentUser() {
        return this.request('/auth/me');
    }

    // ===== USER =====

    async updateProfile(name) {
        return this.request('/user/profile', {
            method: 'PUT',
            body: JSON.stringify({ name })
        });
    }

    async changePassword(currentPassword, newPassword) {
        return this.request('/user/password', {
            method: 'PUT',
            body: JSON.stringify({ currentPassword, newPassword })
        });
    }

    async regenerateApiKey() {
        return this.request('/user/api-key/regenerate', { method: 'POST' });
    }

    async getTransactions() {
        return this.request('/user/transactions');
    }

    // ===== PROXY =====

    async getProducts() {
        return this.request('/proxy/products');
    }

    async getLocations(type = 'residential') {
        return this.request(`/proxy/locations?type=${type}`);
    }

    async purchaseProxy(options) {
        return this.request('/proxy/purchase', {
            method: 'POST',
            body: JSON.stringify(options)
        });
    }

    async getProxyList() {
        return this.request('/proxy/list');
    }

    async getProxy(id) {
        return this.request(`/proxy/${id}`);
    }

    // ===== ACCOUNT =====

    async getBalance() {
        return this.request('/account/balance');
    }

    // Check if user is authenticated
    isAuthenticated() {
        return !!this.token;
    }
}

// Create global API client
window.api = new ApiClient();
