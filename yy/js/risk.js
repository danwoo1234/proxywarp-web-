// ===== ProxyWarp Risk Scoring System =====

class RiskSystem {
    constructor() {
        // Target risk weights
        this.targetRisks = {
            'general': 0.2,
            'ecommerce': 0.3,
            'search': 0.4,
            'google': 0.6,
            'social': 0.7,
            'ads': 1.0,
            'meta': 1.0,
            'banking': 1.0
        };

        // Behavior patterns
        this.behaviorPatterns = {
            'normal': 0.1,
            'moderate': 0.3,
            'aggressive': 0.6,
            'automated': 0.8,
            'headless': 0.9
        };

        // Plan limits
        this.planLimits = {
            'free': {
                maxConnections: 3,
                maxRps: 1,
                autoRotate: false,
                highRiskTargets: false,
                maxRiskScore: 30
            },
            'basic': {
                maxConnections: 5,
                maxRps: 3,
                autoRotate: false,
                highRiskTargets: false,
                maxRiskScore: 40
            },
            'shared': {
                maxConnections: 20,
                maxRps: 10,
                autoRotate: true,
                rotationInterval: 300, // 5 minutes
                highRiskTargets: true,
                maxRiskScore: 60
            },
            'dedicated': {
                maxConnections: 100,
                maxRps: 50,
                autoRotate: true,
                rotationInterval: 60,
                highRiskTargets: true,
                maxRiskScore: 80
            },
            'premium': {
                maxConnections: -1, // Unlimited
                maxRps: -1, // Unlimited
                autoRotate: true,
                rotationInterval: 30,
                highRiskTargets: true,
                maxRiskScore: 100,
                neverUsedIP: true
            }
        };
    }

    // Calculate risk score for a request
    calculateRiskScore(target, frequency, behavior) {
        const targetRisk = this.targetRisks[target] || this.targetRisks['general'];
        const behaviorRisk = this.behaviorPatterns[behavior] || this.behaviorPatterns['normal'];
        
        // Frequency factor (requests per minute normalized)
        const frequencyFactor = Math.min(frequency / 60, 1);
        
        // Risk formula: Target × Frequency × Behavior
        const riskScore = targetRisk * frequencyFactor * behaviorRisk * 100;
        
        return Math.min(Math.round(riskScore), 100);
    }

    // Get quality of service based on risk
    getQoS(riskScore, plan) {
        const limits = this.planLimits[plan] || this.planLimits['free'];
        
        // If risk exceeds plan limit, degrade service
        if (riskScore > limits.maxRiskScore) {
            const degradation = (riskScore - limits.maxRiskScore) / 100;
            
            return {
                latencyMultiplier: 1 + (degradation * 5), // Up to 5x slower
                rotationForced: degradation > 0.3,
                captchaBypass: degradation < 0.5,
                poolQuality: degradation > 0.5 ? 'low' : 'medium',
                warning: this.getWarningMessage(degradation)
            };
        }

        return {
            latencyMultiplier: 1,
            rotationForced: false,
            captchaBypass: true,
            poolQuality: 'high',
            warning: null
        };
    }

    // Get warning message based on degradation level
    getWarningMessage(degradation) {
        if (degradation > 0.7) {
            return '높은 리스크 활동이 감지되었습니다. 플랜 업그레이드를 권장합니다.';
        } else if (degradation > 0.4) {
            return '중간 수준의 리스크가 감지되었습니다. 요청 패턴을 조정해주세요.';
        } else if (degradation > 0) {
            return '리스크 점수가 플랜 한도에 근접하고 있습니다.';
        }
        return null;
    }

    // Get IP status based on usage
    getIPStatus(usageScore, riskExposure) {
        const totalScore = (usageScore * 0.6) + (riskExposure * 100 * 0.4);
        
        if (totalScore < 25) return 'clean';
        if (totalScore < 55) return 'warm';
        return 'hot';
    }

    // Get recommended use case for IP
    getRecommendedUseCase(ip) {
        const status = ip.status;
        const type = ip.type;

        const recommendations = {
            'clean': {
                'residential': ['계정 관리', '소셜 미디어', '광고 검증'],
                'datacenter': ['SEO 모니터링', '가격 비교', '웹 스크래핑'],
                'mobile': ['앱 테스트', '모바일 광고', '소셜 미디어']
            },
            'warm': {
                'residential': ['일반 브라우징', '데이터 수집'],
                'datacenter': ['대량 스크래핑', '검색 모니터링'],
                'mobile': ['일반 브라우징', '테스트']
            },
            'hot': {
                'residential': ['저위험 브라우징'],
                'datacenter': ['내부 테스트'],
                'mobile': ['내부 테스트']
            }
        };

        return recommendations[status]?.[type] || ['일반 사용'];
    }

    // Check if target is allowed for plan
    isTargetAllowed(target, plan) {
        const limits = this.planLimits[plan] || this.planLimits['free'];
        
        if (!limits.highRiskTargets) {
            const highRiskTargets = ['ads', 'meta', 'social', 'google'];
            if (highRiskTargets.includes(target)) {
                return {
                    allowed: false,
                    reason: '현재 플랜에서는 고위험 타겟에 접근할 수 없습니다.'
                };
            }
        }

        return { allowed: true };
    }

    // Apply smart degradation
    applyDegradation(request, userRiskScore, plan) {
        const qos = this.getQoS(userRiskScore, plan);
        
        return {
            ...request,
            processedAt: Date.now(),
            qos,
            estimatedLatency: 100 * qos.latencyMultiplier,
            ipPoolTier: qos.poolQuality
        };
    }

    // Update user risk score based on activity
    async updateUserRiskScore(userId, activity) {
        const user = await window.db.get('users', userId);
        if (!user) return;

        const activityRisk = this.calculateRiskScore(
            activity.target,
            activity.requestsPerMinute,
            activity.behavior
        );

        // Weighted average with decay
        const decay = 0.95; // 5% decay
        user.riskScore = Math.round((user.riskScore * decay) + (activityRisk * (1 - decay)));
        
        await window.db.update('users', user);
        
        return user.riskScore;
    }

    // Get plan limits
    getPlanLimits(plan) {
        return this.planLimits[plan] || this.planLimits['free'];
    }

    // Check rate limit
    checkRateLimit(currentRps, plan) {
        const limits = this.planLimits[plan] || this.planLimits['free'];
        
        if (limits.maxRps === -1) return { allowed: true };
        
        if (currentRps > limits.maxRps) {
            return {
                allowed: false,
                reason: `요청 속도 제한 초과 (${limits.maxRps} rps)`
            };
        }

        return { allowed: true };
    }

    // Check connection limit
    checkConnectionLimit(currentConnections, plan) {
        const limits = this.planLimits[plan] || this.planLimits['free'];
        
        if (limits.maxConnections === -1) return { allowed: true };
        
        if (currentConnections >= limits.maxConnections) {
            return {
                allowed: false,
                reason: `동시 연결 제한 초과 (${limits.maxConnections}개)`
            };
        }

        return { allowed: true };
    }
}

// Create global risk system instance
window.riskSystem = new RiskSystem();
