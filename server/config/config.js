// Configuration management for the LLM Agent server
require('dotenv').config();

const config = {
    server: {
        port: process.env.PORT || 3000,
        nodeEnv: process.env.NODE_ENV || 'development',
        corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000'
    },
    
    llm: {
        openai: {
            apiKey: process.env.OPENAI_API_KEY,
            baseUrl: 'https://api.openai.com/v1'
        },
        anthropic: {
            apiKey: process.env.ANTHROPIC_API_KEY,
            baseUrl: 'https://api.anthropic.com/v1'
        },
        groq: {
            apiKey: process.env.GROQ_API_KEY,
            baseUrl: 'https://api.groq.com/openai/v1'
        },
        defaults: {
            provider: process.env.DEFAULT_PROVIDER || 'openai',
            model: process.env.DEFAULT_MODEL || 'gpt-4'
        }
    },
    
    tools: {
        google: {
            apiKey: process.env.GOOGLE_API_KEY,
            cseId: process.env.GOOGLE_CSE_ID
        },
        aipipe: {
            apiKey: process.env.AIPIPE_API_KEY,
            baseUrl: 'https://api.aipipe.ai'
        }
    },
    
    security: {
        rateLimit: {
            windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
            maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100
        }
    }
};

// Validation function
function validateConfig() {
    const errors = [];
    
    // Check if at least one LLM provider is configured
    const hasLlmProvider = config.llm.openai.apiKey || 
                          config.llm.anthropic.apiKey || 
                          config.llm.groq.apiKey;
    
    if (!hasLlmProvider) {
        errors.push('At least one LLM API key must be configured');
    }
    
    if (errors.length > 0) {
        console.error('Configuration Errors:');
        errors.forEach(error => console.error(`  - ${error}`));
        
        if (config.server.nodeEnv === 'production') {
            process.exit(1);
        } else {
            console.warn('Running in development mode with incomplete configuration');
        }
    }
    
    return errors.length === 0;
}

// Get available providers based on configured API keys
function getAvailableProviders() {
    const providers = [];
    
    if (config.llm.openai.apiKey) {
        providers.push({
            name: 'openai',
            models: ['gpt-4', 'gpt-4-turbo', 'gpt-3.5-turbo']
        });
    }
    
    if (config.llm.anthropic.apiKey) {
        providers.push({
            name: 'anthropic',
            models: ['claude-3-opus-20240229', 'claude-3-sonnet-20240229', 'claude-3-haiku-20240307']
        });
    }
    
    if (config.llm.groq.apiKey) {
        providers.push({
            name: 'groq',
            models: ['mixtral-8x7b-32768', 'llama2-70b-4096']
        });
    }
    
    return providers;
}

module.exports = {
    config,
    validateConfig,
    getAvailableProviders
};