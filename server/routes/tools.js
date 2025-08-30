// Tool API routes
const express = require('express');
const axios = require('axios');
const { body, validationResult } = require('express-validator');
const { config } = require('../config/config');

// Try to import vm2, fall back to built-in vm if not available
let VM;
try {
    const vm2 = require('vm2');
    VM = vm2.VM;
} catch (error) {
    console.warn('vm2 not available, using built-in vm module (less secure)');
    VM = null;
}

const router = express.Router();

// Tool execution endpoint
router.post('/execute', [
    body('toolName').isString().withMessage('Tool name is required'),
    body('arguments').isObject().withMessage('Arguments must be an object')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                error: 'Validation failed',
                details: errors.array()
            });
        }

        const { toolName, arguments: args } = req.body;

        let result;
        switch (toolName) {
            case 'google_search':
                result = await executeGoogleSearch(args);
                break;
            case 'execute_javascript':
                result = await executeJavaScript(args);
                break;
            case 'aipipe_request':
                result = await executeAipipeRequest(args);
                break;
            default:
                return res.status(400).json({
                    error: `Unknown tool: ${toolName}`
                });
        }

        res.json({
            toolName,
            arguments: args,
            result,
            success: true
        });

    } catch (error) {
        console.error(`Tool execution error (${req.body.toolName}):`, error.message);
        
        res.status(500).json({
            toolName: req.body.toolName,
            arguments: req.body.arguments,
            error: error.message,
            success: false
        });
    }
});

// Google Search implementation
async function executeGoogleSearch(args) {
    if (!config.tools.google.apiKey || !config.tools.google.cseId) {
        throw new Error('Google Search requires API key and Custom Search Engine ID to be configured');
    }

    const { query, num_results = 5 } = args;
    
    const url = 'https://www.googleapis.com/customsearch/v1';
    const params = {
        key: config.tools.google.apiKey,
        cx: config.tools.google.cseId,
        q: query,
        num: Math.min(num_results, 10) // Limit to max 10 results
    };

    const response = await axios.get(url, { params });
    
    const results = response.data.items ? response.data.items.map(item => ({
        title: item.title,
        link: item.link,
        snippet: item.snippet
    })) : [];

    return {
        query: query,
        results: results,
        totalResults: response.data.searchInformation?.totalResults || 0
    };
}

