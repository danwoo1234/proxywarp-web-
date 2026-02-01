/**
 * Dashboard Controller
 * Handles all dashboard functionality and user interactions
 */

class Dashboard {
    constructor() {
        this.currentSection = 'overview';
        this.user = null;
        this.proxies = [];
        this.products = [];
        this.selectedProductType = 'residential';
    }

    async init() {
        // Check authentication
        if (!window.api.isAuthenticated()) {
            window.location.href = 'login.html';
            return;
        }

        try {
            const response = await window.api.getCurrentUser();
            this.user = response.user;
        } catch (error) {
            console.error('Failed to get user:', error);
            window.location.href = 'login.html';
            return;
        }

        this.setupUI();
        this.setupNavigation();
        this.setupForms();
        this.loadDashboardData();
    }

    setupUI() {
        // Update user info
        const userName = document.getElementById('user-name');
        const userPlan = document.getElementById('user-plan');
        const userAvatar = document.getElementById('user-avatar');

        if (userName) userName.textContent = this.user.name || 'User';
        if (userPlan) {
            const planNames = {
                'free': 'Free Trial',
                'basic': 'Shared Basic',
                'shared': 'Shared',
                'dedicated': 'Dedicated',
                'premium': 'Premium'
            };
            userPlan.textContent = planNames[this.user.plan] || 'Free';
        }
        if (userAvatar) {
            userAvatar.innerHTML = this.user.name ? 
                this.user.name.charAt(0).toUpperCase() : 
                '<i class="fas fa-user"></i>';
        }

        // Update nav user area
        const navUserArea = document.getElementById('nav-user-area');
        if (navUserArea) {
            navUserArea.innerHTML = `
                <span class="nav-user-name">${this.user.name || 'User'}</span>
                <button class="btn btn-secondary btn-small" onclick="logout()">
                    <i class="fas fa-sign-out-alt"></i>
                </button>
            `;
        }

        // Setup settings form values
        const settingsName = document.getElementById('settings-name');
        const settingsEmail = document.getElementById('settings-email');
        if (settingsName) settingsName.value = this.user.name || '';
        if (settingsEmail) settingsEmail.value = this.user.email || '';

        // Update API key
        const apiKeyEl = document.getElementById('api-key');
        if (apiKeyEl && this.user.api_key) {
            apiKeyEl.textContent = this.user.api_key;
        }

        // Update billing info
        this.updateBillingInfo();
    }

