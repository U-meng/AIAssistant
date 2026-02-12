// AI平台配置 - 统一配置定义
const AI_PLATFORMS = {
  openai: {
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    models: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo'],
    hint: 'API密钥格式: sk-xxxx...',
    defaultModel: 'gpt-3.5-turbo',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ${apiKey}'
    }
  },
  wenxin: {
    name: '文心一言',
    endpoint: 'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/completions',
    models: ['ernie-bot', 'ernie-bot-turbo', 'ernie-bot-4'],
    hint: '需要申请百度千帆服务，获取Access Token',
    defaultModel: 'ernie-bot',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ${apiKey}'
    }
  },
  tongyi: {
    name: '通义千问',
    endpoint: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation',
    models: ['qwen-turbo', 'qwen-plus', 'qwen-max'],
    hint: 'API密钥格式: sk-xxxx... (阿里云DashScope)',
    defaultModel: 'qwen-turbo',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ${apiKey}'
    }
  },
  deepseek: {
    name: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    models: ['deepseek-chat', 'deepseek-coder'],
    hint: 'API密钥格式: sk-xxxx...',
    defaultModel: 'deepseek-chat',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ${apiKey}'
    }
  }
};

// 默认配置 - 统一配置源
const DEFAULT_CONFIG = {
  platform: 'openai',
  apiKey: '',
  model: 'gpt-3.5-turbo',
  temperature: 0.7,
  maxTokens: 1000,
  systemPrompt: '你是一个有帮助的AI助手。',
  floatingPosition: { x: 100, y: 100 },
  floatingSize: { width: 400, height: 500 },
  isPinned: false,
  enableShortcuts: true,
  enableAutoPopup: false,
  shortcutKey: 'Q',
  enableSelection: false
};

// 平台特定API请求格式化函数
const API_FORMATTERS = {
  openai: {
    buildRequest: (messages, config) => ({
      model: config.model,
      messages: messages,
      max_tokens: config.maxTokens,
      temperature: config.temperature
    }),
    parseResponse: (data) => data.choices[0].message.content
  },
  wenxin: {
    buildRequest: (messages, config) => ({
      messages: messages.map(m => ({
        role: m.role,
        content: m.content
      })),
      max_output_tokens: config.maxTokens,
      temperature: config.temperature
    }),
    parseResponse: (data) => data.result
  },
  tongyi: {
    buildRequest: (messages, config) => ({
      model: config.model,
      input: {
        messages: messages.map(m => ({
          role: m.role,
          text: m.content
        }))
      },
      parameters: {
        max_tokens: config.maxTokens,
        temperature: config.temperature
      }
    }),
    parseResponse: (data) => data.output.text
  },
  deepseek: {
    buildRequest: (messages, config) => ({
      model: config.model,
      messages: messages,
      max_tokens: config.maxTokens,
      temperature: config.temperature
    }),
    parseResponse: (data) => data.choices[0].message.content
  }
};

module.exports = { AI_PLATFORMS, DEFAULT_CONFIG, API_FORMATTERS };