// Core LLM Agent implementation with backend integration
// Inspired by apiagent but adapted for secure backend architecture

class LLMAgent {
    constructor() {
        this.messages = [];
        this.config = null;
        this.isProcessing = false;
        this.baseUrl = '/api/llm';
        this.currentWorkflow = null;
    }

    async initialize() {
        try {
            // Load server configuration
            await this.loadServerConfig();
            // Load available tools
            await Tools.loadAvailableTools();
            return true;
        } catch (error) {
            console.error('Agent initialization failed:', error);
            UI.showAlert(`Failed to initialize agent: ${error.message}`, 'danger');
            return false;
        }
    }

    async loadServerConfig() {
        const response = await fetch('/api/config');
        if (!response.ok) {
            throw new Error(`Failed to load server config: ${response.status}`);
        }
        
        this.config = await response.json();
        
        // Update UI with server configuration
        UI.updateProvidersList(this.config.providers);
        UI.updateToolsList(Tools.getAllTools());
        UI.setServerStatus(true);
        UI.enableChat(this.config.providers.length > 0);
        
        return this.config;
    }

    async callLLM(messages, tools, provider = null, model = null) {
        const requestBody = {
            messages: messages,
            tools: tools,
            provider: provider || this.config.defaultProvider,
            model: model || this.config.defaultModel
        };

        const response = await fetch(`${this.baseUrl}/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `LLM API error: ${response.status}`);
        }

        const data = await response.json();
        return {
            message: data.message,
            toolCalls: data.toolCalls,
            usage: data.usage,
            provider: data.provider
        };
    }

    async processMessage(userInput) {
        if (this.isProcessing) {
            UI.showAlert('Agent is currently processing. Please wait...', 'warning');
            return;
        }

        this.isProcessing = true;
        UI.setLoading(true);

        try {
            // Add user message to conversation
            this.messages.push({
                role: 'user',
                content: userInput
            });

            UI.addUserMessage(userInput);

            // Create a workflow tracking system (inspired by apiagent)
            this.currentWorkflow = {
                originalQuery: userInput,
                steps: [],
                startTime: Date.now()
            };

            // Add system message for better tool usage (apiagent-style)
            if (this.messages.length === 1) {
                this.messages.unshift({
                    role: 'system',
                    content: `You are a helpful AI agent with access to multiple tools. When a user asks a question:

1. First, analyze what information or computation is needed
2. Break down complex queries into steps
3. Use tools strategically to gather information or perform calculations
4. Provide clear explanations of what you're doing
5. Present results in a user-friendly format

Available tools:
- google_search: Search for current information on the web
- execute_javascript: Run JavaScript code for calculations, data processing, or simple visualizations  
- aipipe_request: Execute AI workflows for complex data processing

For search queries, be specific and use good keywords. For code execution, write clean, commented code that produces useful output.`
                });
            }

            // Main reasoning loop with step tracking
            let maxIterations = 10;
            let iterations = 0;

            while (iterations < maxIterations) {
                iterations++;

                // Get current provider and model from UI
                const provider = document.getElementById('providerSelect')?.value || this.config.defaultProvider;
                const model = document.getElementById('modelSelect')?.value || this.config.defaultModel;

                // Show thinking step (apiagent-style)
                const thinkingStep = UI.addProcessStep(
                    `Step ${iterations}: Analyzing request`,
                    'Thinking about how to help you...',
                    'analyzing'
                );

                try {
                    // Call LLM with current messages and available tools
                    const { message, toolCalls, usage, provider: usedProvider } = await this.callLLM(
                        this.messages,
                        Tools.getAvailableTools(),
                        provider,
                        model
                    );

                    // Update thinking step
                    UI.updateProcessStep(
                        thinkingStep,
                        `Step ${iterations}: Analysis complete (${usedProvider})`,
                        message.content || 'Planning tool usage...',
                        'completed'
                    );

                    // Add assistant message to conversation
                    this.messages.push(message);

                    // Show agent output if there is any
                    if (message.content && message.content.trim()) {
                        UI.addAgentMessage(message.content);
                    }

                    // Track this step in workflow
                    this.currentWorkflow.steps.push({
                        iteration: iterations,
                        type: 'reasoning',
                        content: message.content,
                        toolCalls: toolCalls?.length || 0,
                        timestamp: Date.now()
                    });

                    // If there are tool calls, execute them
                    if (toolCalls && toolCalls.length > 0) {
                        console.log(`Executing ${toolCalls.length} tool call(s)...`);
                        
                        // Show tool execution step
                        const toolStep = UI.addProcessStep(
                            `Step ${iterations}: Executing ${toolCalls.length} tool(s)`,
                            toolCalls.map(tc => tc.function.name).join(', '),
                            'executing'
                        );

                        // Add tool calls to message history
                        this.messages.push({
                            role: 'assistant',
                            content: null,
                            tool_calls: toolCalls
                        });

                        // Execute tools with workflow tracking
                        const toolResults = await this.executeToolsWithTracking(toolCalls);

                        // Update tool execution step
                        UI.updateProcessStep(
                            toolStep,
                            `Step ${iterations}: Tools executed`,
                            `Completed: ${toolResults.filter(r => !r.content.startsWith('Error')).length}/${toolResults.length} tools`,
                            'completed'
                        );

                        // Add tool results to conversation
                        toolResults.forEach(result => {
                            this.messages.push(result);
                        });

                        // Continue the loop to let LLM process results
                        continue;
                    } else {
                        // No more tool calls, agent is done
                        break;
                    }
                } catch (error) {
                    UI.updateProcessStep(
                        thinkingStep,
                        `Step ${iterations}: Error occurred`,
                        error.message,
                        'error'
                    );
                    throw error;
                }
            }

            if (iterations >= maxIterations) {
                UI.showAlert('Maximum iterations reached. The agent may need more steps to complete this task.', 'warning');
            }

            // Show workflow summary (apiagent-style)
            this.showWorkflowSummary();

        } catch (error) {
            console.error('Agent processing error:', error);
            UI.showAlert(`Error: ${error.message}`, 'danger');
            
            // Add error message to conversation
            UI.addAgentMessage(`I encountered an error: ${error.message}. Please try again or rephrase your request.`);
        } finally {
            this.isProcessing = false;
            UI.setLoading(false);
            this.currentWorkflow = null;
        }
    }

    async executeToolsWithTracking(toolCalls) {
        const results = [];
        
        // Execute tools (potentially in parallel for better performance)
        const toolPromises = toolCalls.map(async (toolCall) => {
            const startTime = Date.now();
            
            try {
                const result = await Tools.executeToolCall(toolCall);
                
                // Track tool execution
                this.currentWorkflow.steps.push({
                    type: 'tool_execution',
                    toolName: toolCall.function.name,
                    arguments: toolCall.function.arguments,
                    success: true,
                    executionTime: Date.now() - startTime,
                    timestamp: Date.now()
                });
                
                return result;
            } catch (error) {
                // Track failed tool execution
                this.currentWorkflow.steps.push({
                    type: 'tool_execution',
                    toolName: toolCall.function.name,
                    arguments: toolCall.function.arguments,
                    success: false,
                    error: error.message,
                    executionTime: Date.now() - startTime,
                    timestamp: Date.now()
                });
                
                return {
                    tool_call_id: toolCall.id,
                    role: "tool",
                    name: toolCall.function.name,
                    content: `Error: ${error.message}`
                };
            }
        });

        const toolResults = await Promise.all(toolPromises);
        return toolResults;
    }

    showWorkflowSummary() {
        if (!this.currentWorkflow) return;

        const duration = Date.now() - this.currentWorkflow.startTime;
        const totalSteps = this.currentWorkflow.steps.length;
        const toolExecutions = this.currentWorkflow.steps.filter(s => s.type === 'tool_execution').length;
        const successfulTools = this.currentWorkflow.steps.filter(s => s.type === 'tool_execution' && s.success).length;

        const summaryHtml = `
            <div class="workflow-summary mt-3 p-3 bg-light border rounded">
                <h6>📊 Workflow Summary</h6>
                <div class="row">
                    <div class="col-md-3">
                        <strong>Duration:</strong><br>
                        <span class="text-muted">${(duration / 1000).toFixed(1)}s</span>
                    </div>
                    <div class="col-md-3">
                        <strong>Steps:</strong><br>
                        <span class="text-muted">${totalSteps}</span>
                    </div>
                    <div class="col-md-3">
                        <strong>Tools Used:</strong><br>
                        <span class="text-muted">${toolExecutions}</span>
                    </div>
                    <div class="col-md-3">
                        <strong>Success Rate:</strong><br>
                        <span class="text-muted">${toolExecutions > 0 ? Math.round((successfulTools / toolExecutions) * 100) : 100}%</span>
                    </div>
                </div>
            </div>
        `;

        UI.addMessage(summaryHtml, 'agent', true);
    }

    // Enhanced query processing inspired by apiagent
    async processComplexQuery(userInput) {
        // This method could break down complex queries into sub-queries
        // and execute them in sequence, similar to apiagent's approach
        
        const queryAnalysis = this.analyzeQuery(userInput);
        
        if (queryAnalysis.requiresMultipleSteps) {
            UI.addAgentMessage(`I'll break this down into ${queryAnalysis.steps.length} steps:`);
            
            for (let i = 0; i < queryAnalysis.steps.length; i++) {
                const step = queryAnalysis.steps[i];
                UI.addAgentMessage(`**Step ${i + 1}:** ${step.description}`);
                
                // Process each step
                await this.processMessage(step.query);
            }
        } else {
            // Process as single query
            await this.processMessage(userInput);
        }
    }

