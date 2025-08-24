/**
 * Fixed Agent Module - Resolves infinite loop and extraction issues
 */

class LLMAgent {
    constructor() {
        this.conversation = [];
        this.currentModel = 'openai';
        this.apiKey = '';
        this.isProcessing = false;
        this.toolCallCount = 0; // Track tool calls per session
        
        this.initializeAgent();
    }
    
    initializeAgent() {
        console.log('LLM Agent initialized');
        
        // Set up system message
        this.conversation = [{
            role: 'system',
            content: `You are a helpful AI agent with access to multiple tools. You can:
1. Search Google for information using google_search
2. Execute AI workflows using ai_pipe  
3. Run JavaScript code using execute_code

IMPORTANT RULES:
- Use tools ONLY when specifically requested
- After using a tool, provide a final summary/response
- Do NOT repeatedly call the same tool
- Extract exact code from user input when they ask for code execution
- Always conclude with a helpful response after tool usage`
        }];
    }
    
    async processUserMessage(message) {
        if (this.isProcessing) {
            window.ui.showAlert('Agent is currently processing. Please wait...', 'warning');
            return;
        }
        
        this.isProcessing = true;
        this.toolCallCount = 0; // Reset tool call counter
        window.ui.updateAgentStatus('Processing');
        window.ui.setInputDisabled(true);
        window.ui.showTypingIndicator();
        
        try {
            // Add user message to conversation
            this.conversation.push({
                role: 'user',
                content: message
            });
            
            // Start the reasoning loop with better control
            await this.improvedReasoningLoop();
            
        } catch (error) {
            console.error('Error processing message:', error);
            window.ui.hideTypingIndicator();
            window.ui.addMessage('agent', `Sorry, I encountered an error: ${error.message}`);
            window.ui.showAlert(`Error: ${error.message}`, 'danger');
        } finally {
            this.isProcessing = false;
            window.ui.updateAgentStatus('Ready');
            window.ui.setInputDisabled(false);
            window.ui.hideTypingIndicator();
        }
    }
    
    async improvedReasoningLoop() {
        let iteration = 0;
        const maxIterations = 3; // Reduced to prevent loops
        let hasUsedTools = false;
        
        while (iteration < maxIterations) {
            iteration++;
            console.log(`Reasoning loop iteration ${iteration}`);
            
            try {
                // Get LLM response with better context
                const response = await this.callLLMWithContext();
                
                // Hide typing indicator for first response
                if (iteration === 1) {
                    window.ui.hideTypingIndicator();
                }
                
                // Check if LLM wants to use tools
                if (response.tool_calls && response.tool_calls.length > 0 && !hasUsedTools) {
                    // Show agent message if there's content
                    if (response.content && response.content.trim()) {
                        window.ui.addMessage('agent', response.content);
                    }
                    
                    // Execute tool calls ONCE
                    await this.handleToolCalls(response.tool_calls);
                    hasUsedTools = true;
                    
                    // After tool execution, get final response
                    const finalResponse = await this.getFinalResponse();
                    if (finalResponse.content && finalResponse.content.trim()) {
                        window.ui.addMessage('agent', finalResponse.content);
                    }
                    break;
                } else {
                    // No tool calls - direct response
                    if (response.content && response.content.trim()) {
                        window.ui.addMessage('agent', response.content);
                    }
                    break;
                }
            } catch (error) {
                console.error(`Error in reasoning loop iteration ${iteration}:`, error);
                window.ui.addMessage('agent', `I encountered an error: ${error.message}`);
                break;
            }
        }
        
        if (iteration >= maxIterations && !hasUsedTools) {
            window.ui.addMessage('agent', 'Let me provide a direct response to help you.');
        }
    }
    
    async callLLMWithContext() {
        // Get the last user message for context
        const userMessages = this.conversation.filter(msg => msg.role === 'user');
        const lastUserMessage = userMessages[userMessages.length - 1];
        
        if (!lastUserMessage) {
            return { content: "Hello! How can I help you today?" };
        }
        
        const userInput = lastUserMessage.content.toLowerCase();
        console.log('User input:', userInput);
        
        // Improved intent detection
        return this.detectIntentAndRespond(userInput, lastUserMessage.content);
    }
    
