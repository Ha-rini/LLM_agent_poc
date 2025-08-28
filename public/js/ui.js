// UI utilities for the LLM Agent POC

class UI {
    static showAlert(message, type = 'danger', autoHide = true) {
        const alertContainer = document.getElementById('alertContainer');
        const alertId = 'alert-' + Date.now();
        
        const alertHtml = `
            <div class="alert alert-${type} alert-dismissible fade show" role="alert" id="${alertId}">
                ${message}
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
            </div>
        `;
        
        alertContainer.insertAdjacentHTML('beforeend', alertHtml);
        
        if (autoHide && type !== 'danger') {
            setTimeout(() => {
                const alert = document.getElementById(alertId);
                if (alert) {
                    const bsAlert = new bootstrap.Alert(alert);
                    bsAlert.close();
                }
            }, 5000);
        }
    }

    static addMessage(content, type = 'agent', isHtml = false) {
        const chatContainer = document.getElementById('chatContainer');
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}-message`;
        
        if (isHtml) {
            messageDiv.innerHTML = content;
        } else {
            messageDiv.textContent = content;
        }
        
        chatContainer.appendChild(messageDiv);
        chatContainer.scrollTop = chatContainer.scrollHeight;
        
        return messageDiv;
    }

    static addUserMessage(message) {
        return this.addMessage(message, 'user');
    }

    static addAgentMessage(message, isHtml = false) {
        return this.addMessage(message, 'agent', isHtml);
    }

    static addToolCallMessage(toolName, args) {
        const content = `🔧 Calling tool: ${toolName}\nArguments: ${JSON.stringify(args, null, 2)}`;
        return this.addMessage(content, 'tool-call');
    }

    static addToolResultMessage(toolName, result) {
        let content;
        if (typeof result === 'object') {
            content = `✅ Tool result (${toolName}):\n${JSON.stringify(result, null, 2)}`;
        } else {
            content = `✅ Tool result (${toolName}):\n${result}`;
        }
        return this.addMessage(content, 'tool-result');
    }

    static addCodeBlock(code, result = null, error = null) {
        const codeHtml = `
            <div class="code-block">
                <strong>Code:</strong>
                <pre><code>${this.escapeHtml(code)}</code></pre>
            </div>
            ${result ? `<div class="code-result"><strong>Result:</strong><pre>${this.escapeHtml(result)}</pre></div>` : ''}
            ${error ? `<div class="code-error"><strong>Error:</strong><pre>${this.escapeHtml(error)}</pre></div>` : ''}
        `;
        return this.addMessage(codeHtml, 'agent', true);
    }

    static escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    static setLoading(isLoading) {
        const sendButton = document.getElementById('sendButton');
        const sendSpinner = document.getElementById('sendSpinner');
        const userInput = document.getElementById('userInput');
        
        if (isLoading) {
            sendButton.disabled = true;
            userInput.disabled = true;
            sendSpinner.classList.remove('d-none');
            sendButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Processing...';
        } else {
            sendButton.disabled = false;
            userInput.disabled = false;
            sendSpinner.classList.add('d-none');
            sendButton.textContent = 'Send';
        }
    }

    static clearChat() {
        const chatContainer = document.getElementById('chatContainer');
        chatContainer.innerHTML = `
            <div class="text-muted text-center">
                <p>Chat cleared. Start a new conversation!</p>
            </div>
        `;
    }

    static addProcessStep(title, content, status = 'analyzing') {
        const stepHtml = `
            <div class="process-step ${status}">
                <div class="step-title">📋 ${title}</div>
                <div class="step-content">${this.escapeHtml(content)}</div>
            </div>
        `;
        return this.addMessage(stepHtml, 'agent', true);
    }

    static updateProcessStep(element, title, content, status = 'completed') {
        const statusIcons = {
            analyzing: '🤔',
            executing: '⚙️',
            completed: '✅',
            error: '❌'
        };
        
        element.className = `process-step ${status}`;
        element.innerHTML = `
            <div class="step-title">${statusIcons[status]} ${title}</div>
            <div class="step-content">${this.escapeHtml(content)}</div>
        `;
    }

    static setServerStatus(online = false, loading = false) {
        const statusIndicator = document.getElementById('serverStatus');
        const statusText = document.getElementById('serverStatusText');
        
        statusIndicator.className = 'status-indicator';
        
        if (loading) {
            statusIndicator.classList.add('loading');
            statusText.textContent = 'Connecting...';
        } else if (online) {
            statusIndicator.classList.add('online');
            statusText.textContent = 'Server online';
        } else {
            statusText.textContent = 'Server offline';
        }
    }

    static updateToolsList(tools) {
        const toolsList = document.getElementById('toolsList');
        
        if (!tools || tools.length === 0) {
            toolsList.innerHTML = '<div class="text-muted">No tools available</div>';
            return;
        }

        const toolsHtml = tools.map(tool => {
            const available = tool.function.available;
            const statusClass = available ? 'tool-available' : 'tool-unavailable';
            const statusIcon = available ? '✅' : '❌';
            
            return `
                <div class="tool-item">
                    <div>
                        <strong>${tool.function.name}</strong>
                        <div class="small text-muted">${tool.function.description}</div>
                    </div>
                    <div class="${statusClass}">${statusIcon}</div>
                </div>
            `;
        }).join('');

        toolsList.innerHTML = toolsHtml;
    }

    static updateProvidersList(providers) {
        const providerSelect = document.getElementById('providerSelect');
        
        if (!providers || providers.length === 0) {
            providerSelect.innerHTML = '<option value="">No providers available</option>';
            providerSelect.disabled = true;
            return;
        }

        providerSelect.innerHTML = providers.map(provider => 
            `<option value="${provider.name}">${provider.name.toUpperCase()}</option>`
        ).join('');
        
        providerSelect.disabled = false;
        
        // Auto-select first available provider
        if (providers.length > 0) {
            providerSelect.value = providers[0].name;
            this.updateModelOptions(providers[0].name, providers);
        }
    }

    static updateModelOptions(providerName, providers = null) {
        const modelSelect = document.getElementById('modelSelect');
        
        if (!providers) {
            // If providers not passed, try to get current config
            const currentProvider = document.getElementById('providerSelect').value;
            // For now, use default models - in real implementation, fetch from server
            return;
        }
        
        const provider = providers.find(p => p.name === providerName);
        if (!provider) {
            modelSelect.innerHTML = '<option value="">No models available</option>';
            modelSelect.disabled = true;
            return;
        }

        modelSelect.innerHTML = provider.models.map(model => 
            `<option value="${model}">${model}</option>`
        ).join('');
        
        modelSelect.disabled = false;
    }

    static enableChat(enabled = true) {
        const userInput = document.getElementById('userInput');
        const sendButton = document.getElementById('sendButton');
        
        userInput.disabled = !enabled;
        sendButton.disabled = !enabled;
        
        if (enabled) {
            userInput.placeholder = "Ask me anything... I can search, run code, and more!";
        } else {
            userInput.placeholder = "Server not available. Please check configuration.";
        }
    }

    static saveConfiguration() {
        // In the new architecture, configuration is managed server-side
        // This method now just saves UI preferences
        const config = {
            provider: document.getElementById('providerSelect').value,
            model: document.getElementById('modelSelect').value
        };

        localStorage.setItem('llmAgentUIConfig', JSON.stringify(config));
        this.showAlert('UI preferences saved!', 'success');
        
        return config;
    }

    static loadConfiguration() {
        const saved = localStorage.getItem('llmAgentUIConfig');
        if (saved) {
            const config = JSON.parse(saved);
            
            // Apply saved preferences after server config loads
            setTimeout(() => {
                if (document.getElementById('providerSelect').value) {
                    document.getElementById('providerSelect').value = config.provider || '';
                }
                if (document.getElementById('modelSelect').value) {
                    document.getElementById('modelSelect').value = config.model || '';
                }
            }, 1000);
            
            return config;
        }
        return null;
    }
}