    analyzeQuery(query) {
        // Simple query analysis - could be enhanced with more sophisticated NLP
        const lowerQuery = query.toLowerCase();
        
        // Check for multiple requests
        const multipleIndicators = [' and ', ' then ', ' also ', ' additionally ', ' furthermore '];
        const hasMultipleSteps = multipleIndicators.some(indicator => lowerQuery.includes(indicator));
        
        if (hasMultipleSteps) {
            // Split query into steps (simplified)
            const steps = query.split(/\s+(?:and|then|also|additionally|furthermore)\s+/i)
                .map((step, index) => ({
                    description: step.trim(),
                    query: step.trim(),
                    order: index + 1
                }));
            
            return {
                requiresMultipleSteps: true,
                steps: steps,
                complexity: 'high'
            };
        }
        
        return {
            requiresMultipleSteps: false,
            steps: [{ description: query, query: query, order: 1 }],
            complexity: 'simple'
        };
    }

    clearConversation() {
        this.messages = [];
        UI.clearChat();
        
        // Reset workflow tracking
        this.currentWorkflow = null;
        
        UI.showAlert('Conversation cleared!', 'success');
    }

    // Export conversation (useful for debugging and analysis)
    exportConversation() {
        const exportData = {
            timestamp: new Date().toISOString(),
            messages: this.messages,
            config: this.config,
            workflows: this.currentWorkflow
        };
        
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `llm-agent-conversation-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        UI.showAlert('Conversation exported!', 'success');
    }
}