// JavaScript execution implementation with better security
async function executeJavaScript(args) {
    const { code } = args;
    
    // Enhanced security: check for dangerous patterns
    const dangerousPatterns = [
        /require\s*\(/,
        /import\s*\(/,
        /eval\s*\(/,
        /Function\s*\(/,
        /process\./,
        /global\./,
        /window\./,
        /document\./,
        /fetch\s*\(/,
        /XMLHttpRequest/,
        /localStorage/,
        /sessionStorage/
    ];

    const hasDangerousCode = dangerousPatterns.some(pattern => pattern.test(code));
    if (hasDangerousCode) {
        throw new Error('Code contains potentially dangerous operations and cannot be executed');
    }

    try {
        // Create output collectors
        const outputs = [];
        const errors = [];
        
        // Create a more comprehensive sandbox
        const sandbox = {
            // Console methods
            console: {
                log: (...args) => outputs.push(args.map(arg => 
                    typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
                ).join(' ')),
                error: (...args) => errors.push(args.join(' ')),
                warn: (...args) => outputs.push('⚠️ ' + args.join(' ')),
                info: (...args) => outputs.push('ℹ️ ' + args.join(' '))
            },
            
            // Safe built-ins
            Math: Math,
            Date: Date,
            JSON: JSON,
            Array: Array,
            Object: Object,
            String: String,
            Number: Number,
            Boolean: Boolean,
            RegExp: RegExp,
            parseInt: parseInt,
            parseFloat: parseFloat,
            isNaN: isNaN,
            isFinite: isFinite,
            
            // Utility functions
            range: (start, end) => Array.from({length: end - start}, (_, i) => start + i),
            sum: (arr) => arr.reduce((a, b) => a + b, 0),
            avg: (arr) => arr.reduce((a, b) => a + b, 0) / arr.length,
            max: (arr) => Math.max(...arr),
            min: (arr) => Math.min(...arr),
            
            // Simple charting data helper
            createChart: (data, labels = null) => ({
                type: 'chart',
                data: data,
                labels: labels || data.map((_, i) => `Item ${i + 1}`)
            }),
            
            // Collect outputs
            _outputs: outputs,
            _errors: errors
        };

        // Use VM2 for secure execution if available
        if (VM) {
            try {
                const vm = new VM({
                    timeout: 5000,
                    sandbox: sandbox,
                    allowAsync: false
                });

                const result = vm.run(code);
                
                return {
                    code: code,
                    result: result,
                    output: outputs,
                    errors: errors,
                    success: errors.length === 0
                };
                
            } catch (vmError) {
                errors.push(vmError.message);
                return {
                    code: code,
                    result: null,
                    output: outputs,
                    errors: errors,
                    success: false
                };
            }
        } else {
            // Fallback to Function constructor (less secure but available)
            console.warn('Using fallback execution method - reduced security');
            
            try {
                const func = new Function('sandbox', `
                    with (sandbox) {
                        try {
                            return (function() {
                                ${code}
                            })();
                        } catch (e) {
                            _errors.push(e.message);
                            throw e;
                        }
                    }
                `);

                const result = func(sandbox);
                
                return {
                    code: code,
                    result: result,
                    output: outputs,
                    errors: errors,
                    success: errors.length === 0
                };
                
            } catch (error) {
                errors.push(error.message);
                return {
                    code: code,
                    result: null,
                    output: outputs,
                    errors: errors,
                    success: false
                };
            }
        }

    } catch (error) {
        return {
            code: code,
            result: null,
            output: [],
            errors: [error.message],
            success: false
        };
    }
}

// AI Pipe request implementation
async function executeAipipeRequest(args) {
    if (!config.tools.aipipe.apiKey) {
        // Return mock response if no API key is configured
        return {
            endpoint: args.endpoint,
            inputData: args.data,
            result: "AI Pipe mock response - API key not configured",
            note: "This is a mock response. Configure AIPIPE_API_KEY environment variable for real functionality."
        };
    }

    const { endpoint, data } = args;
    
    try {
        const response = await axios.post(
            `${config.tools.aipipe.baseUrl}/${endpoint}`,
            data,
            {
                headers: {
                    'Authorization': `Bearer ${config.tools.aipipe.apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: 30000 // 30 second timeout
            }
        );

        return {
            endpoint: endpoint,
            inputData: data,
            result: response.data
        };

    } catch (error) {
        if (error.response) {
            throw new Error(`AI Pipe API error: ${error.response.status} ${error.response.statusText}`);
        } else if (error.code === 'ECONNABORTED') {
            throw new Error('AI Pipe request timed out');
        } else {
            throw new Error(`AI Pipe request failed: ${error.message}`);
        }
    }
}

// Get available tools endpoint
router.get('/available', (req, res) => {
    const tools = [
        {
            type: "function",
            function: {
                name: "google_search",
                description: "Search Google for information and return snippet results",
                parameters: {
                    type: "object",
                    properties: {
                        query: {
                            type: "string",
                            description: "The search query"
                        },
                        num_results: {
                            type: "integer",
                            description: "Number of results to return (1-10)",
                            default: 5
                        }
                    },
                    required: ["query"]
                },
                available: !!(config.tools.google.apiKey && config.tools.google.cseId)
            }
        },
        {
            type: "function",
            function: {
                name: "execute_javascript",
                description: "Execute JavaScript code in a sandboxed environment and return the result",
                parameters: {
                    type: "object",
                    properties: {
                        code: {
                            type: "string",
                            description: "The JavaScript code to execute"
                        }
                    },
                    required: ["code"]
                },
                available: true
            }
        },
        {
            type: "function",
            function: {
                name: "aipipe_request",
                description: "Make a request to AI Pipe API for flexible data workflows",
                parameters: {
                    type: "object",
                    properties: {
                        endpoint: {
                            type: "string",
                            description: "The AI Pipe endpoint to call"
                        },
                        data: {
                            type: "object",
                            description: "The data to send to the endpoint"
                        }
                    },
                    required: ["endpoint", "data"]
                },
                available: !!config.tools.aipipe.apiKey
            }
        }
    ];

    res.json(tools);
});

module.exports = router;