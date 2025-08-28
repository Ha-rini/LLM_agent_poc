// Main server for LLM Agent POC
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const { config, validateConfig, getAvailableProviders } = require('./config/config');
const llmRoutes = require('./routes/llm');
const toolRoutes = require('./routes/tools');

const app = express();

// Validate configuration on startup
validateConfig();

// Security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
            scriptSrc: ["'self'", "https://cdnjs.cloudflare.com"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"]
        }
    }
}));

// CORS configuration
app.use(cors({
    origin: config.server.corsOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: config.security.rateLimit.windowMs,
    max: config.security.rateLimit.maxRequests,
    message: {
        error: 'Too many requests from this IP, please try again later.',
        retryAfter: Math.ceil(config.security.rateLimit.windowMs / 1000 / 60)
    },
    standardHeaders: true,
    legacyHeaders: false
});

app.use('/api', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '..', 'public')));

// API Routes
app.use('/api/llm', llmRoutes);
app.use('/api/tools', toolRoutes);

// Configuration endpoint (returns available providers without exposing API keys)
app.get('/api/config', (req, res) => {
    const availableProviders = getAvailableProviders();
    const hasGoogleSearch = !!(config.tools.google.apiKey && config.tools.google.cseId);
    const hasAipipe = !!config.tools.aipipe.apiKey;
    
    res.json({
        providers: availableProviders,
        defaultProvider: config.llm.defaults.provider,
        defaultModel: config.llm.defaults.model,
        tools: {
            googleSearch: hasGoogleSearch,
            aipipe: hasAipipe,
            javascript: true // Always available
        }
    });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: config.server.nodeEnv
    });
});

// Catch all handler: send back React's index.html file for SPA routing
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    
    const isDevelopment = config.server.nodeEnv === 'development';
    
    res.status(err.status || 500).json({
        error: err.message || 'Internal Server Error',
        ...(isDevelopment && { stack: err.stack })
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: `Cannot ${req.method} ${req.path}`
    });
});

// Start server
const PORT = config.server.port;
app.listen(PORT, () => {
    console.log(`🚀 LLM Agent POC Server running on port ${PORT}`);
    console.log(`📝 Environment: ${config.server.nodeEnv}`);
    console.log(`🔧 Available providers: ${getAvailableProviders().map(p => p.name).join(', ')}`);
    console.log(`🌐 Frontend: http://localhost:${PORT}`);
    
    if (config.server.nodeEnv === 'development') {
        console.log(`\n💡 Setup instructions:`);
        console.log(`   1. Copy .env.example to .env`);
        console.log(`   2. Add your API keys to .env`);
        console.log(`   3. Restart the server`);
    }
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received. Shutting down gracefully...');
    process.exit(0);
});

module.exports = app;