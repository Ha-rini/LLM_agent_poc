// Main application entry point
// Integrates all components with apiagent-inspired UX

class App {
    constructor() {
        this.agent = new LLMAgent();
        this.isInitialized = false;
    }

    async initialize() {
        try {
            UI.setServerStatus(false, true); // Show loading
            
            // Initialize the agent (loads config and tools)
            const success = await this.agent.initialize();
            
            if (success) {
                this.isInitialized = true;
                UI.setServerStatus(true); // Show online
                this.setupEventListeners();
                this.showWelcomeMessage();
                
                // Load any saved UI preferences
                UI.loadConfiguration();
                
                console.log('🚀 LLM Agent POC initialized successfully');
            } else {
                throw new Error('Agent initialization failed');
            }
            
        } catch (error) {
            console.error('App initialization error:', error);
            UI.setServerStatus(false); // Show offline
            UI.showAlert(`Failed to initialize application: ${error.message}`, 'danger');
            this.showOfflineMessage();
        }
    }

    setupEventListeners() {
        // Send button and enter key
        const sendButton = document.getElementById('sendButton');
        const userInput = document.getElementById('userInput');
        
        sendButton.addEventListener('click', () => this.handleUserInput());
        
        userInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.handleUserInput();
            }
        });

        // Example query buttons (apiagent-style)
        document.querySelectorAll('.example-query').forEach(button => {
            button.addEventListener('click', () => {
                userInput.value = button.textContent;
                this.handleUserInput();
            });
        });

        // Provider and model selection
        const providerSelect = document.getElementById('providerSelect');
        const modelSelect = document.getElementById('modelSelect');
        
        providerSelect.addEventListener('change', (e) => {
            const selectedProvider = e.target.value;
            if (selectedProvider && this.agent.config) {
                const provider = this.agent.config.providers.find(p => p.name === selectedProvider);
                if (provider) {
                    UI.updateModelOptions(selectedProvider, [provider]);
                }
            }
        });

        // Clear chat button
        const clearChatBtn = document.getElementById('clearChatBtn');
        clearChatBtn?.addEventListener('click', () => {
            this.agent.clearConversation();
        });

        // Refresh config button
        const refreshConfigBtn = document.getElementById('refreshConfigBtn');
        refreshConfigBtn?.addEventListener('click', () => {
            this.refreshConfiguration();
        });

        // Auto-resize input (for mobile)
        userInput.addEventListener('input', () => {
            this.autoResizeInput(userInput);
        });

        // Save configuration when changed
        providerSelect.addEventListener('change', () => UI.saveConfiguration());
        modelSelect.addEventListener('change', () => UI.saveConfiguration());

        // Add keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            // Ctrl/Cmd + K to focus input
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                userInput.focus();
            }
            
            // Ctrl/Cmd + L to clear chat
            if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
                e.preventDefault();
                this.agent.clearConversation();
            }
        });
    }

    async handleUserInput() {
        const userInput = document.getElementById('userInput');
        const message = userInput.value.trim();
        
        if (!message || !this.isInitialized) {
            return;
        }

        // Clear input immediately for better UX
        userInput.value = '';
        
        // Special commands (apiagent-inspired)
        if (message.startsWith('/')) {
            this.handleSpecialCommand(message);
            return;
        }

        try {
            // Enhanced query processing for complex requests
            if (this.isComplexQuery(message)) {
                await this.agent.processComplexQuery(message);
            } else {
                await this.agent.processMessage(message);
            }
        } catch (error) {
            console.error('Error processing user input:', error);
            UI.showAlert(`Error processing your request: ${error.message}`, 'danger');
        }
    }

    handleSpecialCommand(command) {
        const cmd = command.toLowerCase();
        
        switch (cmd) {
            case '/clear':
                this.agent.clearConversation();
                break;
            case '/export':
                this.agent.exportConversation();
                break;
            case '/help':
                this.showHelpMessage();
                break;
            case '/status':
                this.showStatusMessage();
                break;
            case '/refresh':
                this.refreshConfiguration();
                break;
            default:
                UI.showAlert(`Unknown command: ${command}. Type /help for available commands.`, 'warning');
        }
    }

    isComplexQuery(message) {
        // Detect complex queries that might benefit from multi-step processing
        const complexIndicators = [
            'and then', 'after that', 'also', 'additionally',
            'compare', 'analyze', 'research', 'investigate',
            'multiple', 'several', 'both', 'all of'
        ];
        
        const lowerMessage = message.toLowerCase();
        return complexIndicators.some(indicator => lowerMessage.includes(indicator));
    }

    async refreshConfiguration() {
        try {
            UI.showAlert('Refreshing configuration...', 'info');
            await this.agent.loadServerConfig();
            await Tools.loadAvailableTools();
            UI.showAlert('Configuration refreshed successfully!', 'success');
        } catch (error) {
            UI.showAlert(`Failed to refresh configuration: ${error.message}`, 'danger');
        }
    }

    autoResizeInput(input) {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    }

    showWelcomeMessage() {
        const welcomeHtml = `
            <div class="welcome-message">
                <h5>👋 Hello! I'm your AI Agent</h5>
                <p>I can help you with various tasks using multiple tools. Here's what I can do:</p>
                <ul class="list-unstyled">
                    <li>🔍 <strong>Search the web</strong> for current information</li>
                    <li>💻 <strong>Execute code</strong> for calculations and data processing</li>
                    <li>🔧 <strong>Run workflows</strong> for complex data operations</li>
                    <li>🤔 <strong>Reason through</strong> multi-step problems</li>
                </ul>
                <p><strong>Try asking:</strong></p>
                <div class="example-queries">
                    <span class="badge bg-light text-dark me-1 mb-1">Search for latest AI news</span>
                    <span class="badge bg-light text-dark me-1 mb-1">Calculate compound interest for $10,000 at 5% for 10 years</span>
                    <span class="badge bg-light text-dark me-1 mb-1">Find trending Python repositories</span>
                </div>
                <hr>
                <p class="small text-muted">
                    <strong>💡 Tip:</strong> Use slash commands like /help, /clear, /status for quick actions
                </p>
            </div>
        `;
        
        UI.addMessage(welcomeHtml, 'agent', true);
    }

    showOfflineMessage() {
        const offlineHtml = `
            <div class="offline-message text-center">
                <h5>🔌 Server Not Available</h5>
                <p>The backend server is not responding. Please check:</p>
                <ul class="list-unstyled">
                    <li>✓ Server is running on the correct port</li>
                    <li>✓ Environment variables are configured</li>
                    <li>✓ API keys are valid</li>
                </ul>
                <button class="btn btn-primary btn-sm" onclick="location.reload()">
                    🔄 Retry Connection
                </button>
            </div>
        `;
        
        UI.addMessage(offlineHtml, 'agent', true);
    }

    showHelpMessage() {
        const helpHtml = `
            <div class="help-message">
                <h5>❓ Help & Commands</h5>
                <p><strong>Slash Commands:</strong></p>
                <ul>
                    <li><code>/clear</code> - Clear the conversation</li>
                    <li><code>/export</code> - Export conversation to JSON</li>
                    <li><code>/help</code> - Show this help message</li>
                    <li><code>/status</code> - Show system status</li>
                    <li><code>/refresh</code> - Refresh configuration</li>
                </ul>
                <p><strong>Keyboard Shortcuts:</strong></p>
                <ul>
                    <li><code>Ctrl/Cmd + K</code> - Focus input</li>
                    <li><code>Ctrl/Cmd + L</code> - Clear chat</li>
                    <li><code>Enter</code> - Send message</li>
                </ul>
                <p><strong>Example Queries:</strong></p>
                <ul>
                    <li>"Search for the latest news about artificial intelligence"</li>
                    <li>"Calculate the factorial of 10 using JavaScript"</li>
                    <li>"Find Python tutorials and summarize the top 3"</li>
                    <li>"Generate a chart of cryptocurrency prices"</li>
                </ul>
            </div>
        `;
        
        UI.addMessage(helpHtml, 'agent', true);
    }

    showStatusMessage() {
        const config = this.agent.config;
        const tools = Tools.getAllTools();
        
        const statusHtml = `
            <div class="status-message">
                <h5>📊 System Status</h5>
                <p><strong>Server:</strong> ${this.isInitialized ? '✅ Online' : '❌ Offline'}</p>
                <p><strong>Providers:</strong> ${config?.providers?.length || 0} available</p>
                <p><strong>Tools:</strong> ${tools?.filter(t => t.function.available)?.length || 0}/${tools?.length || 0} available</p>
                <p><strong>Current Provider:</strong> ${document.getElementById('providerSelect')?.value || 'None'}</p>
                <p><strong>Current Model:</strong> ${document.getElementById('modelSelect')?.value || 'None'}</p>
                ${config?.providers ? `
                    <p><strong>Available Providers:</strong></p>
                    <ul>
                        ${config.providers.map(p => `<li>${p.name.toUpperCase()}: ${p.models.length} models</li>`).join('')}
                    </ul>
                ` : ''}
            </div>
        `;
        
        UI.addMessage(statusHtml, 'agent', true);
    }
}

// Initialize the application
let app;

document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Starting LLM Agent POC...');
    
    app = new App();
    await app.initialize();
    
    // Add some development helpers
    if (typeof window !== 'undefined') {
        window.app = app; // For debugging
        window.agent = app.agent; // For debugging
        window.tools = Tools; // For debugging
        window.ui = UI; // For debugging
    }
});

// Handle page visibility changes
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && app && app.isInitialized) {
        // Refresh configuration when page becomes visible
        // This helps catch server restarts
        setTimeout(() => {
            app.refreshConfiguration();
        }, 1000);
    }
});

// Global error handler
window.addEventListener('error', (event) => {
    console.error('Global error:', event.error);
    if (app && app.isInitialized) {
        UI.showAlert(`Unexpected error: ${event.error.message}`, 'danger');
    }
});

// Handle unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
    if (app && app.isInitialized) {
        UI.showAlert(`Network or processing error: ${event.reason}`, 'warning');
    }
});