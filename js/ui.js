/**
 * UI Management Module
 * Handles all user interface interactions and updates
 */

class UIManager {
    constructor() {
        this.chatMessages = document.getElementById('chatMessages');
        this.userInput = document.getElementById('userInput');
        this.sendButton = document.getElementById('sendButton');
        this.alertArea = document.getElementById('alertArea');
        this.agentStatus = document.getElementById('agentStatus');
        
        this.initializeEventListeners();
        this.messageId = 0;
    }
    
    initializeEventListeners() {
        // Send message on button click
        this.sendButton.addEventListener('click', () => this.handleSendMessage());
        
        // Send message on Ctrl+Enter
        this.userInput.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.key === 'Enter') {
                e.preventDefault();
                this.handleSendMessage();
            }
        });
        
        // Clear chat functionality
        document.getElementById('clearChat').addEventListener('click', () => {
            this.clearChat();
        });
        
        // Auto-resize textarea
        this.userInput.addEventListener('input', () => {
            this.autoResizeTextarea();
        });
        
        // Model selection change
        document.getElementById('modelSelect').addEventListener('change', (e) => {
            this.handleModelChange(e.target.value);
        });
    }
    
    handleSendMessage() {
        const message = this.userInput.value.trim();
        if (!message) return;
        
        // Add user message to chat
        this.addMessage('user', message);
        
        // Clear input
        this.userInput.value = '';
        this.autoResizeTextarea();
        
        // Trigger agent processing
        if (window.agent) {
            window.agent.processUserMessage(message);
        }
    }
    
    addMessage(type, content, options = {}) {
        this.messageId++;
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}-message`;
        messageDiv.id = `message-${this.messageId}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        // Add timestamp if specified
        if (options.timestamp) {
            const timeSpan = document.createElement('small');
            timeSpan.className = 'text-muted d-block';
            timeSpan.textContent = new Date().toLocaleTimeString();
            contentDiv.appendChild(timeSpan);
        }
        
        // Handle different content types
        if (typeof content === 'string') {
            contentDiv.innerHTML = this.formatMessage(content);
        } else {
            contentDiv.appendChild(content);
        }
        
        messageDiv.appendChild(contentDiv);
        this.chatMessages.appendChild(messageDiv);
        
        // Scroll to bottom
        this.scrollToBottom();
        
        return this.messageId;
    }
    
    updateMessage(messageId, content) {
        const messageDiv = document.getElementById(`message-${messageId}`);
        if (messageDiv) {
            const contentDiv = messageDiv.querySelector('.message-content');
            if (typeof content === 'string') {
                contentDiv.innerHTML = this.formatMessage(content);
            } else {
                contentDiv.innerHTML = '';
                contentDiv.appendChild(content);
            }
        }
    }
    
    addToolResult(toolName, result, success = true) {
        const resultDiv = document.createElement('div');
        resultDiv.className = `tool-result ${success ? 'success' : 'error'}`;
        
        const header = document.createElement('strong');
        header.innerHTML = `<i class="fas fa-${this.getToolIcon(toolName)} me-2"></i>${toolName} Result:`;
        
        const content = document.createElement('pre');
        content.textContent = typeof result === 'object' ? JSON.stringify(result, null, 2) : result;
        
        resultDiv.appendChild(header);
        resultDiv.appendChild(content);
        
        return this.addMessage('tool', resultDiv);
    }
    
    formatMessage(message) {
        // Basic markdown-like formatting
        return message
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code class="code-inline">$1</code>')
            .replace(/\n/g, '<br>');
    }
    
    getToolIcon(toolName) {
        const icons = {
            'search': 'search',
            'google_search': 'search',
            'ai_pipe': 'cogs',
            'code_execution': 'code',
            'execute_code': 'code'
        };
        return icons[toolName.toLowerCase()] || 'tool';
    }
    
    showAlert(message, type = 'info', duration = 5000) {
        const alertId = `alert-${Date.now()}`;
        const alertDiv = document.createElement('div');
        alertDiv.id = alertId;
        alertDiv.className = `alert alert-${type} alert-dismissible fade show`;
        alertDiv.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        
        this.alertArea.appendChild(alertDiv);
        
        // Auto-dismiss
        if (duration > 0) {
            setTimeout(() => {
                const alert = document.getElementById(alertId);
                if (alert) {
                    const bsAlert = new bootstrap.Alert(alert);
                    bsAlert.close();
                }
            }, duration);
        }
    }
    
    updateAgentStatus(status) {
        const statusBadge = this.agentStatus;
        statusBadge.textContent = status;
        
        // Update badge color based on status
        statusBadge.className = 'badge';
        switch (status.toLowerCase()) {
            case 'ready':
                statusBadge.className += ' bg-success';
                break;
            case 'thinking':
            case 'processing':
                statusBadge.className += ' bg-warning';
                break;
            case 'error':
                statusBadge.className += ' bg-danger';
                break;
            default:
                statusBadge.className += ' bg-secondary';
        }
    }
    
    updateToolStatus(tool, status) {
        const statusElement = document.getElementById(`${tool}Status`);
        if (statusElement) {
            statusElement.textContent = status;
            statusElement.className = 'badge ms-auto';
            
            switch (status.toLowerCase()) {
                case 'ready':
                    statusElement.className += ' bg-success';
                    break;
                case 'working':
                    statusElement.className += ' bg-warning';
                    break;
                case 'error':
                    statusElement.className += ' bg-danger';
                    break;
                default:
                    statusElement.className += ' bg-secondary';
            }
        }
    }
    
    setInputDisabled(disabled) {
        this.userInput.disabled = disabled;
        this.sendButton.disabled = disabled;
        
        if (disabled) {
            this.sendButton.innerHTML = '<div class="spinner"></div>';
        } else {
            this.sendButton.innerHTML = '<i class="fas fa-paper-plane"></i>';
        }
    }
    
    autoResizeTextarea() {
        this.userInput.style.height = 'auto';
        this.userInput.style.height = Math.min(this.userInput.scrollHeight, 120) + 'px';
    }
    
    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }
    
    clearChat() {
        this.chatMessages.innerHTML = `
            <div class="message system-message">
                <div class="message-content">
                    <i class="fas fa-robot me-2"></i>
                    <strong>Chat cleared!</strong> I'm ready for new tasks.
                </div>
            </div>
        `;
        this.messageId = 0;
        
        // Reset agent conversation if available
        if (window.agent) {
            window.agent.clearConversation();
        }
    }
    
    handleModelChange(model) {
        this.showAlert(`Model changed to: ${model}`, 'info', 3000);
        
        // Update API key requirement
        const apiKeyInput = document.getElementById('apiKey');
        const apiKeyHelp = apiKeyInput.nextElementSibling;
        
        if (model === 'local') {
            apiKeyInput.style.display = 'none';
            apiKeyHelp.style.display = 'none';
        } else {
            apiKeyInput.style.display = 'block';
            apiKeyHelp.style.display = 'block';
        }
        
        // Notify agent of model change if available
        if (window.agent) {
            window.agent.updateModel(model);
        }
    }
    
    showTypingIndicator() {
        const typingDiv = document.createElement('div');
        typingDiv.id = 'typing-indicator';
        typingDiv.className = 'message agent-message';
        typingDiv.innerHTML = `
            <div class="message-content">
                <div class="spinner me-2"></div>
                Agent is thinking...
            </div>
        `;
        
        this.chatMessages.appendChild(typingDiv);
        this.scrollToBottom();
    }
    
    hideTypingIndicator() {
        const typingIndicator = document.getElementById('typing-indicator');
        if (typingIndicator) {
            typingIndicator.remove();
        }
    }
    
    createCodeExecutionResult(code, result, error = null) {
        const container = document.createElement('div');
        container.className = 'code-execution-result';
        
        // Code block
        const codeHeader = document.createElement('strong');
        codeHeader.innerHTML = '<i class="fas fa-code me-2"></i>Executed Code:';
        
        const codeBlock = document.createElement('pre');
        codeBlock.className = 'code-block mt-2';
        codeBlock.textContent = code;
        
        container.appendChild(codeHeader);
        container.appendChild(codeBlock);
        
        // Result or error
        if (error) {
            const errorHeader = document.createElement('strong');
            errorHeader.className = 'text-danger mt-3 d-block';
            errorHeader.innerHTML = '<i class="fas fa-exclamation-triangle me-2"></i>Error:';
            
            const errorBlock = document.createElement('pre');
            errorBlock.className = 'bg-danger text-white p-2 mt-2';
            errorBlock.textContent = error;
            
            container.appendChild(errorHeader);
            container.appendChild(errorBlock);
        } else {
            const resultHeader = document.createElement('strong');
            resultHeader.className = 'text-success mt-3 d-block';
            resultHeader.innerHTML = '<i class="fas fa-check me-2"></i>Result:';
            
            const resultBlock = document.createElement('pre');
            resultBlock.className = 'bg-success text-white p-2 mt-2';
            resultBlock.textContent = result || 'Code executed successfully';
            
            container.appendChild(resultHeader);
            container.appendChild(resultBlock);
        }
        
        return container;
    }
}

// Initialize UI Manager
window.ui = new UIManager();