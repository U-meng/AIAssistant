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
      this.tabBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
          const tabName = e.target.getAttribute('data-tab');
          this.switchTab(tabName);
        });
      });
      console.log('修复版：标签页按钮事件监听器已添加');
      
      // 配置相关事件监听器 - 修复版
      if (this.platformSelect) {
        this.platformSelect.addEventListener('change', () => this.onPlatformChange());
        console.log('修复版：平台选择事件监听器已添加');
      }
      
      if (this.saveConfigBtn) {
        this.saveConfigBtn.addEventListener('click', (e) => {
          console.log('修复版：保存配置按钮被点击');
          e.preventDefault();
          e.stopPropagation();
          this.saveConfig();
        });
        console.log('修复版：保存配置按钮事件监听器已添加');
      }
      
      if (this.saveSettingsBtn) {
        this.saveSettingsBtn.addEventListener('click', () => this.saveSettings());
        console.log('修复版：保存设置按钮事件监听器已添加');
      }
      
      // 输入框事件
      if (this.userInput) {
        this.userInput.addEventListener('input', () => this.autoResizeTextarea(this.userInput));
        this.userInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            this.sendMessage();
          }
        });
        console.log('修复版：用户输入事件监听器已添加');
      }
      
      if (this.sendBtn) {
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        console.log('修复版：发送按钮事件监听器已添加');
      }
      
      // API密钥输入事件 - 修复发送按钮状态
      if (this.apiKeyInput) {
        this.apiKeyInput.addEventListener('input', () => this.toggleSendButton());
        console.log('修复版：API密钥输入事件监听器已添加');
      }
      
      // 用户输入事件 - 修复发送按钮状态
      if (this.userInput) {
        this.userInput.addEventListener('input', () => this.toggleSendButton());
        console.log('修复版：用户输入事件监听器已添加（用于发送按钮）');
      }
      
      console.log('修复版：所有事件监听器设置完成');
    }

    switchTab(tabName) {
      console.log(`修复版：切换到标签页: ${tabName}`);
      
      // 更新按钮状态
      this.tabBtns.forEach(btn => {
        if (btn.getAttribute('data-tab') === tabName) {
          btn.classList.add('active');
          btn.style.background = '#ffffff';
          btn.style.color = '#4285f4';
          btn.style.fontWeight = '600';
        } else {
          btn.classList.remove('active');
          btn.style.background = 'transparent';
          btn.style.color = '#666';
          btn.style.fontWeight = '400';
        }
      });
      
      // 更新内容显示
      this.tabContents.forEach(content => {
        if (content.id === `${tabName}-tab`) {
          content.style.display = 'flex';
          console.log(`修复版：显示 ${tabName} 标签内容`);
        } else {
          content.style.display = 'none';
        }
      });
      
      // 如果切换到配置标签，更新模型选项
      if (tabName === 'config') {
        console.log('修复版：在配置标签中，更新模型选项');
        this.updateModelOptions();
      }
    }

    updatePlatformHint() {
      console.log('修复版：更新平台提示');
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      if (platform && this.apiHint) {
        this.apiHint.textContent = platform.hint;
        console.log(`修复版：平台提示更新为: ${platform.hint}`);
      }
    }

    updateModelOptions() {
      console.log('修复版：更新模型选项');
      console.log(`修复版：当前模型: ${this.config.platform}`);
      
      if (!this.modelSelect) {
        console.error('修复版：modelSelect元素未找到');
        return;
      }
      
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      console.log('修复版：平台信息:', platform);
      
      this.modelSelect.innerHTML = '';
      
      if (platform && platform.models && platform.models.length > 0) {
        console.log(`修复版：找到 ${platform.models.length} 个模型`);
        
        platform.models.forEach(model => {
          const option = document.createElement('option');
          option.value = model;
          option.textContent = model;
          this.modelSelect.appendChild(option);
          console.log(`修复版：添加模型选项: ${model}`);
        });
        
        // 设置当前选中的模型
        if (this.config.model && platform.models.includes(this.config.model)) {
          this.modelSelect.value = this.config.model;
          console.log(`修复版：设置当前模型: ${this.config.model}`);
        } else {
          // 如果没有当前模型，选择第一个
          this.config.model = platform.models[0];
          this.modelSelect.value = this.config.model;
          console.log(`修复版：默认选择第一个模型: ${this.config.model}`);
        }
        
        // 启用模型选择框
        this.modelSelect.disabled = false;
        console.log('修复版：模型选择框已启用');
      } else {
        console.log('修复版：未找到模型，添加默认提示');
        const option = document.createElement('option');
        option.value = '';
        option.textContent = '请先选择平台';
        this.modelSelect.appendChild(option);
        
        // 禁用模型选择框
        this.modelSelect.disabled = true;
        console.log('修复版：模型选择框已禁用');
      }
    }

    onPlatformChange() {
      console.log('修复版：平台选择改变');
      
      if (!this.platformSelect) {
        console.error('修复版：platformSelect元素未找到');
        return;
      }
      
      this.config.platform = this.platformSelect.value;
      console.log(`修复版：新选择的平台: ${this.config.platform}`);
      
      this.updatePlatformHint();
      this.updateModelOptions();
      
      // 清空API密钥
      if (this.apiKeyInput) {
        this.apiKeyInput.value = '';
        this.config.apiKey = '';
        console.log('修复版：API密钥已清空');
      }
      
      // 更新发送按钮状态
      this.toggleSendButton();
    }

    async saveConfig() {
      console.log('修复版：开始保存配置...');
      
      try {
        // 获取当前选择的值
        if (this.platformSelect) {
          this.config.platform = this.platformSelect.value;
          console.log(`修复版：保存的平台: ${this.config.platform}`);
        }
        
        if (this.modelSelect) {
          this.config.model = this.modelSelect.value;
          console.log(`修复版：保存的模型: ${this.config.model}`);
        }
        
        if (this.apiKeyInput) {
          const apiKey = this.apiKeyInput.value.trim();
          console.log(`修复版：API密钥长度: ${apiKey.length}`);
          
          let encryptedApiKey = apiKey;
          if (apiKey && this.encryptionKey) {
            try {
              encryptedApiKey = await CryptoUtils.encryptData(apiKey, this.encryptionKey);
              console.log('修复版：API密钥加密成功');
            } catch (error) {
              console.error('修复版：加密API密钥失败:', error);
            }
          }
          
          const configToSave = { ...this.config, apiKey: encryptedApiKey };
          console.log('修复版：准备保存的配置:', configToSave);
          
          await chrome.storage.sync.set({ config: configToSave });
          this.config.apiKey = apiKey; // 保持内存中的明文密钥
          
          console.log('修复版：配置保存成功');
          
          // 显示保存成功消息
          this.showSaveStatus('配置已保存成功！', 'success');
          
          // 更新发送按钮状态
          this.toggleSendButton();
          
        } else {
          console.error('修复版：apiKeyInput元素未找到');
          this.showSaveStatus('保存失败：找不到API密钥输入框', 'error');
        }
        
      } catch (error) {
        console.error('修复版：保存配置失败:', error);
        this.showSaveStatus('保存配置失败: ' + error.message, 'error');
      }
    }

    async saveSettings() {
      console.log('修复版：开始保存设置...');
      
      try {
        if (this.temperatureInput) {
          this.config.temperature = parseFloat(this.temperatureInput.value) || 0.7;
        }
        
        if (this.maxTokensInput) {
          this.config.maxTokens = parseInt(this.maxTokensInput.value) || 1000;
        }
        
        if (this.shortcutKeyInput) {
          this.config.shortcutKey = this.shortcutKeyInput.value || 'Q';
        }
        
        if (this.enableShortcutsCheckbox) {
          this.config.enableShortcuts = this.enableShortcutsCheckbox.checked;
        }
        
        if (this.enableSelectionCheckbox) {
          this.config.enableSelection = this.enableSelectionCheckbox.checked;
        }
        
        if (this.enableDoubleGChatCheckbox) {
          this.config.enableDoubleGChat = this.enableDoubleGChatCheckbox.checked;
        }
        
        if (this.isPinnedCheckbox) {
          this.config.isPinned = this.isPinnedCheckbox.checked;
        }
        
        if (this.defaultWidthInput && this.defaultHeightInput) {
          this.config.defaultSize = {
            width: parseInt(this.defaultWidthInput.value) || 380,
            height: parseInt(this.defaultHeightInput.value) || 520
          };
        }
        
        if (this.themeSelect) {
          this.config.theme = this.themeSelect.value || 'light';
        }
        
        if (this.fontSizeSelect) {
          this.config.fontSize = this.fontSizeSelect.value || 'medium';
        }
        
        await chrome.storage.sync.set({ config: this.config });
        
        console.log('修复版：设置保存成功');
        this.showSaveStatus('设置已保存成功！', 'success');
        
      } catch (error) {
        console.error('修复版：保存设置失败:', error);
        this.showSaveStatus('保存设置失败: ' + error.message, 'error');
      }
    }

    toggleSendButton() {
      if (!this.sendBtn || !this.apiKeyInput || !this.userInput) {
        console.log('修复版：发送按钮相关元素缺失，跳过状态更新');
        return;
      }
      
      const hasAPIKey = this.apiKeyInput.value.trim().length > 0;
      const hasMessage = this.userInput.value.trim().length > 0;
      
      console.log(`修复版：发送按钮状态 - API密钥: ${hasAPIKey}, 消息: ${hasMessage}`);
      
      this.sendBtn.disabled = !hasAPIKey || !hasMessage;
      
      if (this.sendBtn.disabled) {
        this.sendBtn.style.opacity = '0.5';
        this.sendBtn.style.cursor = 'not-allowed';
      } else {
        this.sendBtn.style.opacity = '1';
        this.sendBtn.style.cursor = 'pointer';
      }
    }

    showSaveStatus(message, type) {
      console.log(`修复版：显示保存状态 - ${type}: ${message}`);
      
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
          z-index: 10000;
          transition: all 0.3s ease;
          box-shadow: 0 2px 8px rgba(0,0,0,0.15);
          max-width: 300px;
        `;
        document.body.appendChild(statusDiv);
        console.log('修复版：创建保存状态提示元素');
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
      
      console.log(`修复版：显示消息: ${message}`);
      
      // 3秒后自动隐藏
      setTimeout(() => {
        statusDiv.style.opacity = '0';
        statusDiv.style.transform = 'translateY(-10px)';
        setTimeout(() => {
          if (statusDiv.parentNode) {
            statusDiv.parentNode.removeChild(statusDiv);
            console.log('修复版：保存状态提示已移除');
          }
        }, 300);
      }, 3000);
    }

    // 其余的方法保持不变，但为了完整性，我将继续添加关键方法
    async loadConfig() {
      console.log('修复版：加载配置...');
      try {
        const result = await chrome.storage.sync.get(['config']);
        if (result.config) {
          // 解密API密钥
          let decryptedApiKey = '';
          if (result.config.apiKey && this.encryptionKey) {
            try {
              decryptedApiKey = await CryptoUtils.decryptData(result.config.apiKey, this.encryptionKey) || '';
            } catch (error) {
              console.error('修复版：解密API密钥失败:', error);
            }
          }
          
          this.config = { ...this.config, ...result.config, apiKey: decryptedApiKey };
          console.log('修复版：配置加载成功:', this.config);
          
          // 更新UI
          this.updateUI();
        }
      } catch (error) {
        console.error('修复版：加载配置失败:', error);
      }
    }

    updateUI() {
      console.log('修复版：更新UI...');
      
      // 更新平台选择
      if (this.platformSelect) {
        this.platformSelect.value = this.config.platform;
        console.log(`修复版：设置平台选择: ${this.config.platform}`);
      }
      
      // 更新API密钥
      if (this.apiKeyInput) {
        this.apiKeyInput.value = this.config.apiKey;
        console.log('修复版：设置API密钥');
      }
      
      // 更新模型选择
      this.updateModelOptions();
      
      // 更新平台提示
      this.updatePlatformHint();
      
      // 更新设置
      if (this.temperatureInput) this.temperatureInput.value = this.config.temperature;
      if (this.maxTokensInput) this.maxTokensInput.value = this.config.maxTokens;
      if (this.shortcutKeyInput) this.shortcutKeyInput.value = this.config.shortcutKey;
      if (this.enableShortcutsCheckbox) this.enableShortcutsCheckbox.checked = this.config.enableShortcuts;
      if (this.enableSelectionCheckbox) this.enableSelectionCheckbox.checked = this.config.enableSelection;
      if (this.enableDoubleGChatCheckbox) this.enableDoubleGChatCheckbox.checked = this.config.enableDoubleGChat;
      if (this.isPinnedCheckbox) this.isPinnedCheckbox.checked = this.config.isPinned;
      if (this.defaultWidthInput) this.defaultWidthInput.value = this.config.defaultSize.width;
      if (this.defaultHeightInput) this.defaultHeightInput.value = this.config.defaultSize.height;
      if (this.themeSelect) this.themeSelect.value = this.config.theme;
      if (this.fontSizeSelect) this.fontSizeSelect.value = this.config.fontSize;
      
      // 更新发送按钮状态
      this.toggleSendButton();
      
      console.log('修复版：UI更新完成');
    }

    // 其余的方法（添加消息、自动调整文本框、拖拽、调整大小等）保持不变
    async sendMessage() {
      if (this.isProcessing) return;
      
      const message = this.userInput.value.trim();
      if (!message) {
        this.showMessage('请输入问题内容', 'system');
        return;
      }
      
      if (!this.config.apiKey) {
        this.showMessage('请先在配置页面设置API密钥', 'system');
        return;
      }
      
      if (this.isProcessing) {
        this.showMessage('正在处理请求，请稍后再试', 'system');
        return;
      }
      
      this.isProcessing = true;
      this.sendBtn.disabled = true;
      this.userInput.disabled = true;
      
      this.addMessage(message, 'user');
      this.userInput.value = '';
      this.autoResizeTextarea(this.userInput);
      this.toggleSendButton();
      
      try {
        const response = await this.callAIAPI(message);
        this.addMessage(response, 'assistant');
      } catch (error) {
        console.error('API调用失败:', error);
        let errorMessage = '抱歉，处理请求时出错';
        
        if (error.message.includes('401')) {
          errorMessage = '请检查API密钥配置是否正确';
        } else if (error.message.includes('network')) {
          errorMessage = '请检查您的网络连接';
        }
        
        this.addMessage(errorMessage, 'system');
      } finally {
        this.isProcessing = false;
        this.sendBtn.disabled = false;
        this.userInput.disabled = false;
        this.toggleSendButton();
      }
    }

    async callAIAPI(message) {
      const platform = AI_ASSISTANT_NS.AI_PLATFORMS[this.config.platform];
      if (!platform) {
        throw new Error('不支持的AI平台');
      }
      
      let apiUrl = platform.apiUrl;
      let headers = {
        'Content-Type': 'application/json'
      };
      
      let body = {
        model: this.config.model,
        messages: [
          { role: 'user', content: message }
        ],
        temperature: this.config.temperature,
        max_tokens: this.config.maxTokens
      };
      
      // 根据平台设置特定的认证和参数
      switch (this.config.platform) {
        case 'openai':
          headers['Authorization'] = `Bearer ${this.config.apiKey}`;
          break;
        case 'wenxin':
          // 百度文心一言需要access_token
          const accessToken = await this.getBaiduAccessToken();
          apiUrl += `?access_token=${accessToken}`;
          body = {
            messages: [
              { role: 'user', content: message }
            ],
            temperature: this.config.temperature,
            max_tokens: this.config.maxTokens
          };
          break;
        case 'tongyi':
          headers['Authorization'] = `Bearer ${this.config.apiKey}`;
          body = {
            model: this.config.model,
            input: {
              messages: [
                { role: 'user', content: message }
              ]
            },
            parameters: {
              temperature: this.config.temperature,
              max_tokens: this.config.maxTokens
            }
          };
          break;
        case 'deepseek':
          headers['Authorization'] = `Bearer ${this.config.apiKey}`;
          break;
      }
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body)
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      // 根据平台解析响应
      switch (this.config.platform) {
        case 'openai':
        case 'deepseek':
          return data.choices[0].message.content;
        case 'wenxin':
          return data.result;
        case 'tongyi':
          return data.output.choices[0].message.content;
        default:
          return data.choices[0].message.content;
      }
    }

    // 其余的方法（添加消息、自动调整文本框、拖拽、调整大小等）保持不变
    addMessage(content, role) {
      const messageDiv = document.createElement('div');
      messageDiv.className = `chat-message ${role}`;
      messageDiv.textContent = content;
      
      const style = `
        margin-bottom: 12px;
        padding: 12px 16px;
        border-radius: 12px;
        font-size: 14px;
        line-height: 1.5;
        max-width: 85%;
        word-wrap: break-word;
      `;
      
      if (role === 'user') {
        messageDiv.style.cssText = style + `
          background: #4285f4;
          color: white;
          margin-left: auto;
        `;
      } else if (role === 'assistant') {
        messageDiv.style.cssText = style + `
          background: #f5f5f5;
          color: #333;
          margin-right: auto;
        `;
      } else {
        messageDiv.style.cssText = style + `
          background: #fff3cd;
          color: #856404;
          margin-right: auto;
          font-style: italic;
        `;
      }
      
      this.chatMessages.appendChild(messageDiv);
      this.scrollToBottom();
    }

    showMessage(message, role) {
      this.addMessage(message, role);
    }

    scrollToBottom() {
      this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    autoResizeTextarea(textarea) {
      textarea.style.height = '48px';
      const maxHeight = 120;
      const newHeight = Math.min(textarea.scrollHeight, maxHeight);
      textarea.style.height = newHeight + 'px';
    }

    initDrag() {
      if (!this.dragHeader) return;
      
      this.dragHeader.addEventListener('mousedown', (e) => {
        this.isDragging = true;
        this.dragOffset.x = e.clientX - this.container.offsetLeft;
        this.dragOffset.y = e.clientY - this.container.offsetTop;
        this.dragHeader.style.cursor = 'grabbing';
      });
      
      document.addEventListener('mousemove', (e) => {
        if (this.isDragging) {
          const x = e.clientX - this.dragOffset.x;
          const y = e.clientY - this.dragOffset.y;
          this.container.style.left = x + 'px';
          this.container.style.top = y + 'px';
          this.container.style.right = 'auto';
          this.container.style.bottom = 'auto';
        }
      });
      
      document.addEventListener('mouseup', () => {
        if (this.isDragging) {
          this.isDragging = false;
          this.dragHeader.style.cursor = 'grab';
          this.savePosition();
        }
      });
    }

    initResize() {
      const resizeHandle = this.container.querySelector('.resize-handle');
      if (!resizeHandle) return;
      
      resizeHandle.addEventListener('mousedown', (e) => {
        this.isResizing = true;
        this.resizeStart.x = e.clientX;
        this.resizeStart.y = e.clientY;
        this.resizeStart.width = this.container.offsetWidth;
        this.resizeStart.height = this.container.offsetHeight;
        e.preventDefault();
      });
      
      document.addEventListener('mousemove', (e) => {
        if (this.isResizing) {
          const deltaX = e.clientX - this.resizeStart.x;
          const deltaY = e.clientY - this.resizeStart.y;
          const newWidth = Math.max(300, this.resizeStart.width + deltaX);
          const newHeight = Math.max(400, this.resizeStart.height + deltaY);
          this.container.style.width = newWidth + 'px';
          this.container.style.height = newHeight + 'px';
        }
      });
      
      document.addEventListener('mouseup', () => {
        if (this.isResizing) {
          this.isResizing = false;
          this.saveSize();
        }
      });
    }

    async savePosition() {
      const rect = this.container.getBoundingClientRect();
      this.config.position = { x: rect.left, y: rect.top };
      const result = await chrome.storage.sync.get(['config']);
      const currentConfig = result.config || {};
      await chrome.storage.sync.set({ 
        config: { ...currentConfig, position: this.config.position } 
      });
    }

    async saveSize() {
      const rect = this.container.getBoundingClientRect();
      this.config.floatingSize = { width: rect.width, height: rect.height };
      const result = await chrome.storage.sync.get(['config']);
      const currentConfig = result.config || {};
      await chrome.storage.sync.set({ 
        config: { ...currentConfig, floatingSize: this.config.floatingSize } 
      });
    }

    close() {
      this.container.style.display = 'none';
    }

    togglePin() {
      this.config.isPinned = !this.config.isPinned;
      this.pinBtn.textContent = this.config.isPinned ? '📍' : '📌';
      this.saveFeatures();
    }

    async saveFeatures() {
      const result = await chrome.storage.sync.get(['config']);
      const currentConfig = result.config || {};
      await chrome.storage.sync.set({ 
        config: { ...currentConfig, isPinned: this.config.isPinned } 
      });
    }

    async getBaiduAccessToken() {
      // 这里需要实现百度access_token获取逻辑
      // 暂时返回空字符串
      return '';
    }
  }

  // 初始化浮动窗口
  console.log('修复版：开始初始化浮动窗口...');

  try {
    // 等待DOM加载完成
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        console.log('修复版：DOM加载完成，初始化浮动窗口');
        AI_ASSISTANT_NS.floatingWindow = new FloatingWindow();
      });
    } else {
      console.log('修复版：DOM已加载，立即初始化浮动窗口');
      AI_ASSISTANT_NS.floatingWindow = new FloatingWindow();
    }
    
    console.log('修复版：浮动窗口初始化完成');
  } catch (error) {
    console.error('修复版：浮动窗口初始化失败:', error);
  }

  // 将FloatingWindow类暴露到全局作用域
  AI_ASSISTANT_NS.FloatingWindow = FloatingWindow;
  
  console.log('修复版floating.js加载完成');
})();