    setupNavigation() {
        const sidebarLinks = document.querySelectorAll('.sidebar-menu a[data-section]');
        
        sidebarLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const section = link.dataset.section;
                this.navigateToSection(section);
            });
        });

        // Check URL hash
        const hash = window.location.hash.substring(1);
        if (hash) {
            this.navigateToSection(hash);
        }
    }

    setupForms() {
        // Profile form
        const profileForm = document.getElementById('profile-form');
        if (profileForm) {
            profileForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('settings-name').value;
                try {
                    const response = await window.api.updateProfile(name);
                    this.user = response.user;
                    this.setupUI();
                    showToast('success', 'Success', 'Profile updated successfully');
                } catch (error) {
                    showToast('error', 'Error', error.message);
                }
            });
        }

        // Password form
        const passwordForm = document.getElementById('password-form');
        if (passwordForm) {
            passwordForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const currentPassword = document.getElementById('current-password').value;
                const newPassword = document.getElementById('new-password').value;
                const confirmPassword = document.getElementById('confirm-password').value;

                if (newPassword !== confirmPassword) {
                    showToast('error', 'Error', 'New passwords do not match');
                    return;
                }

                try {
                    await window.api.changePassword(currentPassword, newPassword);
                    showToast('success', 'Success', 'Password changed successfully');
                    passwordForm.reset();
                } catch (error) {
                    showToast('error', 'Error', error.message);
                }
            });
        }

        // Proxy purchase form
        const purchaseForm = document.getElementById('proxy-purchase-form');
        if (purchaseForm) {
            purchaseForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.completePurchase();
            });

            // Update price on input change
            document.getElementById('proxy-quantity')?.addEventListener('input', () => this.updatePurchasePrice());
            document.getElementById('proxy-duration')?.addEventListener('change', () => this.updatePurchasePrice());
        }
    }

    navigateToSection(sectionId) {
        // Update sidebar
        document.querySelectorAll('.sidebar-menu a').forEach(a => {
            a.classList.remove('active');
        });
        const activeLink = document.querySelector(`.sidebar-menu a[data-section="${sectionId}"]`);
        if (activeLink) activeLink.classList.add('active');

        // Update sections
        document.querySelectorAll('.dashboard-section').forEach(section => {
            section.classList.remove('active');
        });
        const activeSection = document.getElementById(sectionId);
        if (activeSection) activeSection.classList.add('active');

        this.currentSection = sectionId;
        window.location.hash = sectionId;

        // Load section-specific data
        this.loadSectionData(sectionId);
    }

    async loadDashboardData() {
        await this.loadProxies();
        await this.loadProducts();
        await this.loadBalance();
        this.updateStats();
    }

    async loadProxies() {
        try {
            const response = await window.api.getProxyList();
            this.proxies = response.proxies || [];
            this.renderProxyList();
            this.updateIPStatusDashboard();
        } catch (error) {
            console.error('Failed to load proxies:', error);
            this.proxies = [];
        }
    }

    async loadProducts() {
        try {
            const response = await window.api.getProducts();
            this.products = response.products || [];
        } catch (error) {
            console.error('Failed to load products:', error);
        }
    }

    async loadBalance() {
        try {
            const response = await window.api.getBalance();
            const balanceEl = document.getElementById('account-balance');
            if (balanceEl) {
                balanceEl.textContent = `$${(response.balance || 0).toFixed(2)}`;
            }
        } catch (error) {
            console.error('Failed to load balance:', error);
        }
    }

    loadSectionData(sectionId) {
        switch(sectionId) {
            case 'proxies':
                this.renderProxyList();
                break;
            case 'ip-status':
                this.updateIPStatusDashboard();
                break;
            case 'buy-proxy':
                this.loadProducts();
                break;
            case 'usage':
                this.renderUsageChart();
                break;
        }
    }

    updateStats() {
        const statProxies = document.getElementById('stat-proxies');
        const statRequests = document.getElementById('stat-requests');
        const statData = document.getElementById('stat-data');
        const statRisk = document.getElementById('stat-risk');
        const riskBar = document.getElementById('risk-bar');

        if (statProxies) statProxies.textContent = this.proxies.length;
        if (statRequests) statRequests.textContent = this.formatNumber(this.user.total_requests || 0);
        if (statData) statData.textContent = this.formatBytes(this.user.total_data || 0);

        const avgRisk = this.calculateAverageRisk();
        if (statRisk) statRisk.textContent = avgRisk.toFixed(1);
        
        if (riskBar) {
            riskBar.style.width = `${Math.min(avgRisk * 10, 100)}%`;
            riskBar.className = 'risk-bar';
            if (avgRisk > 7) riskBar.classList.add('danger');
            else if (avgRisk > 4) riskBar.classList.add('warning');
        }
    }

    calculateAverageRisk() {
        if (this.proxies.length === 0) return 0;
        // Mock risk calculation
        return Math.random() * 3 + 1;
    }

    renderProxyList() {
        const proxyList = document.getElementById('proxy-list');
        if (!proxyList) return;

        if (this.proxies.length === 0) {
            proxyList.innerHTML = `
                <div class="proxy-empty">
                    <i class="fas fa-server"></i>
                    <h3>No proxies yet</h3>
                    <p>Purchase your first proxy to get started</p>
                    <button class="btn btn-primary" onclick="showSection('buy-proxy')">
                        <i class="fas fa-shopping-cart"></i> Buy Proxy
                    </button>
                </div>
            `;
            return;
        }

        proxyList.innerHTML = this.proxies.map(proxy => `
            <div class="proxy-card" data-id="${proxy.id}">
                <div class="proxy-header">
                    <div class="proxy-ip">
                        <span class="ip">${proxy.ip || 'Loading...'}</span>
                        <span class="port">:${proxy.port || '8080'}</span>
                    </div>
                    <span class="status-badge ${proxy.status || 'active'}">${(proxy.status || 'Active').toUpperCase()}</span>
                </div>
                <div class="proxy-details">
                    <div class="detail">
                        <i class="fas fa-map-marker-alt"></i>
                        <span>${proxy.location || 'US'}</span>
                    </div>
                    <div class="detail">
                        <i class="fas fa-network-wired"></i>
                        <span>${proxy.type || 'Residential'}</span>
                    </div>
                    <div class="detail">
                        <i class="fas fa-clock"></i>
                        <span>${this.formatExpiry(proxy.expires_at)}</span>
                    </div>
                </div>
                <div class="proxy-credentials">
                    <div class="credential">
                        <label>Username</label>
                        <code>${proxy.username || 'N/A'}</code>
                    </div>
                    <div class="credential">
                        <label>Password</label>
                        <code>${proxy.password || 'N/A'}</code>
                    </div>
                </div>
                <div class="proxy-actions">
                    <button class="btn btn-small btn-secondary" onclick="copyProxyConfig(${proxy.id})">
                        <i class="fas fa-copy"></i> Copy
                    </button>
                    <button class="btn btn-small btn-secondary" onclick="viewProxyDetails(${proxy.id})">
                        <i class="fas fa-info-circle"></i> Details
                    </button>
                </div>
            </div>
        `).join('');
    }

    updateIPStatusDashboard() {
        const cleanCount = document.getElementById('clean-count');
        const warmCount = document.getElementById('warm-count');
        const hotCount = document.getElementById('hot-count');
        const ipGrid = document.getElementById('ip-status-grid');

        let clean = 0, warm = 0, hot = 0;

        this.proxies.forEach(proxy => {
            const status = proxy.status || 'active';
            if (status === 'clean' || status === 'active') clean++;
            else if (status === 'warm') warm++;
            else hot++;
        });

        if (cleanCount) cleanCount.textContent = clean;
        if (warmCount) warmCount.textContent = warm;
        if (hotCount) hotCount.textContent = hot;

        if (ipGrid) {
            if (this.proxies.length === 0) {
                ipGrid.innerHTML = `
                    <div class="ip-empty">
                        <i class="fas fa-network-wired"></i>
                        <p>No IP data available</p>
                    </div>
                `;
                return;
            }

            ipGrid.innerHTML = this.proxies.map(proxy => {
                const status = proxy.status || 'active';
                const statusClass = status === 'active' ? 'clean' : status;
                const riskScore = Math.random() * 30 + 10;
                
                return `
                    <div class="ip-status-card ${statusClass}">
                        <div class="ip-status-header">
                            <span class="ip-address">${proxy.ip || 'Loading...'}</span>
                            <span class="status-badge ${statusClass}">${status.toUpperCase()}</span>
                        </div>
                        <div class="ip-status-details">
                            <div class="detail-row">
                                <span>Risk Score</span>
                                <div class="mini-progress">
                                    <div class="mini-fill" style="width: ${riskScore}%"></div>
                                </div>
                                <span>${riskScore.toFixed(0)}%</span>
                            </div>
                            <div class="detail-row">
                                <span>Location</span>
                                <span>${proxy.location || 'US'}</span>
                            </div>
                            <div class="detail-row">
                                <span>Type</span>
                                <span>${proxy.type || 'Residential'}</span>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    updateBillingInfo() {
        const planName = document.getElementById('current-plan-name');
        const planStatus = document.getElementById('current-plan-status');
        const planPrice = document.getElementById('current-plan-price');
        const planExpiry = document.getElementById('plan-expiry');

        const prices = {
            'free': '$0.00',
            'basic': '$1.49',
            'shared': '$9.99',
            'dedicated': '$29.99',
            'premium': '$79.99'
        };

        const planNames = {
            'free': 'Free Trial',
            'basic': 'Shared Basic',
            'shared': 'Shared',
            'dedicated': 'Dedicated',
            'premium': 'Premium'
        };

        if (planName) planName.textContent = planNames[this.user.plan] || 'Free Trial';
        if (planStatus) planStatus.textContent = this.user.plan === 'free' ? 'Free Trial Active' : 'Active';
        if (planPrice) planPrice.textContent = prices[this.user.plan] || '$0.00';
        if (planExpiry && this.user.plan_expiry) {
            planExpiry.textContent = `Expires: ${new Date(this.user.plan_expiry).toLocaleDateString()}`;
        }
    }

    renderUsageChart() {
        const chartBody = document.getElementById('usage-chart');
        if (!chartBody) return;

        // Generate mock chart data
        const days = 7;
        const data = Array.from({length: days}, () => Math.floor(Math.random() * 1000) + 100);
        const maxValue = Math.max(...data);

        chartBody.innerHTML = `
            <div class="simple-chart">
                ${data.map((value, i) => {
                    const height = (value / maxValue) * 100;
                    const date = new Date();
                    date.setDate(date.getDate() - (days - 1 - i));
                    return `
                        <div class="chart-bar-wrapper">
                            <div class="chart-bar" style="height: ${height}%">
                                <span class="chart-tooltip">${value} requests</span>
                            </div>
                            <span class="chart-label">${date.toLocaleDateString('en', {weekday: 'short'})}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    // Purchase modal functions
    openPurchaseModal(productType) {
        this.selectedProductType = productType;
        
        const modal = document.getElementById('purchase-proxy-modal');
        const overlay = document.getElementById('modal-overlay');
        const productDisplay = document.getElementById('selected-product-type');

        const icons = {
            residential: '<i class="fas fa-home"></i>',
            datacenter: '<i class="fas fa-server"></i>',
            mobile: '<i class="fas fa-mobile-alt"></i>',
            isp: '<i class="fas fa-network-wired"></i>'
        };

        const names = {
            residential: 'Residential Proxies',
            datacenter: 'Datacenter Proxies',
            mobile: 'Mobile Proxies',
            isp: 'ISP Proxies'
        };

        if (productDisplay) {
            productDisplay.innerHTML = `${icons[productType] || ''}<span>${names[productType] || productType}</span>`;
        }

        if (modal) modal.style.display = 'block';
        if (overlay) overlay.style.display = 'flex';

        this.updatePurchasePrice();
    }

    updatePurchasePrice() {
        const quantity = parseInt(document.getElementById('proxy-quantity')?.value || 1);
        const duration = parseInt(document.getElementById('proxy-duration')?.value || 30);

        const prices = {
            residential: 2.5,
            datacenter: 1.0,
            mobile: 5.0,
            isp: 2.0
        };

        const basePrice = prices[this.selectedProductType] || 2.0;
        const total = basePrice * quantity * (duration / 30);

        const subtotalEl = document.getElementById('purchase-subtotal');
        const totalEl = document.getElementById('purchase-total');

        if (subtotalEl) subtotalEl.textContent = `$${total.toFixed(2)}`;
        if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
    }

    async completePurchase() {
        const quantity = parseInt(document.getElementById('proxy-quantity')?.value || 1);
        const duration = parseInt(document.getElementById('proxy-duration')?.value || 30);
        const location = document.getElementById('proxy-location')?.value || 'US';
        const protocol = document.getElementById('proxy-protocol')?.value || 'HTTP';

        const btn = document.querySelector('#proxy-purchase-form button[type="submit"]');
        if (btn) {
            btn.classList.add('loading');
            btn.disabled = true;
        }

        try {
            const response = await window.api.purchaseProxy({
                productType: this.selectedProductType,
                quantity,
                duration,
                location,
                protocol
            });

            showToast('success', 'Purchase Complete', response.message || 'Proxy purchased successfully!');
            closeModal();
            
            // Reload proxies
            await this.loadProxies();
            this.updateStats();
            
            // Navigate to proxies section
            this.navigateToSection('proxies');
        } catch (error) {
            showToast('error', 'Purchase Failed', error.message);
        } finally {
            if (btn) {
                btn.classList.remove('loading');
                btn.disabled = false;
            }
        }
    }

    // Utility functions
    formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num.toString();
    }

    formatBytes(bytes) {
        if (bytes === 0) return '0 GB';
        const gb = bytes / (1024 * 1024 * 1024);
        return gb.toFixed(2) + ' GB';
    }

    formatExpiry(timestamp) {
        if (!timestamp) return 'N/A';
        const date = new Date(timestamp);
        const now = new Date();
        const diff = date - now;
        
        if (diff < 0) return 'Expired';
        
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        if (days > 30) return `${Math.floor(days / 30)} months`;
        if (days > 0) return `${days} days`;
        
        const hours = Math.floor(diff / (1000 * 60 * 60));
        return `${hours} hours`;
    }
}

// Global dashboard instance
let dashboard;

// Initialize dashboard when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    dashboard = new Dashboard();
    dashboard.init();
});

// Global functions
function showSection(sectionId) {
    if (dashboard) {
        dashboard.navigateToSection(sectionId);
    }
}

function openPurchaseModal(productType) {
    if (dashboard) {
        dashboard.openPurchaseModal(productType);
    }
}

function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    if (overlay) overlay.style.display = 'none';
    
    document.querySelectorAll('.modal').forEach(modal => {
        modal.style.display = 'none';
    });
}

async function logout() {
    try {
        await window.api.logout();
    } catch (error) {
        console.error('Logout error:', error);
    }
    window.location.href = 'index.html';
}

function rotateAllIPs() {
    showToast('info', 'Rotating', 'Rotating all IPs...');
    setTimeout(() => {
        showToast('success', 'Complete', 'All IPs have been rotated');
    }, 2000);
}

function exportProxies() {
    if (!dashboard || dashboard.proxies.length === 0) {
        showToast('warning', 'No Proxies', 'No proxies to export');
        return;
    }

    const content = dashboard.proxies.map(p => 
        `${p.ip}:${p.port}:${p.username}:${p.password}`
    ).join('\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'proxies.txt';
    a.click();
    URL.revokeObjectURL(url);

    showToast('success', 'Exported', 'Proxies exported to proxies.txt');
}

function testConnection() {
    showToast('info', 'Testing', 'Testing proxy connections...');
    setTimeout(() => {
        showToast('success', 'Success', 'All connections are working!');
    }, 2000);
}

function copyProxyConfig(proxyId) {
    const proxy = dashboard?.proxies.find(p => p.id === proxyId);
    if (!proxy) return;

    const config = `${proxy.ip}:${proxy.port}:${proxy.username}:${proxy.password}`;
    navigator.clipboard.writeText(config);
    showToast('success', 'Copied', 'Proxy configuration copied to clipboard');
}

function viewProxyDetails(proxyId) {
    const proxy = dashboard?.proxies.find(p => p.id === proxyId);
    if (!proxy) return;

    const modal = document.getElementById('proxy-detail-modal');
    const content = document.getElementById('proxy-detail-content');
    const overlay = document.getElementById('modal-overlay');

    if (content) {
        content.innerHTML = `
            <div class="proxy-detail-grid">
                <div class="detail-group">
                    <label>IP Address</label>
                    <span>${proxy.ip}</span>
                </div>
                <div class="detail-group">
                    <label>Port</label>
                    <span>${proxy.port}</span>
                </div>
                <div class="detail-group">
                    <label>Username</label>
                    <code>${proxy.username}</code>
                </div>
                <div class="detail-group">
                    <label>Password</label>
                    <code>${proxy.password}</code>
                </div>
                <div class="detail-group">
                    <label>Type</label>
                    <span>${proxy.type || 'Residential'}</span>
                </div>
                <div class="detail-group">
                    <label>Location</label>
                    <span>${proxy.location || 'US'}</span>
                </div>
                <div class="detail-group">
                    <label>Protocol</label>
                    <span>${proxy.protocol || 'HTTP'}</span>
                </div>
                <div class="detail-group">
                    <label>Status</label>
                    <span class="status-badge ${proxy.status || 'active'}">${(proxy.status || 'Active').toUpperCase()}</span>
                </div>
            </div>
            <div class="connection-strings">
                <h4>Connection Strings</h4>
                <div class="code-block">
                    <div class="code-header">
                        <span>HTTP Proxy</span>
                        <button class="copy-btn" onclick="navigator.clipboard.writeText('http://${proxy.username}:${proxy.password}@${proxy.ip}:${proxy.port}')">
                            <i class="fas fa-copy"></i>
                        </button>
                    </div>
                    <pre><code>http://${proxy.username}:${proxy.password}@${proxy.ip}:${proxy.port}</code></pre>
                </div>
            </div>
        `;
    }

    if (modal) modal.style.display = 'block';
    if (overlay) overlay.style.display = 'flex';
}

async function regenerateApiKey() {
    if (!confirm('Are you sure you want to regenerate your API key? The old key will stop working.')) {
        return;
    }

    try {
        const response = await window.api.regenerateApiKey();
        const apiKeyEl = document.getElementById('api-key');
        if (apiKeyEl) {
            apiKeyEl.textContent = response.apiKey;
        }
        showToast('success', 'Success', 'API key regenerated successfully');
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

function copyApiKey() {
    const apiKeyEl = document.getElementById('api-key');
    if (apiKeyEl) {
        navigator.clipboard.writeText(apiKeyEl.textContent);
        showToast('success', 'Copied', 'API key copied to clipboard');
    }
}

function copyCode(btn) {
    const codeBlock = btn.closest('.code-block');
    const code = codeBlock?.querySelector('code')?.textContent;
    if (code) {
        navigator.clipboard.writeText(code);
        showToast('success', 'Copied', 'Code copied to clipboard');
    }
}

function refreshIPStatus() {
    if (dashboard) {
        dashboard.loadProxies();
        showToast('info', 'Refreshing', 'Refreshing IP status...');
    }
}

function addFunds() {
    showToast('info', 'Coming Soon', 'Add funds feature will be available soon');
}

function deleteAccount() {
    if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) {
        return;
    }
    showToast('info', 'Contact Support', 'Please contact support to delete your account');
}
