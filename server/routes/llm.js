// LLM API routes
const express = require('express');
const axios = require('axios');
const { body, validationResult } = require('express-validator');
const { config } = require('../config/config');

const router = express.Router();

// Validation middleware
const validateChatRequest = [
    body('messages').isArray().withMessage('Messages must be an array'),
    body('messages.*.role').isIn(['user', 'assistant', 'system', 'tool']).withMessage('Invalid message role'),
    body('messages.*.content').optional().isString().withMessage('Message content must be a string'),
    body('provider').optional().isIn(['openai', 'anthropic', 'groq']).withMessage('Invalid provider'),
    body('model').optional().isString().withMessage('Model must be a string'),
    body('tools').optional().isArray().withMessage('Tools must be an array')
];

// Chat completion endpoint
router.post('/chat', validateChatRequest, async (req, res) => {
    try {
        // Check validation results
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                error: 'Validation failed',
                details: errors.array()
            });
        }

        const { messages, provider = config.llm.defaults.provider, model, tools = [] } = req.body;

        // Check if provider is available
        const providerConfig = config.llm[provider];
        if (!providerConfig || !providerConfig.apiKey) {
            return res.status(400).json({
                error: `Provider ${provider} is not configured or API key is missing`
            });
        }

        let response;
        switch (provider) {
            case 'openai':
            case 'groq':
                response = await handleOpenAIStyle(messages, model, tools, provider);
                break;
            case 'anthropic':
                response = await handleAnthropic(messages, model, tools);
                break;
            default:
                return res.status(400).json({ error: `Unsupported provider: ${provider}` });
        }

        res.json(response);

    } catch (error) {
        console.error('LLM API Error:', error.message);
        
        if (error.response) {
            // API error from external service
            return res.status(error.response.status).json({
                error: 'LLM API Error',
                message: error.response.data?.error?.message || error.message,
                provider: req.body.provider
            });
        }

        res.status(500).json({
            error: 'Internal server error',
            message: error.message
        });
    }
});

// OpenAI-style API handler (works for OpenAI and Groq)
async function handleOpenAIStyle(messages, model, tools, provider) {
    const providerConfig = config.llm[provider];
    const requestBody = {
        model: model || config.llm.defaults.model,
        messages: messages,
        ...(tools.length > 0 && { 
            tools: tools,
            tool_choice: "auto"
        })
    };

    const response = await axios.post(
        `${providerConfig.baseUrl}/chat/completions`,
        requestBody,
        {
            headers: {
                'Authorization': `Bearer ${providerConfig.apiKey}`,
                'Content-Type': 'application/json'
            }
        }
    );

    return {
        message: response.data.choices[0].message,
        toolCalls: response.data.choices[0].message.tool_calls || null,
        usage: response.data.usage,
        provider: provider
    };
}

// Anthropic API handler
async function handleAnthropic(messages, model, tools) {
    const providerConfig = config.llm.anthropic;
    
    // Convert OpenAI format to Anthropic format
    const systemMessage = messages.find(m => m.role === 'system');
    const userMessages = messages.filter(m => m.role !== 'system');
    
    const requestBody = {
        model: model || 'claude-3-sonnet-20240229',
        max_tokens: 4000,
        messages: userMessages,
        ...(systemMessage && { system: systemMessage.content }),
        ...(tools.length > 0 && { tools: convertToolsToAnthropicFormat(tools) })
    };

    const response = await axios.post(
        `${providerConfig.baseUrl}/messages`,
        requestBody,
        {
            headers: {
                'x-api-key': providerConfig.apiKey,
                'content-type': 'application/json',
                'anthropic-version': '2023-06-01'
            }
        }
    );

    // Convert Anthropic response back to OpenAI format
    const message = {
        role: 'assistant',
        content: response.data.content.find(c => c.type === 'text')?.text || ''
    };

    const toolCalls = response.data.content
        .filter(c => c.type === 'tool_use')
        .map(c => ({
            id: c.id,
            type: 'function',
            function: {
                name: c.name,
                arguments: JSON.stringify(c.input)
            }
        }));

    return {
        message: message,
        toolCalls: toolCalls.length > 0 ? toolCalls : null,
        usage: response.data.usage,
        provider: 'anthropic'
    };
}

// Convert OpenAI tools format to Anthropic format
function convertToolsToAnthropicFormat(tools) {
    return tools.map(tool => ({
        name: tool.function.name,
        description: tool.function.description,
        input_schema: tool.function.parameters
    }));
}

// List available models endpoint
router.get('/models', (req, res) => {
    const availableModels = {};
    
    if (config.llm.openai.apiKey) {
        availableModels.openai = ['gpt-4', 'gpt-4-turbo', 'gpt-3.5-turbo'];
    }
    
    if (config.llm.anthropic.apiKey) {
        availableModels.anthropic = [
            'claude-3-opus-20240229',
            'claude-3-sonnet-20240229',
            'claude-3-haiku-20240307'
        ];
    }
    
    if (config.llm.groq.apiKey) {
        availableModels.groq = ['mixtral-8x7b-32768', 'llama2-70b-4096'];
    }
    
    res.json(availableModels);
});

module.exports = router;