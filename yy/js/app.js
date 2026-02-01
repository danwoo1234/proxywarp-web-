// ===== ProxyWarp Main Application =====

class App {
    constructor() {
        this.init();
    }

    init() {
        // Initialize navigation
        this.initNavigation();
        
        // Initialize scroll effects
        this.initScrollEffects();
        
        // Initialize modals
        this.initModals();
        
        // Initialize forms
        this.initForms();

        // Initialize FAQ
        this.initFAQ();

        // Initialize counters
        this.initCounters();
    }

    // Navigation
    initNavigation() {
        // Smooth scrolling
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', (e) => {
                const href = anchor.getAttribute('href');
                if (href !== '#' && href.length > 1) {
                    e.preventDefault();
                    const target = document.querySelector(href);
                    if (target) {
                        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }
            });
        });

        // Mobile menu toggle
        const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
        const navLinks = document.querySelector('.nav-links');
        
        if (mobileMenuBtn && navLinks) {
            mobileMenuBtn.addEventListener('click', () => {
                navLinks.classList.toggle('open');
            });
        }
    }

    // Scroll effects
    initScrollEffects() {
        const nav = document.getElementById('navbar');
        
        window.addEventListener('scroll', () => {
            if (nav) {
                if (window.scrollY > 50) {
                    nav.classList.add('scrolled');
                } else {
                    nav.classList.remove('scrolled');
                }
            }
        });

        // Intersection observer for animations
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        }, { threshold: 0.1 });

        document.querySelectorAll('.animate-on-scroll').forEach(el => {
            observer.observe(el);
        });
    }

    // Modals
    initModals() {
        // Close modal on overlay click
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    closeModal();
                }
            });
        });

        // Close modal on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeModal();
            }
        });
    }

    // Forms
    initForms() {
        // Country selection
        document.querySelectorAll('.country-option').forEach(option => {
            option.addEventListener('click', () => {
                document.querySelectorAll('.country-option').forEach(o => o.classList.remove('selected'));
                option.classList.add('selected');
            });
        });

        // Card input formatting
        this.initCardInputs();
    }

    initCardInputs() {
        const cardNumber = document.getElementById('card-number');
        if (cardNumber) {
            cardNumber.addEventListener('input', (e) => {
                let value = e.target.value.replace(/\s/g, '').replace(/\D/g, '');
                let formatted = value.match(/.{1,4}/g)?.join(' ') || '';
                e.target.value = formatted.substring(0, 19);
            });
        }

        const cardExpiry = document.getElementById('card-expiry');
        if (cardExpiry) {
            cardExpiry.addEventListener('input', (e) => {
                let value = e.target.value.replace(/\D/g, '');
                if (value.length >= 2) {
                    value = value.substring(0, 2) + '/' + value.substring(2, 4);
                }
                e.target.value = value;
            });
        }

        const cardCvc = document.getElementById('card-cvc');
        if (cardCvc) {
            cardCvc.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').substring(0, 4);
            });
        }
    }

    // FAQ
    initFAQ() {
        document.querySelectorAll('.faq-question').forEach(question => {
            question.addEventListener('click', () => {
                const faqItem = question.parentElement;
                const isActive = faqItem.classList.contains('active');
                
                // Close all FAQ items
                document.querySelectorAll('.faq-item').forEach(item => {
                    item.classList.remove('active');
                });
                
                // Toggle clicked item
                if (!isActive) {
                    faqItem.classList.add('active');
                }
            });
        });
    }

    // Counters
    initCounters() {
        const counters = document.querySelectorAll('.trust-value[data-count]');
        
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && !entry.target.dataset.counted) {
                    entry.target.dataset.counted = 'true';
                    this.animateCounter(entry.target);
                }
            });
        }, { threshold: 0.5 });

        counters.forEach(counter => {
            observer.observe(counter);
        });
    }

    animateCounter(element) {
        const target = parseInt(element.dataset.count);
        const suffix = element.dataset.suffix || '';
        const duration = 2000;
        const step = target / (duration / 16);
        let current = 0;

        const update = () => {
            current += step;
            if (current >= target) {
                element.textContent = this.formatCount(target) + suffix;
            } else {
                element.textContent = this.formatCount(Math.floor(current)) + suffix;
                requestAnimationFrame(update);
            }
        };

        requestAnimationFrame(update);
    }

    formatCount(num) {
        if (num >= 1000000) {
            return (num / 1000000).toFixed(0) + 'M';
        }
        return num.toLocaleString();
    }
}

// Global functions
function showToast(type, title, message) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
        success: 'fas fa-check-circle',
        error: 'fas fa-times-circle',
        warning: 'fas fa-exclamation-triangle',
        info: 'fas fa-info-circle'
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <i class="${icons[type] || icons.info}"></i>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
        <button class="toast-close" onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;

    container.appendChild(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 300);
    }, 5000);
}

function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    if (overlay) {
        overlay.style.display = 'none';
        document.body.style.overflow = '';
    }
    
    document.querySelectorAll('.modal').forEach(modal => {
        modal.style.display = 'none';
    });
}

function selectPlan(plan) {
    // Check if user is logged in
    if (!window.api || !window.api.isAuthenticated()) {
        window.location.href = 'signup.html';
        return;
    }

    const planNames = {
        basic: 'Shared Basic',
        shared: 'Shared',
        dedicated: 'Dedicated',
        premium: 'Premium'
    };

    const planPrices = {
        basic: '$1.49/mo',
        shared: '$9.99/mo',
        dedicated: '$29.99/mo',
        premium: '$79.99/mo'
    };

    const modal = document.getElementById('purchase-modal');
    const overlay = document.getElementById('modal-overlay');
    const purchaseForm = document.getElementById('purchase-form');

    if (purchaseForm) {
        purchaseForm.dataset.plan = plan;
    }

    const planNameEl = document.getElementById('purchase-plan-name');
    const planPriceEl = document.getElementById('purchase-plan-price');

    if (planNameEl) planNameEl.textContent = planNames[plan] || plan;
    if (planPriceEl) planPriceEl.textContent = planPrices[plan] || '$0/mo';

    if (modal) modal.style.display = 'block';
    if (overlay) overlay.style.display = 'flex';
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
