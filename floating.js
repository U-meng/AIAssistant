// AI助手浮动窗口脚本
// 使用严格的命名空间管理避免重复声明
(function() {
  'use strict';
  
  // 创建唯一的命名空间
  const AI_ASSISTANT_NS = window.AI_ASSISTANT_NS || (window.AI_ASSISTANT_NS = {});
  
  // 如果已经初始化，直接返回
  if (AI_ASSISTANT_NS.initialized) {
    console.log('AI Assistant already initialized');
    return;
  }
  
  // 定义AI平台配置
  AI_ASSISTANT_NS.AI_PLATFORMS = {
    openai: {
      name: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      models: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo'],
      hint: 'API密钥格式: sk-xxxx...',
      defaultModel: 'gpt-3.5-turbo'
    },
    wenxin: {
      name: '文心一言',
      endpoint: 'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/completions',
      models: ['ernie-bot', 'ernie-bot-turbo', 'ernie-bot-4'],
      hint: '需要申请百度千帆服务，获取Access Token',
      defaultModel: 'ernie-bot'
    },
    tongyi: {
      name: '通义千问',
      endpoint: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation',
      models: ['qwen-turbo', 'qwen-plus', 'qwen-max'],
      hint: 'API密钥格式: sk-xxxx... (阿里云DashScope)',
      defaultModel: 'qwen-turbo'
    },
    deepseek: {
      name: 'DeepSeek',
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      models: ['deepseek-chat', 'deepseek-coder'],
      hint: 'API密钥格式: sk-xxxx...',
      defaultModel: 'deepseek-chat'
    }
  };

  // 定义API格式化器
  AI_ASSISTANT_NS.API_FORMATTERS = {
    openai: {
      buildRequestBody: (messages, config) => ({
        model: config.model,
        messages: messages,
        max_tokens: config.maxTokens,
        temperature: config.temperature
      }),
      parseResponse: (data) => data.choices[0].message.content
    },
    wenxin: {
      buildRequestBody: (messages, config) => ({
        messages: messages.map(m => ({ role: m.role, content: m.content })),
        max_output_tokens: config.maxTokens,
        temperature: config.temperature
      }),
      parseResponse: (data) => data.result
    },
    tongyi: {
      buildRequestBody: (messages, config) => ({
        model: config.model,
        input: {
          messages: messages.map(m => ({ role: m.role, text: m.content }))
        },
        parameters: {
          max_tokens: config.maxTokens,
          temperature: config.temperature
        }
      }),
      parseResponse: (data) => data.output.text
    },
    deepseek: {
      buildRequestBody: (messages, config) => ({
        model: config.model,
        messages: messages,
        max_tokens: config.maxTokens,
        temperature: config.temperature
      }),
      parseResponse: (data) => data.choices[0].message.content
    }
  };

  // 加密工具函数
  class CryptoUtils {
    static async generateKey() {
      return await window.crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );
    }

    static async encryptData(data, key) {
      const encoder = new TextEncoder();
      const dataBuffer = encoder.encode(data);
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv },
        key,
        dataBuffer
      );
      const encryptedArray = new Uint8Array(encrypted);
      const combined = new Uint8Array(iv.length + encryptedArray.length);
      combined.set(iv, 0);
      combined.set(encryptedArray, iv.length);
      return btoa(String.fromCharCode(...combined));
    }

    static async decryptData(encryptedData, key) {
      const combined = new Uint8Array([...atob(encryptedData)].map(c => c.charCodeAt(0)));
      const iv = combined.slice(0, 12);
      const encryptedArray = combined.slice(12);
      const decrypted = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        encryptedArray
      );
      const decoder = new TextDecoder();
      return decoder.decode(decrypted);
    }

    static async exportKey(key) {
      const exported = await window.crypto.subtle.exportKey("jwk", key);
      return JSON.stringify(exported);
    }

    static async importKey(keyData) {
      return await window.crypto.subtle.importKey(
        "jwk",
        JSON.parse(keyData),
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );
    }
  }
  AI_ASSISTANT_NS.CryptoUtils = CryptoUtils;

  // 浮动窗口类
  class FloatingWindow {
    constructor() {
      this.config = {
        platform: 'openai',
        apiKey: '',
        model: 'gpt-3.5-turbo',
        temperature: 0.7,
        maxTokens: 1000,
        shortcutKey: 'Q',
        enableShortcuts: true,
        enableSelection: false,
        enableDoubleGChat: true,
        isPinned: false,
        position: { x: null, y: null },
        floatingSize: { width: 380, height: 520 },
        defaultSize: { width: 380, height: 520 },
        theme: 'light',
        fontSize: 'medium'
      };
      this.chatHistory = [];
      this.isDragging = false;
      this.dragOffset = { x: 0, y: 0 };
      this.isResizing = false;
      this.resizeStart = { x: 0, y: 0 };
      this.encryptionKey = null;
      this.isProcessing = false;
      this.messageCache = new Map();
      this.debounceTimers = {};
      this.gKeyPressCount = 0;
      this.lastGKeyPressTime = 0;
      
      this.initElements();
      this.initDrag();
      this.initResize();
      this.initEncryption();
      this.loadConfig();
      this.setupEventListeners();
    }

    debounce(func, delay, key) {
      if (this.debounceTimers[key]) {
        clearTimeout(this.debounceTimers[key]);
      }
      this.debounceTimers[key] = setTimeout(func, delay);
    }

    generateCacheKey(message) {
      return `${this.config.platform}:${this.config.model}:${message}`;
    }

    async initEncryption() {
      try {
        const result = await chrome.storage.local.get(['encryptionKey']);
        if (result.encryptionKey) {
          this.encryptionKey = await CryptoUtils.importKey(result.encryptionKey);
        } else {
          this.encryptionKey = await CryptoUtils.generateKey();
          const exportedKey = await CryptoUtils.exportKey(this.encryptionKey);
          await chrome.storage.local.set({ encryptionKey: exportedKey });
        }
      } catch (error) {
        console.error('初始化加密失败:', error);
        this.encryptionKey = null;
      }
    }

    initElements() {
      console.log('Initializing floating window elements...');
      
      this.dragHeader = document.getElementById('dragHeader');
      this.closeBtn = document.getElementById('closeBtn');
      this.pinBtn = document.getElementById('pinBtn');
      this.tabBtns = document.querySelectorAll('.tab-nav .tab-btn');
      this.tabContents = document.querySelectorAll('.tab-content');
      
      console.log('Found elements:');
      console.log('- dragHeader:', this.dragHeader);
      console.log('- closeBtn:', this.closeBtn);
      console.log('- pinBtn:', this.pinBtn);
      console.log('- tabBtns:', this.tabBtns.length, 'buttons');
      console.log('- tabContents:', this.tabContents.length, 'contents');
      
      this.platformSelect = document.getElementById('platform');
      this.apiKeyInput = document.getElementById('apiKey');
      this.apiHint = document.getElementById('apiHint');
      this.modelSelect = document.getElementById('model');
      this.saveConfigBtn = document.getElementById('saveConfig');
      this.temperatureInput = document.getElementById('temperature');
      this.maxTokensInput = document.getElementById('maxTokens');
      this.shortcutKeyInput = document.getElementById('shortcutKey');
      this.shortcutPreview = document.getElementById('shortcutPreview');
      this.enableShortcutsCheckbox = document.getElementById('enableShortcuts');
      this.enableSelectionCheckbox = document.getElementById('enableSelection');
      this.enableDoubleGChatCheckbox = document.getElementById('enableDoubleGChat');
      this.isPinnedCheckbox = document.getElementById('isPinned');
      this.defaultWidthInput = document.getElementById('defaultWidth');
      this.defaultHeightInput = document.getElementById('defaultHeight');
      this.themeSelect = document.getElementById('theme');
      this.fontSizeSelect = document.getElementById('fontSize');
      this.saveSettingsBtn = document.getElementById('saveSettings');
      this.chatMessages = document.getElementById('chatMessages');
      this.userInput = document.getElementById('userInput');
      this.sendBtn = document.getElementById('sendBtn');
    }

    initDrag() {
      this.dragHeader.addEventListener('mousedown', (e) => {
        if (e.target.closest('.controls')) return;
        document.body.classList.add('dragging');
      });
      document.addEventListener('mouseup', () => {
        document.body.classList.remove('dragging');
      });
    }

    initResize() {
      const resizeHandle = document.querySelector('.resize-handle');
      if (resizeHandle) {
        resizeHandle.style.display = 'none';
      }
    }

    setupEventListeners() {
      // 使用事件委托或直接绑定，确保事件能正确触发
      this.tabBtns.forEach(btn => {
        // 移除可能存在的旧监听器，避免重复绑定
        btn.removeEventListener('click', this.handleTabClick);
        // 添加新的监听器
        btn.addEventListener('click', this.handleTabClick.bind(this));
      });
      
      this.closeBtn.addEventListener('click', () => this.close());
      this.pinBtn.addEventListener('click', async () => {
        this.isPinnedCheckbox.checked = !this.isPinnedCheckbox.checked;
        await this.saveFeatures();
      });
      this.platformSelect.addEventListener('change', () => this.onPlatformChange());
      this.saveConfigBtn.addEventListener('click', () => this.saveConfig());
      this.shortcutKeyInput.addEventListener('input', () => {
        this.shortcutPreview.textContent = this.shortcutKeyInput.value || 'Q';
      });
      this.saveSettingsBtn.addEventListener('click', () => this.saveSettings());
      this.sendBtn.addEventListener('click', () => this.sendMessage());
      this.userInput.addEventListener('input', (e) => {
        this.toggleSendButton();
        this.autoResizeTextarea(e.target);
      });
      this.userInput.addEventListener('keypress', (e) => {
        this.toggleSendButton();
        this.autoResizeTextarea(e.target);
      });
      this.userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.sendMessage();
        }
      });
      document.addEventListener('keydown', (e) => {
        if (this.config.enableDoubleGChat && e.key.toLowerCase() === 'g') {
          const now = Date.now();
          if (now - this.lastGKeyPressTime < 300) {
            this.userInput.focus();
            this.switchTab('chat');
          }
          this.lastGKeyPressTime = now;
          setTimeout(() => {
            this.gKeyPressCount = 0;
          }, 300);
        }
      });
    }

    handleTabClick(event) {
      console.log('handleTabClick called with event:', event);
      console.log('Event target:', event.target);
      console.log('Event currentTarget:', event.currentTarget);
      
      const btn = event.currentTarget;
      const tabName = btn.dataset.tab;
      console.log('Tab button clicked, switching to:', tabName);
      
      this.switchTab(tabName);
    }

    switchTab(tabName) {
      console.log('FloatingWindow.switchTab called with:', tabName);
      console.log('Available tab buttons:', this.tabBtns.length);
      console.log('Available tab contents:', this.tabContents.length);
      
      this.tabBtns.forEach(btn => {
        const isActive = btn.dataset.tab === tabName;
        console.log(`Tab button ${btn.dataset.tab}: active=${isActive}`);
        btn.classList.toggle('active', isActive);
      });
      
      this.tabContents.forEach(content => {
        const isActive = content.id === tabName + '-tab';
        console.log(`Tab content ${content.id}: active=${isActive}`);
        content.classList.toggle('active', isActive);
      });
      
      console.log('Tab switching completed for:', tabName);
    }

    async loadConfig() {
      const result = await chrome.storage.sync.get(['config']);
      if (result.config) {
        let decryptedApiKey = result.config.apiKey || '';
        if (decryptedApiKey && this.encryptionKey) {
          try {
            decryptedApiKey = await CryptoUtils.decryptData(decryptedApiKey, this.encryptionKey);
          } catch (error) {
            console.error('解密API密钥失败:', error);
          }
        }
        this.config = { ...this.config, ...result.config, apiKey: decryptedApiKey };
        this.applyConfig();
      } else {
        this.setDefaultPosition();
      }
    }

    setDefaultPosition() {
      const screenWidth = window.screen.width;
      const screenHeight = window.screen.height;
      const x = screenWidth - 400;
      const y = screenHeight - 550;
      this.config.position = { x, y };
    }

    applyConfig() {
      this.platformSelect.value = this.config.platform;
      this.apiKeyInput.value = this.config.apiKey || '';
      this.modelSelect.value = this.config.model || '';
      this.temperatureInput.value = this.config.temperature || 0.7;
      this.maxTokensInput.value = this.config.maxTokens || 1000;
      this.shortcutKeyInput.value = this.config.shortcutKey || 'Q';
      this.shortcutPreview.textContent = this.shortcutKeyInput.value || 'Q';
      this.enableShortcutsCheckbox.checked = this.config.enableShortcuts !== false;
      this.enableSelectionCheckbox.checked = this.config.enableSelection === true;
      this.enableDoubleGChatCheckbox.checked = this.config.enableDoubleGChat !== false;
      this.isPinnedCheckbox.checked = this.config.isPinned === true;
      this.defaultWidthInput.value = this.config.defaultSize?.width || 380;
      this.defaultHeightInput.value = this.config.defaultSize?.height || 520;
      this.themeSelect.value = this.config.theme || 'light';
      this.fontSizeSelect.value = this.config.fontSize || 'medium';
      this.updatePlatformHint();
      this.updateModelOptions();
      this.applyTheme();
      this.applyFontSize();
      this.toggleSendButton();
    }

    applyTheme() {
      if (this.config.theme === 'dark') {
        document.body.classList.add('dark-theme');
      } else {
        document.body.classList.remove('dark-theme');
      }
    }

    applyFontSize() {
      switch (this.config.fontSize) {
        case 'small':
          document.body.style.fontSize = '12px';
          break;
        case 'large':
          document.body.style.fontSize = '16px';
          break;
        default:
          document.body.style.fontSize = '14px';
      }
    }

    updatePlatformHint() {
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      if (platform) {
        this.apiHint.textContent = platform.hint;
      }
    }

    updateModelOptions() {
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      this.modelSelect.innerHTML = '';
      if (platform && platform.models) {
        platform.models.forEach(model => {
          const option = document.createElement('option');
          option.value = model;
          option.textContent = model;
          this.modelSelect.appendChild(option);
        });
      }
      if (this.config.model) {
        this.modelSelect.value = this.config.model;
      }
    }

    onPlatformChange() {
      this.config.platform = this.platformSelect.value;
      this.updatePlatformHint();
      this.updateModelOptions();
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      if (platform && platform.models.length > 0) {
        this.config.model = platform.models[0];
        this.modelSelect.value = this.config.model;
      }
      this.apiKeyInput.value = '';
      this.config.apiKey = '';
    }

    async saveConfig() {
      try {
        console.log('开始保存配置...');
        this.config.platform = this.platformSelect.value;
        const apiKey = this.apiKeyInput.value.trim();
        this.config.model = this.modelSelect.value;
        let encryptedApiKey = apiKey;
        if (apiKey && this.encryptionKey) {
          try {
            encryptedApiKey = await CryptoUtils.encryptData(apiKey, this.encryptionKey);
          } catch (error) {
            console.error('加密API密钥失败:', error);
          }
        }
        const configToSave = { ...this.config, apiKey: encryptedApiKey };
        await chrome.storage.sync.set({ config: configToSave });
        this.config.apiKey = apiKey;
        
        // 显示保存成功消息
        this.showSaveStatus('配置已保存', 'success');
        this.toggleSendButton();
        
        console.log('配置保存成功');
      } catch (error) {
        console.error('保存配置失败:', error);
        this.showSaveStatus('保存配置失败: ' + error.message, 'error');
      }
    }

    async saveSettings() {
      try {
        console.log('开始保存设置...');
        this.config.temperature = parseFloat(this.temperatureInput.value) || 0.7;
        this.config.maxTokens = parseInt(this.maxTokensInput.value) || 1000;
        this.config.shortcutKey = this.shortcutKeyInput.value || 'Q';
        this.config.enableShortcuts = this.enableShortcutsCheckbox.checked;
        this.config.enableSelection = this.enableSelectionCheckbox.checked;
        this.config.enableDoubleGChat = this.enableDoubleGChatCheckbox.checked;
        this.config.isPinned = this.isPinnedCheckbox.checked;
        this.config.defaultSize = {
          width: parseInt(this.defaultWidthInput.value) || 380,
          height: parseInt(this.defaultHeightInput.value) || 520
        };
        this.config.theme = this.themeSelect.value || 'light';
        this.config.fontSize = this.fontSizeSelect.value || 'medium';
        await chrome.storage.sync.set({ config: this.config });
        
        // 显示保存成功消息
        this.showSaveStatus('设置已保存', 'success');
        
        console.log('设置保存成功');
      } catch (error) {
        console.error('保存设置失败:', error);
        this.showSaveStatus('保存设置失败: ' + error.message, 'error');
      }
    }

    async savePosition() {
      if (this.config.position) {
        const result = await chrome.storage.sync.get(['config']);
        const currentConfig = result.config || {};
        await chrome.storage.sync.set({ 
          config: { ...currentConfig, position: this.config.position } 
        });
      }
    }

    async saveSize() {
      if (this.config.floatingSize) {
        const result = await chrome.storage.sync.get(['config']);
        const currentConfig = result.config || {};
        await chrome.storage.sync.set({ 
          config: { ...currentConfig, floatingSize: this.config.floatingSize } 
        });
      }
    }

    async saveFeatures() {
      this.config.isPinned = this.isPinnedCheckbox.checked;
      const result = await chrome.storage.sync.get(['config']);
      const currentConfig = result.config || {};
      await chrome.storage.sync.set({ config: { ...currentConfig, isPinned: this.config.isPinned } });
    }

    toggleSendButton() {
      const hasAPIKey = this.apiKeyInput.value.trim().length > 0;
      const hasMessage = this.userInput.value.trim().length > 0;
      this.sendBtn.disabled = !hasAPIKey || !hasMessage;
    }

    autoResizeTextarea(textarea) {
      textarea.style.height = '48px';
      const maxHeight = 120;
      const newHeight = Math.min(textarea.scrollHeight, maxHeight);
      textarea.style.height = newHeight + 'px';
    }

    async sendMessage() {
      const message = this.userInput.value.trim();
      if (!message) {
        this.showMessage('请输入问题内容', 'system');
        return;
      }
      if (!this.config.apiKey) {
        this.showMessage('请先在配置页面设置API密钥', 'system');
        this.switchTab('config');
        return;
      }
      if (this.isProcessing) {
        this.showMessage('正在处理请求，请稍后再试', 'system');
        return;
      }
      this.userInput.value = '';
      this.userInput.style.height = '48px';
      this.toggleSendButton();
      this.addMessage(message, 'user');
      const loadingDiv = this.showLoading();
      try {
        this.isProcessing = true;
        const cacheKey = this.generateCacheKey(message);
        if (this.messageCache.has(cacheKey)) {
          const cachedResponse = this.messageCache.get(cacheKey);
          this.addMessage(cachedResponse, 'assistant');
          return;
        }
        const response = await this.callAIAPI(message);
        this.messageCache.set(cacheKey, response);
        this.addMessage(response, 'assistant');
      } catch (error) {
        let errorMsg = `错误: ${error.message}`;
        this.addMessage(errorMsg, 'assistant');
        if (error.message.includes('API密钥')) {
          this.showMessage('请检查API密钥配置是否正确', 'system');
          setTimeout(() => {
            this.switchTab('config');
          }, 2000);
        } else if (error.message.includes('网络')) {
          this.showMessage('请检查您的网络连接', 'system');
        }
      } finally {
        this.isProcessing = false;
        loadingDiv.remove();
        this.scrollToBottom();
      }
    }

    showLoading() {
      const loadingDiv = document.createElement('div');
      loadingDiv.className = 'loading';
      loadingDiv.textContent = 'AI正在思考';
      this.chatMessages.appendChild(loadingDiv);
      this.scrollToBottom();
      return loadingDiv;
    }

    async callAIAPI(message) {
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      const formatter = AI_ASSISTANT_NS.API_FORMATTERS[this.config.platform];
      if (!formatter) {
        throw new Error(`不支持的平台: ${this.config.platform}`);
      }
      const messages = [
        { role: "system", content: "你是一个有帮助的AI助手。" }
      ];
      this.chatHistory.forEach(msg => {
        messages.push({ role: msg.role, content: msg.content });
      });
      messages.push({ role: "user", content: message });
      const body = formatter.buildRequestBody(messages, this.config);
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        const response = await fetch(platform.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.config.apiKey}`
          },
          body: JSON.stringify(body),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (!response.ok) {
          try {
            const errorData = await response.json();
            const errorMessage = errorData.error?.message || errorData.message || `API调用失败 (HTTP ${response.status})`;
            if (errorMessage.includes('API key')) {
              throw new Error('API密钥无效或已过期，请检查配置');
            } else if (errorMessage.includes('quota') || errorMessage.includes('limit')) {
              throw new Error('API调用次数已达上限，请稍后再试');
            } else if (errorMessage.includes('rate limit')) {
              throw new Error('请求过于频繁，请稍后再试');
            } else {
              throw new Error(errorMessage);
            }
          } catch (jsonError) {
            throw new Error(`API调用失败 (HTTP ${response.status})`);
          }
        }
        const data = await response.json();
        return formatter.parseResponse(data);
      } catch (error) {
        if (error.name === 'AbortError') {
          throw new Error('请求超时，请检查网络连接后重试');
        } else if (error.message.includes('Failed to fetch')) {
          throw new Error('网络连接失败，请检查网络设置后重试');
        } else {
          throw error;
        }
      }
    }

    addMessage(content, role) {
      this.chatHistory.push({ role, content });
      const maxMessageLength = 5000;
      if (content.length > maxMessageLength) {
        content = content.substring(0, maxMessageLength) + '... (消息过长，已截断)';
      }
      const fragment = document.createDocumentFragment();
      const messageDiv = document.createElement('div');
      messageDiv.className = `chat-message ${role}`;
      messageDiv.textContent = content;
      fragment.appendChild(messageDiv);
      this.chatMessages.appendChild(fragment);
      this.scrollToBottom();
    }

    showMessage(message, role) {
      this.addMessage(message, role);
    }

    showSaveStatus(message, type) {
      // 创建状态提示元素
      let statusDiv = document.getElementById('save-status');
      if (!statusDiv) {
        statusDiv = document.createElement('div');
        statusDiv.id = 'save-status';
        statusDiv.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          padding: 12px 16px;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 500;
          z-index: 1000;
          transition: all 0.3s ease;
          box-shadow: 0 2px 8px rgba(0,0,0,0.15);
          max-width: 300px;
        `;
        document.body.appendChild(statusDiv);
      }
      
      // 设置样式
      if (type === 'success') {
        statusDiv.style.background = '#4caf50';
        statusDiv.style.color = 'white';
        statusDiv.style.border = '1px solid #388e3c';
      } else if (type === 'error') {
        statusDiv.style.background = '#f44336';
        statusDiv.style.color = 'white';
        statusDiv.style.border = '1px solid #d32f2f';
      } else {
        statusDiv.style.background = '#2196f3';
        statusDiv.style.color = 'white';
        statusDiv.style.border = '1px solid #1976d2';
      }
      
      statusDiv.textContent = message;
      statusDiv.style.opacity = '1';
      statusDiv.style.transform = 'translateY(0)';
      
      // 3秒后自动隐藏
      setTimeout(() => {
        statusDiv.style.opacity = '0';
        statusDiv.style.transform = 'translateY(-10px)';
        setTimeout(() => {
          if (statusDiv.parentNode) {
            statusDiv.parentNode.removeChild(statusDiv);
          }
        }, 300);
      }, 3000);
    }

    scrollToBottom() {
      requestAnimationFrame(() => {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
      });
    }

    close() {
      chrome.runtime.sendMessage({ action: 'closeFloating' });
    }

    handleMessage(message) {
      if (message.action === 'setPrompt' && message.prompt) {
        this.userInput.value = message.prompt;
        this.toggleSendButton();
        this.sendMessage();
      }
    }
  }
  AI_ASSISTANT_NS.FloatingWindow = FloatingWindow;

  // 初始化函数
  AI_ASSISTANT_NS.initFloatingWindow = function() {
    if (!AI_ASSISTANT_NS.floatingWindowInstance) {
      console.log('Creating new FloatingWindow instance...');
      AI_ASSISTANT_NS.floatingWindowInstance = new FloatingWindow();
      window.floatingWindow = AI_ASSISTANT_NS.floatingWindowInstance;
      console.log('FloatingWindow instance created and assigned to window.floatingWindow');
    }
    return AI_ASSISTANT_NS.floatingWindowInstance;
  };

  // 标记为已初始化
  AI_ASSISTANT_NS.initialized = true;

  // 全局访问点
  window.AIAssistant = {
    init: AI_ASSISTANT_NS.initFloatingWindow,
    getInstance: () => AI_ASSISTANT_NS.floatingWindowInstance
  };

})();

// 监听来自background的消息（安全检查）
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'closeFloating') {
      if (window.floatingWindow) {
        window.floatingWindow.close();
      }
    } else if (request.action === 'setPrompt' && request.prompt) {
      if (window.floatingWindow) {
        window.floatingWindow.userInput.value = request.prompt;
        window.floatingWindow.toggleSendButton();
        window.floatingWindow.sendMessage();
      }
    }
  });
}

// 监听来自content.js的消息
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const { action, prompt } = event.data;
  if (action === 'setPrompt' && prompt && window.floatingWindow) {
    window.floatingWindow.userInput.value = prompt;
    window.floatingWindow.toggleSendButton();
    window.floatingWindow.sendMessage();
  }
});