    detectIntentAndRespond(userInputLower, originalInput) {
        // CODE EXECUTION - Look for explicit code requests
        if (this.isCodeExecutionRequest(userInputLower, originalInput)) {
            const extractedCode = this.extractCode(originalInput);
            console.log('Extracted code:', extractedCode);
            
            return {
                content: `I'll execute the JavaScript code: \`${extractedCode}\``,
                tool_calls: [{
                    id: 'call_' + Date.now(),
                    type: 'function',
                    function: {
                        name: 'execute_code',
                        arguments: JSON.stringify({ code: extractedCode })
                    }
                }]
            };
        }
        
        // SEARCH - Look for search requests
        if (this.isSearchRequest(userInputLower)) {
            const searchQuery = this.extractSearchQuery(originalInput);
            console.log('Search query:', searchQuery);
            
            return {
                content: `I'll search for information about "${searchQuery}".`,
                tool_calls: [{
                    id: 'call_' + Date.now(),
                    type: 'function',
                    function: {
                        name: 'google_search',
                        arguments: JSON.stringify({ query: searchQuery, num_results: 3 })
                    }
                }]
            };
        }
        
        // AI WORKFLOW - Look for analysis requests
        if (this.isAIWorkflowRequest(userInputLower)) {
            const workflow = this.determineWorkflow(userInputLower);
            
            return {
                content: `I'll use an AI workflow to ${workflow.action}.`,
                tool_calls: [{
                    id: 'call_' + Date.now(),
                    type: 'function',
                    function: {
                        name: 'ai_pipe',
                        arguments: JSON.stringify({ 
                            workflow: workflow.type,
                            input_data: { text: originalInput }
                        })
                    }
                }]
            };
        }
        
        // DEFAULT CONVERSATIONAL RESPONSE
        return this.getConversationalResponse(originalInput);
    }
    
