// Client-side tool management for LLM Agent POC (Backend Version)

class Tools {
    static availableTools = [];
    static baseUrl = '/api/tools';

    static async loadAvailableTools() {
        try {
            const response = await fetch(`${this.baseUrl}/available`);
            if (!response.ok) {
                throw new Error(`Failed to load tools: ${response.status}`);
            }
            
            this.availableTools = await response.json();
            return this.availableTools;
        } catch (error) {
            console.error('Error loading available tools:', error);
            UI.showAlert(`Error loading tools: ${error.message}`, 'warning');
            return [];
        }
    }

    static getAvailableTools() {
        // Return tools in OpenAI format, filtering out unavailable ones
        return this.availableTools.filter(tool => tool.function.available);
    }

    static getAllTools() {
        // Return all tools regardless of availability (for UI display)
        return this.availableTools;
    }

    static async executeToolCall(toolCall) {
        const { name, arguments: args } = toolCall.function;
        
        try {
            const parsedArgs = typeof args === 'string' ? JSON.parse(args) : args;
            
            // Show tool execution in UI
            UI.addToolCallMessage(name, parsedArgs);
            
            // Execute tool via backend API
            const response = await fetch(`${this.baseUrl}/execute`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    toolName: name,
                    arguments: parsedArgs
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || `Tool execution failed: ${response.status}`);
            }

            const result = await response.json();
            
            // Show result in UI with special handling for different tool types
            this.displayToolResult(name, result.result, parsedArgs);
            
            // Return in the format expected by the LLM
            return {
                tool_call_id: toolCall.id,
                role: "tool",
                name: name,
                content: JSON.stringify(result.result)
            };
            
        } catch (error) {
            console.error(`Tool execution error (${name}):`, error);
            
            const errorResult = `Error executing ${name}: ${error.message}`;
            UI.addToolResultMessage(name, errorResult);
            
            return {
                tool_call_id: toolCall.id,
                role: "tool",
                name: name,
                content: errorResult
            };
        }
    }

    static displayToolResult(toolName, result, args) {
        switch (toolName) {
            case 'google_search':
                this.displaySearchResult(result);
                break;
            case 'execute_javascript':
                this.displayCodeResult(result, args.code);
                break;
            case 'aipipe_request':
                this.displayAipipeResult(result);
                break;
            default:
                UI.addToolResultMessage(toolName, result);
        }
    }

    static displaySearchResult(result) {
        if (result.results && result.results.length > 0) {
            const searchHtml = `
                <div class="search-results">
                    <h6>🔍 Search Results for "${result.query}" (${result.totalResults} total)</h6>
                    ${result.results.map((item, index) => `
                        <div class="search-item mb-3">
                            <h6><a href="${item.link}" target="_blank">${item.title}</a></h6>
                            <p class="text-muted small">${item.snippet}</p>
                        </div>
                    `).join('')}
                </div>
            `;
            UI.addMessage(searchHtml, 'tool-result', true);
        } else {
            UI.addToolResultMessage('google_search', `No results found for "${result.query}"`);
        }
    }

    static displayCodeResult(result, code) {
        const { output, errors, success } = result;
        
        let outputText = '';
        if (output && output.length > 0) {
            outputText += output.join('\n');
        }
        if (result.result !== undefined && result.result !== null) {
            outputText += (outputText ? '\n' : '') + `Return value: ${result.result}`;
        }
        
        const errorText = errors && errors.length > 0 ? errors.join('\n') : null;
        
        UI.addCodeBlock(code, outputText || 'No output', errorText);
    }

    static displayAipipeResult(result) {
        if (result.note) {
            // Mock response
            const mockHtml = `
                <div class="aipipe-result">
                    <h6>🔧 AI Pipe Response (Mock)</h6>
                    <p><strong>Endpoint:</strong> ${result.endpoint}</p>
                    <p><strong>Result:</strong> ${result.result}</p>
                    <div class="alert alert-info small">
                        ${result.note}
                    </div>
                </div>
            `;
            UI.addMessage(mockHtml, 'tool-result', true);
        } else {
            UI.addToolResultMessage('aipipe_request', result);
        }
    }

    // Validation helper
    static validateToolCall(toolCall) {
        if (!toolCall.function || !toolCall.function.name) {
            throw new Error('Invalid tool call: missing function name');
        }

        const availableToolNames = this.getAvailableTools().map(t => t.function.name);
        if (!availableToolNames.includes(toolCall.function.name)) {
            throw new Error(`Invalid tool call: ${toolCall.function.name} is not available`);
        }

        return true;
    }

    // API-specific search helpers (inspired by apiagent)
    static generateSearchQuery(userQuestion) {
        // Extract key terms from user question for better search results
        const stopWords = ['what', 'how', 'when', 'where', 'why', 'who', 'is', 'are', 'can', 'could', 'would', 'should'];
        const words = userQuestion.toLowerCase().split(' ');
        const keyWords = words.filter(word => 
            word.length > 2 && 
            !stopWords.includes(word) && 
            !/^\d+$/.test(word)
        );
        
        return keyWords.slice(0, 5).join(' '); // Limit to 5 key terms
    }

    // Code generation helper (inspired by apiagent)
    static generateCodeFromQuery(query, searchResults = null) {
        // This would be enhanced to generate more sophisticated code
        // based on the user's query and available search results
        let code = `// Generated code for: ${query}\n\n`;
        
        if (searchResults) {
            code += `// Using search results about: ${searchResults.query}\n`;
            code += `const searchResults = ${JSON.stringify(searchResults.results, null, 2)};\n\n`;
            code += `// Process results\n`;
            code += `console.log('Found', searchResults.length, 'results');\n`;
            code += `searchResults.forEach((result, index) => {\n`;
            code += `    console.log(\`\${index + 1}. \${result.title}\`);\n`;
            code += `});\n`;
        } else {
            code += `console.log('Processing query: ${query}');\n`;
        }
        
        return code;
    }

    // Multi-step workflow execution (inspired by apiagent)
    static async executeWorkflow(steps) {
        const results = [];
        
        for (const step of steps) {
            try {
                const stepResult = await this.executeToolCall(step);
                results.push(stepResult);
                
                // Add a small delay between steps
                await new Promise(resolve => setTimeout(resolve, 500));
                
            } catch (error) {
                console.error('Workflow step failed:', error);
                results.push({
                    tool_call_id: step.id,
                    role: "tool",
                    name: step.function.name,
                    content: `Workflow step failed: ${error.message}`
                });
            }
        }
        
        return results;
    }
}