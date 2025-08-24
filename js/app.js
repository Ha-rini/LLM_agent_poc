/**
 * Main Application Module
 * Coordinates all components and handles application lifecycle
 */

class LLMAgentApp {
    constructor() {
        this.initialized = false;
        this.config = {
            version: '1.0.0',
            debug: true,
            maxMessageHistory: 100
        };
        
        this.init();
    }
    
    async init() {
        console.log('🚀 Initializing LLM Agent POC...');
        
        try {
            // Wait for DOM to be ready
            if (document.readyState === 'loading') {
                await new Promise(resolve => {
                    document.addEventListener('DOMContentLoaded', resolve);
                });
            }
            
            // Initialize application components
            await this.initializeComponents();
            
            // Set up global event handlers
            this.setupGlobalHandlers();
            
            // Load saved settings
            this.loadSettings();
            
            // Mark as initialized
            this.initialized = true;
            
            console.log('✅ LLM Agent POC initialized successfully');
            
            // Show welcome message
            this.showWelcomeMessage();
            
        } catch (error) {
            console.error('❌ Failed to initialize application:', error);
            this.handleInitializationError(error);
        }
    }
    
    async initializeComponents() {
        // Verify all required components are loaded
        const requiredComponents = ['ui', 'tools', 'agent'];
        
        for (const component of requiredComponents) {
            if (!window[component]) {
                throw new Error(`Required component not loaded: ${component}`);
            }
        }
        
        // Initialize component cross-references
        window.ui.agent = window.agent;
        window.agent.tools = window.tools;
        window.agent.ui = window.ui;
        
        console.log('✅ All components initialized and linked');
    }
    
    setupGlobalHandlers() {
        // Handle API key changes
        const apiKeyInput = document.getElementById('apiKey');
        if (apiKeyInput) {
            apiKeyInput.addEventListener('input', (e) => {
                window.agent.updateApiKey(e.target.value);
                this.saveSettings();
            });
        }
        
        // Handle model changes
        const modelSelect = document.getElementById('modelSelect');
        if (modelSelect) {
            modelSelect.addEventListener('change', (e) => {
                window.agent.updateModel(e.target.value);
                this.saveSettings();
            });
        }
        
        // Handle window resize
        window.addEventListener('resize', this.handleResize.bind(this));
        
        // Handle page visibility changes
        document.addEventListener('visibilitychange', this.handleVisibilityChange.bind(this));
        
        // Handle beforeunload for cleanup
        window.addEventListener('beforeunload', this.handleBeforeUnload.bind(this));
        
        // Global error handler
        window.addEventListener('error', this.handleGlobalError.bind(this));
        
        // Handle unhandled promise rejections
        window.addEventListener('unhandledrejection', this.handleUnhandledRejection.bind(this));
        
        console.log('✅ Global event handlers set up');
    }
    
    loadSettings() {
        try {
            // Note: In production, you might use localStorage
            // For this demo, we'll use default settings
            const defaultSettings = {
                model: 'openai',
                apiKey: '',
                theme: 'light'
            };
            
            // Apply settings to UI
            const modelSelect = document.getElementById('modelSelect');
            const apiKeyInput = document.getElementById('apiKey');
            
            if (modelSelect) modelSelect.value = defaultSettings.model;
            if (apiKeyInput) apiKeyInput.value = defaultSettings.apiKey;
            
            console.log('✅ Settings loaded');
        } catch (error) {
            console.warn('⚠️ Could not load settings:', error);
        }
    }
    
    saveSettings() {
        try {
            const settings = {
                model: document.getElementById('modelSelect')?.value,
                apiKey: document.getElementById('apiKey')?.value,
                timestamp: new Date().toISOString()
            };
            
            // In production, save to localStorage
            console.log('💾 Settings would be saved:', settings);
        } catch (error) {
            console.warn('⚠️ Could not save settings:', error);
        }
    }
    
    showWelcomeMessage() {
        const welcomeMessage = `
            🎉 **Welcome to LLM Agent POC!**
            
            I'm an AI agent with access to powerful tools:
            • 🔍 **Google Search** - Find information on the web
            • 🤖 **AI Workflows** - Process data with AI pipelines  
            • 💻 **Code Execution** - Run JavaScript code safely
            
            Try asking me to:
            - "Search for information about machine learning"
            - "Run some JavaScript code"  
            - "Analyze the sentiment of this text"
            
            Let's get started! What would you like to do?
        `;
        
        setTimeout(() => {
            window.ui.addMessage('agent', welcomeMessage);
        }, 1000);
    }
    
