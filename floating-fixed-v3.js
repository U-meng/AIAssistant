// 修复版floating.js - 解决模型选择和配置保存问题
// 使用IIFE模式避免全局作用域问题

(function() {
  'use strict';
  
  console.log('修复版floating.js开始加载...');
  
  // 确保命名空间存在
  const AI_ASSISTANT_NS = window.AI_ASSISTANT_NS || (window.AI_ASSISTANT_NS = {});

  // 如果已经初始化，直接返回
  if (AI_ASSISTANT_NS.initialized) {
    console.log('AI Assistant already initialized');
    return; // 这个return在IIFE内部是合法的
  }
  
  // 标记为已初始化
  AI_ASSISTANT_NS.initialized = true;
  
  // 添加配置常量
  AI_ASSISTANT_NS.AI_PLATFORMS = {
    openai: {
      name: 'OpenAI',
      models: ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo'],
      hint: '请输入OpenAI API密钥',
      apiUrl: 'https://api.openai.com/v1/chat/completions',
      maxTokensLimit: 4096
    },
    wenxin: {
      name: '文心一言',
      models: ['ERNIE-Bot', 'ERNIE-Bot-4'],
      hint: '请输入百度文心一言API密钥',
      apiUrl: 'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/completions',
      maxTokensLimit: 2048
    },
    tongyi: {
      name: '通义千问',
      models: ['qwen-turbo', 'qwen-plus', 'qwen-max'],
      hint: '请输入阿里云通义千问API密钥',
      apiUrl: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation',
      maxTokensLimit: 2048
    },
    deepseek: {
      name: 'DeepSeek',
      models: ['deepseek-chat', 'deepseek-coder'],
      hint: '请输入DeepSeek API密钥',
      apiUrl: 'https://api.deepseek.com/v1/chat/completions',
      maxTokensLimit: 4096
    }
  };

  // 加密工具类
  class CryptoUtils {
    static async generateKey() {
      return await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
      );
    }

    static async exportKey(key) {
      const exported = await crypto.subtle.exportKey('raw', key);
      return Array.from(new Uint8Array(exported));
    }

    static async importKey(keyData) {
      return await crypto.subtle.importKey(
        'raw',
        new Uint8Array(keyData),
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
      );
    }

    static async encryptData(data, key) {
      const encoder = new TextEncoder();
      const dataBuffer = encoder.encode(data);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv },
        key,
        dataBuffer
      );
      const encryptedArray = new Uint8Array(encrypted);
      const result = new Uint8Array(iv.length + encryptedArray.length);
      result.set(iv, 0);
      result.set(encryptedArray, iv.length);
      return btoa(String.fromCharCode(...result));
    }

    static async decryptData(encryptedData, key) {
      try {
        const data = atob(encryptedData);
        const dataArray = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++) {
          dataArray[i] = data.charCodeAt(i);
        }
        const iv = dataArray.slice(0, 12);
        const encrypted = dataArray.slice(12);
        const decrypted = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: iv },
          key,
          encrypted
        );
        const decoder = new TextDecoder();
        return decoder.decode(decrypted);
      } catch (error) {
        console.error('解密失败:', error);
        return null;
      }
    }
  }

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
      
      // 初始化状态
      this.initialized = false;
      this.initAttempts = 0;
      this.maxInitAttempts = 10;
      
      // 延迟初始化，确保DOM元素已创建
      this.delayedInit();
    }

    // 延迟初始化，确保DOM元素已创建
    delayedInit() {
      console.log('开始延迟初始化...');
      
      // 尝试初始化
      this.tryInitialize();
    }

    // 尝试初始化
    tryInitialize() {
      this.initAttempts++;
      console.log(`初始化尝试 ${this.initAttempts}/${this.maxInitAttempts}...`);
      
      try {
        // 检查关键DOM元素是否存在
        if (this.checkDOMReady()) {
          console.log('✅ DOM元素准备就绪，开始初始化...');
          this.initElements();
          this.initDrag();
          this.initResize();
          this.initEncryption();
          this.loadConfig();
          this.setupEventListeners();
          this.initialized = true;
          console.log('✅ 浮动窗口初始化成功！');
        } else {
          if (this.initAttempts < this.maxInitAttempts) {
            console.log('⚠️ DOM元素未就绪，等待后重试...');
            setTimeout(() => this.tryInitialize(), 500);
          } else {
            console.error('❌ 初始化失败：DOM元素长时间未就绪');
          }
        }
      } catch (error) {
        console.error('初始化过程中发生错误:', error);
        if (this.initAttempts < this.maxInitAttempts) {
          console.log('⚠️ 初始化失败，等待后重试...');
          setTimeout(() => this.tryInitialize(), 500);
        }
      }
    }

    // 检查DOM元素是否就绪
    checkDOMReady() {
      const requiredElements = [
        'platform',
        'model', 
        'saveConfig',
        'chatMessages',
        'userInput',
        'sendBtn'
      ];
      
      let allReady = true;
      requiredElements.forEach(id => {
        const element = document.getElementById(id);
        if (!element) {
          console.log(`⚠️ 元素 ${id} 未找到`);
          allReady = false;
        }
      });
      
      return allReady;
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
      console.log('修复版：初始化浮动窗口元素...');
      
      this.dragHeader = document.getElementById('dragHeader');
      this.closeBtn = document.getElementById('closeBtn');
      this.pinBtn = document.getElementById('pinBtn');
      this.tabBtns = document.querySelectorAll('.tab-nav .tab-btn');
      this.tabContents = document.querySelectorAll('.tab-content');
      
      console.log('修复版：找到的元素:');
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
      
      console.log('修复版：配置相关元素:');
      console.log('- platformSelect:', this.platformSelect);
      console.log('- modelSelect:', this.modelSelect);
      console.log('- saveConfigBtn:', this.saveConfigBtn);
      
      // 验证关键元素是否存在
      if (!this.platformSelect) console.error('修复版：platformSelect元素未找到');
      if (!this.modelSelect) console.error('修复版：modelSelect元素未找到');
      if (!this.saveConfigBtn) console.error('修复版：saveConfigBtn元素未找到');
    }

    // 初始化拖拽功能
    initDrag() {
      if (!this.dragHeader) {
        console.warn('initDrag: dragHeader元素未找到');
        return;
      }
      
      console.log('初始化拖拽功能...');
      
      this.dragHeader.addEventListener('mousedown', (e) => this.startDrag(e));
      document.addEventListener('mousemove', (e) => this.drag(e));
      document.addEventListener('mouseup', () => this.stopDrag());
    }

    // 初始化调整大小功能
    initResize() {
      console.log('初始化调整大小功能...');
      
      const resizeHandle = document.querySelector('.resize-handle');
      if (resizeHandle) {
        resizeHandle.addEventListener('mousedown', (e) => this.startResize(e));
      }
      document.addEventListener('mousemove', (e) => this.resize(e));
      document.addEventListener('mouseup', () => this.stopResize());
    }

    // 开始拖拽
    startDrag(e) {
      if (!this.dragHeader) return;
      
      this.isDragging = true;
      this.dragOffset.x = e.clientX - this.dragHeader.offsetParent.offsetLeft;
      this.dragOffset.y = e.clientY - this.dragHeader.offsetParent.offsetTop;
      this.dragHeader.style.cursor = 'grabbing';
    }

    // 拖拽
    drag(e) {
      if (!this.isDragging || !this.dragHeader) return;
      
      const windowElement = this.dragHeader.offsetParent;
      if (!windowElement) return;
      
      const x = e.clientX - this.dragOffset.x;
      const y = e.clientY - this.dragOffset.y;
      
      // 限制在可视区域内
      const maxX = window.innerWidth - windowElement.offsetWidth;
      const maxY = window.innerHeight - windowElement.offsetHeight;
      
      const boundedX = Math.max(0, Math.min(x, maxX));
      const boundedY = Math.max(0, Math.min(y, maxY));
      
      windowElement.style.left = boundedX + 'px';
      windowElement.style.top = boundedY + 'px';
      windowElement.style.right = 'auto';
      windowElement.style.bottom = 'auto';
    }

    // 停止拖拽
    stopDrag() {
      if (this.isDragging && this.dragHeader) {
        this.isDragging = false;
        this.dragHeader.style.cursor = 'grab';
        this.savePosition();
      }
    }

    // 开始调整大小
    startResize(e) {
      this.isResizing = true;
      this.resizeStart.x = e.clientX;
      this.resizeStart.y = e.clientY;
      
      const windowElement = document.getElementById('ai-assistant-floating-window');
      if (windowElement) {
        this.resizeStart.width = windowElement.offsetWidth;
        this.resizeStart.height = windowElement.offsetHeight;
      }
    }

    // 调整大小
    resize(e) {
      if (!this.isResizing) return;
      
      const windowElement = document.getElementById('ai-assistant-floating-window');
      if (!windowElement) return;
      
      const deltaX = e.clientX - this.resizeStart.x;
      const deltaY = e.clientY - this.resizeStart.y;
      
      const newWidth = Math.max(300, this.resizeStart.width + deltaX);
      const newHeight = Math.max(400, this.resizeStart.height + deltaY);
      
      windowElement.style.width = newWidth + 'px';
      windowElement.style.height = newHeight + 'px';
    }

    // 停止调整大小
    stopResize() {
      if (this.isResizing) {
        this.isResizing = false;
        this.saveSize();
      }
    }

    // 保存位置
    savePosition() {
      const windowElement = document.getElementById('ai-assistant-floating-window');
      if (!windowElement) return;
      
      const rect = windowElement.getBoundingClientRect();
      this.config.position = { x: rect.left, y: rect.top };
      this.saveConfig();
    }

    // 保存大小
    saveSize() {
      const windowElement = document.getElementById('ai-assistant-floating-window');
      if (!windowElement) return;
      
      this.config.floatingSize = {
        width: windowElement.offsetWidth,
        height: windowElement.offsetHeight
      };
      this.saveConfig();
    }

    // 设置事件监听器
    setupEventListeners() {
      console.log('修复版：设置事件监听器...');
      
      // 关闭按钮
      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', () => this.close());
        console.log('修复版：关闭按钮事件监听器已添加');
      }
      
      // 置顶按钮
      if (this.pinBtn) {
        this.pinBtn.addEventListener('click', () => this.togglePin());
        console.log('修复版：置顶按钮事件监听器已添加');
      }
      
      // 标签页切换
      if (this.tabBtns && this.tabBtns.length > 0) {
        this.tabBtns.forEach(btn => {
          btn.addEventListener('click', (e) => {
            const tabId = e.target.getAttribute('data-tab');
            if (tabId) {
              this.switchTab(tabId);
            }
          });
        });
        console.log('修复版：标签页切换事件监听器已添加');
      }
      
      // 平台选择变化
      if (this.platformSelect) {
        this.platformSelect.addEventListener('change', () => this.updateModelOptions());
        console.log('修复版：平台选择事件监听器已添加');
      }
      
      // 保存配置按钮
      if (this.saveConfigBtn) {
        this.saveConfigBtn.addEventListener('click', () => this.saveConfig());
        console.log('修复版：保存配置按钮事件监听器已添加');
      }
      
      // 发送按钮
      if (this.sendBtn) {
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        console.log('修复版：发送按钮事件监听器已添加');
      }
      
      // 用户输入
      if (this.userInput) {
        this.userInput.addEventListener('input', () => this.toggleSendButton());
        this.userInput.addEventListener('keypress', (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.sendMessage();
          }
        });
        console.log('修复版：用户输入事件监听器已添加');
      }
    }

    // 切换标签页
    switchTab(tabId) {
      console.log('切换到标签页:', tabId);
      
      // 更新标签按钮状态
      if (this.tabBtns && this.tabBtns.length > 0) {
        this.tabBtns.forEach(btn => {
          const isActive = btn.getAttribute('data-tab') === tabId;
          btn.classList.toggle('active', isActive);
          btn.style.background = isActive ? '#ffffff' : 'transparent';
          btn.style.color = isActive ? '#4285f4' : '#666666';
        });
      }
      
      // 更新标签内容状态
      if (this.tabContents && this.tabContents.length > 0) {
        this.tabContents.forEach(content => {
          const isActive = content.id === tabId + '-tab';
          content.classList.toggle('active', isActive);
          content.style.display = isActive ? 'flex' : 'none';
        });
      }
    }

    // 更新模型选项
    updateModelOptions() {
      if (!this.platformSelect || !this.modelSelect) {
        console.error('updateModelOptions: 缺少必要元素');
        console.log('- platformSelect:', this.platformSelect);
        console.log('- modelSelect:', this.modelSelect);
        return;
      }
      
      const platform = this.platformSelect.value;
      console.log('更新模型选项，平台:', platform);
      console.log('平台选择框完整信息:', this.platformSelect);
      console.log('AI_PLATFORMS是否存在:', !!AI_ASSISTANT_NS.AI_PLATFORMS);
      
      if (AI_ASSISTANT_NS.AI_PLATFORMS) {
        console.log('AI_PLATFORMS可用的平台:', Object.keys(AI_ASSISTANT_NS.AI_PLATFORMS));
        console.log('当前平台是否在AI_PLATFORMS中:', platform in AI_ASSISTANT_NS.AI_PLATFORMS);
      }
      
      // 清空现有选项
      this.modelSelect.innerHTML = '';
      
      if (platform && AI_ASSISTANT_NS.AI_PLATFORMS && AI_ASSISTANT_NS.AI_PLATFORMS[platform]) {
        const models = AI_ASSISTANT_NS.AI_PLATFORMS[platform].models;
        console.log('平台对应的模型:', models);
        
        // 添加模型选项
        models.forEach(model => {
          const option = document.createElement('option');
          option.value = model;
          option.textContent = model;
          this.modelSelect.appendChild(option);
        });
        
        // 更新API提示
        if (this.apiHint) {
          this.apiHint.textContent = AI_ASSISTANT_NS.AI_PLATFORMS[platform].hint;
        }
        
        console.log('✅ 模型选项更新成功');
      } else {
        // 添加默认选项
        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = '请先选择平台';
        this.modelSelect.appendChild(defaultOption);
        
        console.log('⚠️ 请选择有效的平台');
        console.log('- platform:', platform);
        console.log('- AI_ASSISTANT_NS.AI_PLATFORMS:', AI_ASSISTANT_NS.AI_PLATFORMS);
        console.log('- AI_ASSISTANT_NS.AI_PLATFORMS[platform]:', AI_ASSISTANT_NS.AI_PLATFORMS ? AI_ASSISTANT_NS.AI_PLATFORMS[platform] : 'AI_PLATFORMS未定义');
      }
    }

    // 加载配置
    async loadConfig() {
      console.log('加载配置...');
      
      try {
        const result = await chrome.storage.sync.get(['config']);
        if (result.config) {
          this.config = { ...this.config, ...result.config };
          this.applyConfig();
          console.log('✅ 配置加载成功');
        } else {
          console.log('⚠️ 无保存的配置，使用默认配置');
        }
      } catch (error) {
        console.error('加载配置失败:', error);
      }
    }

    // 应用配置
    applyConfig() {
      console.log('应用配置...');
      
      if (this.platformSelect) {
        this.platformSelect.value = this.config.platform || 'openai';
      }
      
      if (this.apiKeyInput) {
        this.apiKeyInput.value = this.config.apiKey || '';
      }
      
      // 先更新模型选项，再设置modelSelect.value
      this.updateModelOptions();
      
      if (this.modelSelect) {
        this.modelSelect.value = this.config.model || 'gpt-3.5-turbo';
      }
      
      console.log('✅ 配置应用成功');
    }

    // 保存配置
    async saveConfig() {
      if (!this.platformSelect || !this.modelSelect) {
        console.error('saveConfig: 缺少必要元素');
        return;
      }
      
      console.log('开始保存配置...');
      
      try {
        // 更新配置
        this.config.platform = this.platformSelect.value;
        this.config.apiKey = this.apiKeyInput ? this.apiKeyInput.value : '';
        this.config.model = this.modelSelect.value;
        
        // 保存到存储
        await chrome.storage.sync.set({ config: this.config });
        
        // 显示保存成功消息
        this.showMessage('配置保存成功！', 'success');
        
        console.log('✅ 配置保存成功');
      } catch (error) {
        console.error('保存配置失败:', error);
        this.showMessage('保存失败，请重试', 'error');
      }
    }

    // 显示消息
    showMessage(message, type = 'info') {
      console.log(`显示${type}消息:`, message);
      
      // 创建临时消息元素
      const messageElement = document.createElement('div');
      messageElement.className = `message ${type}`;
      messageElement.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        border-radius: 6px;
        color: white;
        font-size: 14px;
        font-weight: 500;
        z-index: 9999;
        animation: slideIn 0.3s ease-out;
        ${type === 'success' ? 'background: #4caf50;' : 
          type === 'error' ? 'background: #f44336;' : 
          type === 'warning' ? 'background: #ff9800;' : 'background: #2196f3;'
        }
      `;
      messageElement.textContent = message;
      
      // 添加动画样式
      const style = document.createElement('style');
      style.textContent = `
        @keyframes slideIn {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
      `;
      document.head.appendChild(style);
      
      // 添加到页面
      document.body.appendChild(messageElement);
      
      // 3秒后移除
      setTimeout(() => {
        messageElement.style.animation = 'slideIn 0.3s ease-out reverse';
        setTimeout(() => {
          if (messageElement.parentNode) {
            messageElement.parentNode.removeChild(messageElement);
          }
          if (style.parentNode) {
            style.parentNode.removeChild(style);
          }
        }, 300);
      }, 3000);
    }

    // 发送消息
    async sendMessage() {
      if (!this.userInput || !this.sendBtn || !this.chatMessages) {
        console.error('sendMessage: 缺少必要元素');
        return;
      }
      
      const message = this.userInput.value.trim();
      if (!message) {
        this.showMessage('请输入消息内容', 'warning');
        return;
      }
      
      if (!this.config.apiKey) {
        this.showMessage('请先配置API密钥', 'warning');
        this.switchTab('config');
        return;
      }
      
      console.log('发送消息:', message);
      
      // 显示用户消息
      this.addMessage('user', message);
      this.userInput.value = '';
      this.toggleSendButton();
      
      // 显示正在输入
      this.isProcessing = true;
      const typingIndicator = this.addTypingIndicator();
      
      try {
        // 调用AI API
        const response = await this.callAIAPI(message);
        
        // 移除正在输入指示器
        if (typingIndicator && typingIndicator.parentNode) {
          typingIndicator.parentNode.removeChild(typingIndicator);
        }
        
        // 显示AI回复
        if (response) {
          this.addMessage('ai', response);
        }
      } catch (error) {
        console.error('发送消息失败:', error);
        
        // 移除正在输入指示器
        if (typingIndicator && typingIndicator.parentNode) {
          typingIndicator.parentNode.removeChild(typingIndicator);
        }
        
        this.showMessage('发送失败，请检查配置', 'error');
      } finally {
        this.isProcessing = false;
      }
    }

    // 调用AI API
    async callAIAPI(message) {
      console.log('调用AI API...');
      
      // 这里应该实现具体的API调用逻辑
      // 暂时返回模拟响应
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      return `这是模拟的AI回复：${message}`;
    }

    // 添加消息
    addMessage(role, content) {
      if (!this.chatMessages) {
        console.error('addMessage: chatMessages元素未找到');
        return;
      }
      
      const messageElement = document.createElement('div');
      messageElement.className = `message ${role}`;
      messageElement.style.cssText = `
        margin-bottom: 12px;
        display: flex;
        ${role === 'user' ? 'justify-content: flex-end;' : 'justify-content: flex-start;'}
      `;
      
      const messageContent = document.createElement('div');
      messageContent.className = 'message-content';
      messageContent.style.cssText = `
        max-width: 80%;
        padding: 10px 14px;
        border-radius: 16px;
        font-size: 14px;
        line-height: 1.4;
        ${role === 'user' ? 
          'background: #4285f4; color: white; border-bottom-right-radius: 4px;' : 
          'background: #f1f1f1; color: #333; border-bottom-left-radius: 4px;'}
      `;
      messageContent.textContent = content;
      
      messageElement.appendChild(messageContent);
      this.chatMessages.appendChild(messageElement);
      
      // 滚动到底部
      this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
      
      return messageElement;
    }

    // 添加正在输入指示器
    addTypingIndicator() {
      if (!this.chatMessages) {
        console.error('addTypingIndicator: chatMessages元素未找到');
        return null;
      }
      
      const typingElement = document.createElement('div');
      typingElement.className = 'message ai typing';
      typingElement.style.cssText = `
        margin-bottom: 12px;
        display: flex;
        justify-content: flex-start;
      `;
      
      const typingContent = document.createElement('div');
      typingContent.className = 'message-content';
      typingContent.style.cssText = `
        max-width: 80%;
        padding: 10px 14px;
        border-radius: 16px;
        font-size: 14px;
        line-height: 1.4;
        background: #f1f1f1;
        color: #333;
        border-bottom-left-radius: 4px;
      `;
      typingContent.innerHTML = '<div class="typing-dots">🔄 正在思考...</div>';
      
      typingElement.appendChild(typingContent);
      this.chatMessages.appendChild(typingElement);
      
      // 滚动到底部
      this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
      
      return typingElement;
    }

    // 切换发送按钮状态
    toggleSendButton() {
      if (!this.sendBtn || !this.userInput) {
        console.error('toggleSendButton: 缺少必要元素');
        return;
      }
      
      const hasContent = this.userInput.value.trim().length > 0;
      this.sendBtn.disabled = !hasContent;
      
      if (this.sendBtn.disabled) {
        this.sendBtn.style.opacity = '0.5';
        this.sendBtn.style.cursor = 'not-allowed';
      } else {
        this.sendBtn.style.opacity = '1';
        this.sendBtn.style.cursor = 'pointer';
      }
    }

    // 切换置顶状态
    togglePin() {
      console.log('切换置顶状态...');
      
      const windowElement = document.getElementById('ai-assistant-floating-window');
      if (!windowElement) return;
      
      this.config.isPinned = !this.config.isPinned;
      
      if (this.config.isPinned) {
        windowElement.style.zIndex = '999999';
        this.showMessage('已置顶', 'success');
      } else {
        windowElement.style.zIndex = '2147483647';
        this.showMessage('已取消置顶', 'info');
      }
      
      this.saveConfig();
    }

    // 关闭窗口
    close() {
      console.log('关闭窗口...');
      
      const windowElement = document.getElementById('ai-assistant-floating-window');
      if (windowElement) {
        windowElement.style.display = 'none';
      }
    }
  }

  // 将FloatingWindow类暴露到全局作用域
  AI_ASSISTANT_NS.FloatingWindow = FloatingWindow;
  
  // 提供初始化方法
  AI_ASSISTANT_NS.init = function() {
    if (!AI_ASSISTANT_NS.floatingWindow) {
      AI_ASSISTANT_NS.floatingWindow = new FloatingWindow();
    }
    return AI_ASSISTANT_NS.floatingWindow;
  };
  
  console.log('修复版floating.js加载完成');
})();