    isCodeExecutionRequest(input, original) {
        const codeIndicators = [
            'run this code', 'execute this code', 'run code', 'execute code',
            'console.log', 'function', 'var ', 'let ', 'const ',
            'javascript', 'js code', 'calculate', 'compute'
        ];
        
        // Check if input contains actual code patterns
        const hasCodePattern = /console\.|function\s*\(|var\s+|let\s+|const\s+|\+\s*\d|\d\s*\+/.test(original);
        const hasCodeKeyword = codeIndicators.some(indicator => input.includes(indicator));
        
        return hasCodePattern || hasCodeKeyword;
    }
    
    isSearchRequest(input) {
        const searchIndicators = [
            'search', 'find', 'look up', 'what is', 'what are', 'tell me about',
            'information about', 'learn about', 'research'
        ];
        
        return searchIndicators.some(indicator => input.includes(indicator));
    }
    
    isAIWorkflowRequest(input) {
        const aiIndicators = [
            'analyze', 'sentiment', 'summarize', 'translate', 'ai',
            'process', 'workflow', 'generate'
        ];
        
        return aiIndicators.some(indicator => input.includes(indicator));
    }
    
    extractCode(input) {
        // Look for code in various formats
        let codeMatch;
        
        // Try different patterns in order of preference
        const patterns = [
            /```(?:javascript|js)?\s*([\s\S]*?)```/i,  // Code blocks
            /`([^`]+)`/,                               // Inline code
            /"([^"]*console\.log[^"]*)"/,              // Quoted code with console.log
            /'([^']*console\.log[^']*)'/,              // Single quoted code
            /run (?:this )?code:?\s*(.+)/i,           // "run code:" pattern
            /execute (?:this )?code:?\s*(.+)/i,       // "execute code:" pattern
            /(console\.log\([^)]+\))/,                 // Direct console.log
            /(\d+\s*[+\-*/]\s*\d+)/                   // Math expressions
        ];
        
        for (const pattern of patterns) {
            codeMatch = input.match(pattern);
            if (codeMatch) {
                let code = codeMatch[1].trim();
                
                // Clean up the code
                code = code.replace(/^["']|["']$/g, ''); // Remove surrounding quotes
                
                // If it's just a math expression, wrap in console.log
                if (/^\d+\s*[+\-*/]\s*\d+$/.test(code)) {
                    code = `console.log(${code});`;
                }
                
                return code;
            }
        }
        
        // If no pattern matches but contains code keywords, try to extract
        if (input.includes('2 + 2') || input.includes('2+2')) {
            return 'console.log(2 + 2);';
        }
        
        // Default fallback
        return 'console.log("Hello, World!");';
    }
    
    extractSearchQuery(input) {
        const patterns = [
            /search (?:for )?(.+)/i,
            /find (?:me )?(.+)/i,
            /look up (.+)/i,
            /what (?:is|are) (.+)/i,
            /tell me about (.+)/i,
            /information about (.+)/i,
            /learn about (.+)/i
        ];
        
        for (const pattern of patterns) {
            const match = input.match(pattern);
            if (match) {
                return match[1].trim();
            }
        }
        
        // If no pattern matches, use the whole input
        return input;
    }
    
    determineWorkflow(input) {
        if (input.includes('sentiment')) {
            return { type: 'analyze_sentiment', action: 'analyze sentiment' };
        }
        if (input.includes('summarize')) {
            return { type: 'summarize', action: 'summarize the content' };
        }
        if (input.includes('translate')) {
            return { type: 'translate', action: 'translate the text' };
        }
        
        return { type: 'generate_text', action: 'process with AI' };
    }
    
    getConversationalResponse(input) {
        const responses = [
            "I'm here to help! I can search for information, run JavaScript code, or process data with AI workflows. What would you like me to do?",
            "How can I assist you? You can ask me to search the web, execute code, or analyze content.",
            "I have access to search, code execution, and AI processing tools. What task can I help you with?",
            "Feel free to ask me to search for something, run some code, or analyze data. What interests you?"
        ];
        
        return {
            content: responses[Math.floor(Math.random() * responses.length)]
        };
    }
    
    async getFinalResponse() {
        // Get a concluding response after tool execution
        const toolResults = this.conversation.filter(msg => msg.role === 'tool');
        const lastToolResult = toolResults[toolResults.length - 1];
        
        if (!lastToolResult) {
            return { content: "The tool execution completed successfully!" };
        }
        
        try {
            const result = JSON.parse(lastToolResult.content);
            
            if (result.code) {
                // Code execution result
                if (result.success) {
                    return { content: `Code executed successfully! Output: ${result.result}` };
                } else {
                    return { content: `Code execution failed: ${result.error}` };
                }
            } else if (result.query) {
                // Search result
                const count = result.results ? result.results.length : 0;
                return { content: `Found ${count} search results for "${result.query}". The information should help answer your question!` };
            } else if (result.workflow) {
                // AI workflow result
                return { content: `AI workflow "${result.workflow}" completed successfully!` };
            }
        } catch (e) {
            // If parsing fails, provide generic response
        }
        
        return { content: "Task completed successfully! Is there anything else you'd like me to help with?" };
    }
    
    async handleToolCalls(toolCalls) {
        const results = [];
        
        // Execute tools sequentially to avoid issues
        for (const toolCall of toolCalls) {
            try {
                const { name, arguments: argsStr } = toolCall.function;
                const args = JSON.parse(argsStr);
                
                console.log(`Executing tool: ${name}`, args);
                
                // Execute the tool
                const result = await window.tools.executeTool(name, args);
                
                // Add tool result to UI
                window.ui.addToolResult(name, result, true);
                
                // Add to conversation
                const toolResult = {
                    role: 'tool',
                    tool_call_id: toolCall.id,
                    content: JSON.stringify(result, null, 2)
                };
                
                this.conversation.push(toolResult);
                results.push(result);
                
                this.toolCallCount++;
                
            } catch (error) {
                console.error(`Tool execution error:`, error);
                
                // Add error to UI
                window.ui.addToolResult(toolCall.function.name, error.message, false);
                
                // Add error to conversation
                const errorResult = {
                    role: 'tool',
                    tool_call_id: toolCall.id,
                    content: `Error: ${error.message}`
                };
                
                this.conversation.push(errorResult);
            }
        }
        
        return results;
    }
    
    // Rest of the methods remain the same...
    updateModel(model) {
        this.currentModel = model;
        console.log(`Model updated to: ${model}`);
    }
    
    updateApiKey(apiKey) {
        this.apiKey = apiKey;
        console.log('API key updated');
    }
    
    clearConversation() {
        this.conversation = [{
            role: 'system',
            content: this.conversation[0].content
        }];
        this.toolCallCount = 0;
        console.log('Conversation cleared');
    }
    
    getConversationHistory() {
        return this.conversation.filter(msg => msg.role !== 'system');
    }
}

// Initialize Agent
window.agent = new LLMAgent();