    handleResize() {
        // Adjust UI for mobile/desktop
        const sidebar = document.querySelector('.sidebar');
        const mainContent = document.querySelector('.main-content');
        
        if (window.innerWidth <= 768) {
            // Mobile layout adjustments
            sidebar?.classList.add('mobile-sidebar');
        } else {
            // Desktop layout
            sidebar?.classList.remove('mobile-sidebar');
        }
        
        // Scroll chat to bottom after resize
        setTimeout(() => {
            window.ui.scrollToBottom();
        }, 100);
    }
    
    handleVisibilityChange() {
        if (document.hidden) {
            console.log('📱 App hidden');
        } else {
            console.log('📱 App visible');
            // Refresh any time-sensitive data if needed
        }
    }
    
    handleBeforeUnload(event) {
        // Save any pending data
        this.saveSettings();
        
        // Show warning if agent is processing
        if (window.agent && window.agent.isProcessing) {
            event.preventDefault();
            event.returnValue = 'The AI agent is currently processing. Are you sure you want to leave?';
        }
    }
    
    handleGlobalError(event) {
        console.error('🚨 Global error:', event.error);
        
        window.ui.showAlert(
            `An unexpected error occurred: ${event.error.message}`,
            'danger',
            10000
        );
        
        // Log error details for debugging
        this.logError('Global Error', event.error);
    }
    
    handleUnhandledRejection(event) {
        console.error('🚨 Unhandled promise rejection:', event.reason);
        
        window.ui.showAlert(
            `A promise was rejected: ${event.reason}`,
            'warning',
            8000
        );
        
        // Prevent the default handling
        event.preventDefault();
        
        // Log error details
        this.logError('Unhandled Promise Rejection', event.reason);
    }
    
    handleInitializationError(error) {
        // Show error message to user
        document.body.innerHTML = `
            <div class="container mt-5">
                <div class="alert alert-danger" role="alert">
                    <h4 class="alert-heading">Initialization Error</h4>
                    <p>The LLM Agent POC failed to initialize properly.</p>
                    <hr>
                    <p class="mb-0">Error: ${error.message}</p>
                    <button class="btn btn-outline-danger mt-3" onclick="location.reload()">
                        <i class="fas fa-refresh"></i> Reload Application
                    </button>
                </div>
            </div>
        `;
    }
    
    logError(type, error) {
        const errorLog = {
            type,
            message: error.message || String(error),
            stack: error.stack,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent,
            url: window.location.href
        };
        
        // In production, send to error tracking service
        console.error('Error Log:', errorLog);
    }
    
    // Utility methods for external access
    getAppInfo() {
        return {
            version: this.config.version,
            initialized: this.initialized,
            components: {
                ui: !!window.ui,
                tools: !!window.tools,
                agent: !!window.agent
            }
        };
    }
    
    exportConversation() {
        if (!window.agent) return null;
        
        return {
            timestamp: new Date().toISOString(),
            model: window.agent.currentModel,
            conversation: window.agent.getConversationHistory(),
            version: this.config.version
        };
    }
    
    importConversation(data) {
        try {
            if (data.conversation && window.agent) {
                window.ui.clearChat();
                
                // Replay conversation in UI
                data.conversation.forEach(msg => {
                    if (msg.role === 'user') {
                        window.ui.addMessage('user', msg.content);
                    } else if (msg.role === 'assistant') {
                        window.ui.addMessage('agent', msg.content);
                    }
                });
                
                window.ui.showAlert('Conversation imported successfully!', 'success');
            }
        } catch (error) {
            window.ui.showAlert(`Import failed: ${error.message}`, 'danger');
        }
    }
    
    // Debug utilities
    enableDebugMode() {
        this.config.debug = true;
        window.DEBUG = {
            app: this,
            ui: window.ui,
            tools: window.tools,
            agent: window.agent
        };
        console.log('🐛 Debug mode enabled. Access via window.DEBUG');
    }
    
    runHealthCheck() {
        const checks = {
            dom: document.readyState === 'complete',
            ui: !!window.ui,
            tools: !!window.tools,
            agent: !!window.agent,
            initialized: this.initialized
        };
        
        console.log('🏥 Health Check:', checks);
        
        const allGood = Object.values(checks).every(check => check);
        window.ui.showAlert(
            `Health Check: ${allGood ? '✅ All systems operational' : '⚠️ Some issues detected'}`,
            allGood ? 'success' : 'warning'
        );
        
        return checks;
    }
}

// Initialize the application
window.app = new LLMAgentApp();

// Enable debug mode in development
if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    window.app.enableDebugMode();
}

// Export for external access
window.LLMAgentApp = LLMAgentApp;