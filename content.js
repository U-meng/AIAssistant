// 内容脚本 - 用于获取页面内容和显示弹窗

// 弹窗管理器
class FloatingWindowManager {
  constructor() {
    this.container = null;
    this.isVisible = false;
    this.isDragging = false;
    this.dragOffset = { x: 0, y: 0 };
    this.isResizing = false;
    this.resizeStart = { x: 0, y: 0, width: 0, height: 0 };
    this.config = null;
    this.keySequence = '';
    this.wakeupKey = 'gg';
    this.keyTimeout = null;
    this.chatHistory = []; // 存储对话历史
    this.loadPosition();
    this.loadConfig();
    this.setupWakeupListener();
  }

  // 加载配置
  async loadConfig() {
    console.log('Loading config...');
    const result = await chrome.storage.sync.get(['config']);
    this.config = result.config || null;
    console.log('Config loaded:', this.config);
  }
  async loadPosition() {
    const result = await chrome.storage.sync.get(['config']);
    const config = result.config || {};
    this.savedPosition = config.floatingPosition || { x: null, y: null };
    this.savedSize = config.floatingSize || { width: 380, height: 520 };
  }

  // 保存位置到存储
  async savePosition(x, y) {
    const result = await chrome.storage.sync.get(['config']);
    const config = result.config || {};
    config.floatingPosition = { x, y };
    await chrome.storage.sync.set({ config });
  }

  // 保存大小到存储
  async saveSize(width, height) {
    const result = await chrome.storage.sync.get(['config']);
    const config = result.config || {};
    config.floatingSize = { width, height };
    await chrome.storage.sync.set({ config });
  }

  // 更新唤醒键
  updateWakeupKey(newKey) {
    if (newKey && newKey.trim()) {
      this.wakeupKey = newKey.trim();
      console.log('Wakeup key updated:', this.wakeupKey);
      // 重置键序列，避免使用旧的序列
      this.keySequence = '';
    }
  }

  // 设置快捷键唤醒监听器
  setupWakeupListener() {
    console.log('Setting up wakeup key listener...');
    
    // 键盘事件监听器
    const handleKeyPress = (event) => {
      // 只处理字母和数字键，忽略修饰键
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
        // 清除之前的超时
        if (this.keyTimeout) {
          clearTimeout(this.keyTimeout);
        }
        
        // 添加当前按键到序列
        this.keySequence += event.key.toLowerCase();
        console.log('Key pressed:', event.key, 'Current sequence:', this.keySequence);
        
        // 检查序列是否匹配唤醒键
        if (this.keySequence === this.wakeupKey.toLowerCase()) {
          console.log('Wakeup key sequence matched:', this.wakeupKey);
          this.show();
          this.keySequence = ''; // 重置序列
        } else if (!this.keySequence.endsWith(this.wakeupKey.toLowerCase().substring(0, this.keySequence.length))) {
          // 如果当前序列不是唤醒键的前缀，重置
          console.log('Sequence does not match prefix, resetting');
          this.keySequence = event.key.toLowerCase();
        }
        
        // 设置超时，1秒后重置序列
        this.keyTimeout = setTimeout(() => {
          console.log('Key sequence timeout, resetting');
          this.keySequence = '';
        }, 1000);
      }
    };
    
    // 添加全局键盘事件监听器
    document.addEventListener('keydown', handleKeyPress.bind(this));
    console.log('Wakeup key listener setup completed');
  }

  // 创建弹窗
  async create() {
    try {
      console.log('FloatingWindowManager.create() called');
      console.log('Current container state:', this.container);
      
      if (this.container) {
        console.log('Container already exists, showing existing container');
        this.show();
        return;
      }

      // 等待配置加载
      console.log('Loading position configuration...');
      await this.loadPosition();
      console.log('Position configuration loaded:', this.savedPosition, this.savedSize);

      // 创建容器
      console.log('Creating container element...');
      this.container = document.createElement('div');
      this.container.id = 'ai-assistant-floating-window';
      console.log('Container created with ID:', this.container.id);
    
    // 设置初始位置和大小
    const defaultRight = this.savedPosition.x !== null ? `${window.innerWidth - this.savedPosition.x - this.savedSize.width}px` : '50px';
    const defaultBottom = this.savedPosition.y !== null ? `${window.innerHeight - this.savedPosition.y - this.savedSize.height}px` : '50px';
    
    this.container.style.cssText = `
      position: fixed;
      ${this.savedPosition.x !== null ? `left: ${this.savedPosition.x}px;` : `right: ${defaultRight};`}
      ${this.savedPosition.y !== null ? `top: ${this.savedPosition.y}px;` : `bottom: ${defaultBottom};`}
      width: ${this.savedSize.width}px;
      height: ${this.savedSize.height}px;
      z-index: 2147483647;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
      border-radius: 12px;
      overflow: hidden;
      transition: transform 0.3s ease;
      background: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      flex-direction: column;
    `;

    // 创建调整大小手柄
    const resizeHandle = document.createElement('div');
    resizeHandle.style.cssText = `
      position: absolute;
      bottom: 0;
      right: 0;
      width: 20px;
      height: 20px;
      cursor: nwse-resize;
      z-index: 10;
    `;
    this.container.appendChild(resizeHandle);

    // 创建拖拽头部
    const dragHeader = document.createElement('div');
    dragHeader.id = 'dragHeader';
    dragHeader.className = 'drag-header';
    dragHeader.style.cssText = `
      height: 50px;
      background: #ffffff;
      border-bottom: 1px solid #e0e0e0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      cursor: grab;
      user-select: none;
    `;

    // 头部标题
    const title = document.createElement('div');
    title.className = 'title';
    title.style.cssText = `
      color: #333333;
      font-size: 16px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 8px;
    `;
    title.innerHTML = '🤖 AI助手';
    dragHeader.appendChild(title);

    // 头部控制按钮
    const controls = document.createElement('div');
    controls.className = 'controls';
    controls.style.cssText = `
      display: flex;
      align-items: center;
      gap: 12px;
    `;

    // 置顶按钮
    const pinBtn = document.createElement('button');
    pinBtn.id = 'pinBtn';
    pinBtn.title = '窗口置顶';
    pinBtn.innerHTML = '📌';
    pinBtn.style.cssText = `
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 4px;
      background: #f5f5f5;
      color: #666666;
      cursor: pointer;
      font-size: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
    `;
    pinBtn.addEventListener('mouseover', () => {
      pinBtn.style.background = '#e0e0e0';
    });
    pinBtn.addEventListener('mouseout', () => {
      pinBtn.style.background = '#f5f5f5';
    });
    controls.appendChild(pinBtn);

    // 关闭按钮
    const closeBtn = document.createElement('button');
    closeBtn.id = 'closeBtn';
    closeBtn.className = 'close-btn';
    closeBtn.title = '关闭';
    closeBtn.innerHTML = '✕';
    closeBtn.style.cssText = `
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 4px;
      background: #f5f5f5;
      color: #666666;
      cursor: pointer;
      font-size: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
    `;
    closeBtn.addEventListener('mouseover', () => {
      closeBtn.style.background = '#ffebee';
      closeBtn.style.color = '#dc3545';
    });
    closeBtn.addEventListener('mouseout', () => {
      closeBtn.style.background = '#f5f5f5';
      closeBtn.style.color = '#666666';
    });
    closeBtn.addEventListener('click', () => {
      this.close();
    });
    controls.appendChild(closeBtn);

    dragHeader.appendChild(controls);
    this.container.appendChild(dragHeader);

    // 创建内容区域
    const content = document.createElement('div');
    content.className = 'content';
    content.style.cssText = `
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    `;

    // 创建标签页导航
    const tabNav = document.createElement('div');
    tabNav.className = 'tab-nav';
    tabNav.style.cssText = `
      display: flex;
      background: #f5f5f5;
      padding: 8px 8px 0;
      gap: 4px;
    `;

    // 对话标签
    const chatTabBtn = document.createElement('button');
    chatTabBtn.className = 'tab-btn active';
    chatTabBtn.setAttribute('data-tab', 'chat');
    chatTabBtn.textContent = '对话';
    chatTabBtn.style.cssText = `
      flex: 1;
      padding: 10px 8px;
      border: none;
      background: transparent;
      border-radius: 8px 8px 0 0;
      cursor: pointer;
      font-size: 12px;
      color: #666;
      transition: all 0.2s;
    `;
    tabNav.appendChild(chatTabBtn);

    // 配置标签
    const configTabBtn = document.createElement('button');
    configTabBtn.className = 'tab-btn';
    configTabBtn.setAttribute('data-tab', 'config');
    configTabBtn.textContent = '配置';
    configTabBtn.style.cssText = `
      flex: 1;
      padding: 10px 8px;
      border: none;
      background: transparent;
      border-radius: 8px 8px 0 0;
      cursor: pointer;
      font-size: 12px;
      color: #666;
      transition: all 0.2s;
    `;
    tabNav.appendChild(configTabBtn);

    // 设置标签
    const settingsTabBtn = document.createElement('button');
    settingsTabBtn.className = 'tab-btn';
    settingsTabBtn.setAttribute('data-tab', 'settings');
    settingsTabBtn.textContent = '设置';
    settingsTabBtn.style.cssText = `
      flex: 1;
      padding: 10px 8px;
      border: none;
      background: transparent;
      border-radius: 8px 8px 0 0;
      cursor: pointer;
      font-size: 12px;
      color: #666;
      transition: all 0.2s;
    `;
    tabNav.appendChild(settingsTabBtn);

    content.appendChild(tabNav);

    // 对话标签页内容
    const chatTab = document.createElement('div');
    chatTab.id = 'chat-tab';
    chatTab.className = 'tab-content active';
    chatTab.style.cssText = `
      flex: 1;
      display: flex;
      flex-direction: column;
      padding: 12px;
      overflow-y: auto;
    `;

    const chatContainer = document.createElement('div');
    chatContainer.className = 'chat-container';
    chatContainer.style.cssText = `
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    `;

    const chatMessages = document.createElement('div');
    chatMessages.id = 'chatMessages';
    chatMessages.className = 'chat-messages';
    chatMessages.style.cssText = `
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      background: #f9f9f9;
    `;

    const systemMessage = document.createElement('div');
    systemMessage.className = 'chat-message system';
    systemMessage.textContent = '请输入您的问题开始对话...';
    systemMessage.style.cssText = `
      margin-bottom: 16px;
      padding: 12px 16px;
      border-radius: 12px;
      font-size: 14px;
      line-height: 1.5;
      max-width: 85%;
      background: #f5f5f5;
      font-style: italic;
      color: #666666;
    `;
    chatMessages.appendChild(systemMessage);

    const chatInputArea = document.createElement('div');
    chatInputArea.className = 'chat-input-area';
    chatInputArea.style.cssText = `
      padding: 16px;
      background: white;
      border-top: 1px solid #e0e0e0;
    `;

    const inputContainer = document.createElement('div');
    inputContainer.className = 'input-container';
    inputContainer.style.cssText = `
      display: flex;
      align-items: flex-end;
      gap: 8px;
    `;

    const userInput = document.createElement('textarea');
    userInput.id = 'userInput';
    userInput.placeholder = 'Message...';
    userInput.style.cssText = `
      flex: 1;
      padding: 12px 16px;
      border: 1px solid #e0e0e0;
      border-radius: 16px;
      resize: none;
      height: 48px;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.4;
      transition: all 0.2s;
    `;
    userInput.addEventListener('focus', () => {
      userInput.style.outline = 'none';
      userInput.style.borderColor = '#4285f4';
      userInput.style.boxShadow = '0 0 0 2px rgba(66, 133, 244, 0.1)';
    });
    userInput.addEventListener('blur', () => {
      userInput.style.borderColor = '#e0e0e0';
      userInput.style.boxShadow = 'none';
    });

    const sendBtn = document.createElement('button');
    sendBtn.id = 'sendBtn';
    sendBtn.className = 'btn btn-primary';
    sendBtn.disabled = true;
    sendBtn.textContent = '↑';
    sendBtn.style.cssText = `
      width: 48px;
      height: 48px;
      margin-top: 0;
      border-radius: 50%;
      font-size: 16px;
      padding: 0;
      border: none;
      background: #4285f4;
      color: white;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      justify-content: center;
    `;
    sendBtn.addEventListener('mouseover', () => {
      if (!sendBtn.disabled) {
        sendBtn.style.background = '#3367d6';
      }
    });
    sendBtn.addEventListener('mouseout', () => {
      if (!sendBtn.disabled) {
        sendBtn.style.background = '#4285f4';
      }
    });
    
    // 添加用户输入事件监听器，当有输入时启用发送按钮
    userInput.addEventListener('input', () => {
      const hasInput = userInput.value.trim().length > 0;
      sendBtn.disabled = !hasInput;
      console.log('User input changed, sendBtn disabled:', sendBtn.disabled);
    });
    
    // 添加发送按钮点击事件监听器
    sendBtn.addEventListener('click', () => {
      const message = userInput.value.trim();
      if (message) {
        console.log('Send button clicked, sending message:', message);
        // 调用sendToAI方法获取AI回复
        this.sendToAI(message);
        userInput.value = '';
        sendBtn.disabled = true;
        
        // 在聊天区域显示用户消息
        this.displayMessage('user', message);
      }
    });
    
    // 添加回车键发送消息
    userInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const message = userInput.value.trim();
        if (message) {
          console.log('Enter pressed, sending message:', message);
          // 调用sendToAI方法获取AI回复
          this.sendToAI(message);
          userInput.value = '';
          sendBtn.disabled = true;
          
          // 在聊天区域显示用户消息
          this.displayMessage('user', message);
        }
      }
    });

    inputContainer.appendChild(userInput);
    inputContainer.appendChild(sendBtn);
    chatInputArea.appendChild(inputContainer);
    chatContainer.appendChild(chatMessages);
    chatContainer.appendChild(chatInputArea);
    chatTab.appendChild(chatContainer);

    // 配置标签页内容
    const configTab = document.createElement('div');
    configTab.id = 'config-tab';
    configTab.className = 'tab-content';
    configTab.style.cssText = `
      flex: 1;
      display: none;
      flex-direction: column;
      padding: 12px;
      overflow-y: auto;
    `;

    const platformGroup = document.createElement('div');
    platformGroup.className = 'form-group';
    platformGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const platformLabel = document.createElement('label');
    platformLabel.textContent = 'AI平台';
    platformLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const platformSelect = document.createElement('select');
    platformSelect.id = 'platform';
    platformSelect.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const platforms = ['openai', 'wenxin', 'tongyi', 'deepseek'];
    const platformNames = ['OpenAI', '文心一言', '通义千问', 'DeepSeek'];
    platforms.forEach((platform, index) => {
        const option = document.createElement('option');
        option.value = platform;
        option.textContent = platformNames[index];
        platformSelect.appendChild(option);
    });
    
    // 添加平台选择事件监听器
    platformSelect.addEventListener('change', (e) => {
        console.log('Platform changed to:', e.target.value);
        
        // 当平台改变时，通知floating.js更新模型选项
        if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow && 
            window.AI_ASSISTANT_NS.floatingWindow.updateModelOptions) {
            console.log('Calling updateModelOptions from content.js');
            window.AI_ASSISTANT_NS.floatingWindow.updateModelOptions();
        } else {
            console.log('floatingWindow not ready, cannot update model options');
        }
    });

    platformGroup.appendChild(platformLabel);
    platformGroup.appendChild(platformSelect);

    const apiKeyGroup = document.createElement('div');
    apiKeyGroup.className = 'form-group';
    apiKeyGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const apiKeyLabel = document.createElement('label');
    apiKeyLabel.textContent = 'API密钥';
    apiKeyLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const apiKeyInput = document.createElement('input');
    apiKeyInput.type = 'password';
    apiKeyInput.id = 'apiKey';
    apiKeyInput.placeholder = '输入API密钥';
    apiKeyInput.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const apiHint = document.createElement('div');
    apiHint.id = 'apiHint';
    apiHint.className = 'hint';
    apiHint.style.cssText = `
      font-size: 11px;
      color: #999;
      margin-top: 4px;
    `;

    apiKeyGroup.appendChild(apiKeyLabel);
    apiKeyGroup.appendChild(apiKeyInput);
    apiKeyGroup.appendChild(apiHint);

    const modelGroup = document.createElement('div');
    modelGroup.className = 'form-group';
    modelGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const modelLabel = document.createElement('label');
    modelLabel.textContent = '模型选择';
    modelLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const modelSelect = document.createElement('select');
    modelSelect.id = 'model';
    modelSelect.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const modelOption = document.createElement('option');
    modelOption.value = '';
    modelOption.textContent = '请先选择平台';
    modelSelect.appendChild(modelOption);

    modelGroup.appendChild(modelLabel);
    modelGroup.appendChild(modelSelect);
    
    // 保存对创建元素的引用，用于后续传递
    this.createdElements = {
      platformSelect,
      modelSelect,
      apiKeyInput,
      apiHint
    };
    
    // 应用已加载的配置
    this.applySavedConfig();
    
    // 直接在content.js中实现模型选择逻辑
    console.log('准备调用setupModelSelectionLogic方法...');
    try {
      this.setupModelSelectionLogic();
      console.log('✅ setupModelSelectionLogic方法调用成功');
    } catch (error) {
      console.error('❌ setupModelSelectionLogic方法调用失败:', error);
      console.error('Error stack:', error.stack);
    }
    
    console.log('✅ 配置元素创建完成，模型选择逻辑已设置');

    const saveConfigBtn = document.createElement('button');
    saveConfigBtn.id = 'saveConfig';
    saveConfigBtn.className = 'btn btn-primary';
    saveConfigBtn.textContent = '保存配置';
    saveConfigBtn.style.cssText = `
      width: 100%;
      padding: 10px 16px;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s;
      margin-top: 8px;
      background: #4285f4;
      color: white;
    `;
    saveConfigBtn.addEventListener('mouseover', () => {
      saveConfigBtn.style.background = '#3367d6';
    });
    saveConfigBtn.addEventListener('mouseout', () => {
      saveConfigBtn.style.background = '#4285f4';
    });
    
    // 保存配置按钮点击事件
    saveConfigBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      console.log('Save config button clicked in content.js');
      
      // 获取当前配置
      const platform = platformSelect.value;
      const model = modelSelect.value;
      const apiKey = apiKeyInput.value;
      
      console.log('Saving config:', { platform, model, apiKey });
      
      // 验证配置
      if (!platform) {
        console.error('❌ 请选择AI平台');
        alert('请选择AI平台');
        return;
      }
      
      if (!apiKey) {
        console.error('❌ 请输入API密钥');
        alert('请输入API密钥');
        return;
      }
      
      if (!model) {
        console.error('❌ 请选择模型');
        alert('请选择模型');
        return;
      }
      
      // 保存配置到Chrome存储
      chrome.storage.sync.set({
        config: {
          platform,
          model,
          apiKey
        }
      }, () => {
        console.log('✅ 配置保存成功');
        alert('配置保存成功');
        
        // 更新当前实例的配置
        this.config = {
          platform,
          model,
          apiKey
        };
      });
    });

    configTab.appendChild(platformGroup);
    configTab.appendChild(apiKeyGroup);
    configTab.appendChild(modelGroup);
    configTab.appendChild(saveConfigBtn);

    // 设置标签页内容
    const settingsTab = document.createElement('div');
    settingsTab.id = 'settings-tab';
    settingsTab.className = 'tab-content';
    settingsTab.style.cssText = `
      flex: 1;
      display: none;
      flex-direction: column;
      padding: 12px;
      overflow-y: auto;
    `;

    // AI参数设置
    const aiSection = document.createElement('div');
    aiSection.className = 'section';
    aiSection.style.cssText = `
      margin-bottom: 24px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    `;

    const aiSectionTitle = document.createElement('h4');
    aiSectionTitle.textContent = 'AI参数设置';
    aiSectionTitle.style.cssText = `
      margin-top: 0;
      margin-bottom: 16px;
      font-size: 14px;
      font-weight: 600;
      color: #4285f4;
    `;

    const formRow = document.createElement('div');
    formRow.className = 'form-row';
    formRow.style.cssText = `
      display: flex;
      gap: 8px;
    `;

    const temperatureGroup = document.createElement('div');
    temperatureGroup.className = 'form-group';
    temperatureGroup.style.cssText = `
      flex: 1;
      margin-bottom: 12px;
    `;

    const temperatureLabel = document.createElement('label');
    temperatureLabel.textContent = '温度';
    temperatureLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const temperatureInput = document.createElement('input');
    temperatureInput.type = 'number';
    temperatureInput.id = 'temperature';
    temperatureInput.min = '0';
    temperatureInput.max = '2';
    temperatureInput.step = '0.1';
    temperatureInput.value = '0.7';
    temperatureInput.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    temperatureGroup.appendChild(temperatureLabel);
    temperatureGroup.appendChild(temperatureInput);

    const maxTokensGroup = document.createElement('div');
    maxTokensGroup.className = 'form-group';
    maxTokensGroup.style.cssText = `
      flex: 1;
      margin-bottom: 12px;
    `;

    const maxTokensLabel = document.createElement('label');
    maxTokensLabel.textContent = '最大Token';
    maxTokensLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const maxTokensInput = document.createElement('input');
    maxTokensInput.type = 'number';
    maxTokensInput.id = 'maxTokens';
    maxTokensInput.min = '100';
    maxTokensInput.max = '4000';
    maxTokensInput.step = '100';
    maxTokensInput.value = '1000';
    maxTokensInput.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    maxTokensGroup.appendChild(maxTokensLabel);
    maxTokensGroup.appendChild(maxTokensInput);
    formRow.appendChild(temperatureGroup);
    formRow.appendChild(maxTokensGroup);
    aiSection.appendChild(aiSectionTitle);
    aiSection.appendChild(formRow);

    // 快捷功能设置
    const shortcutSection = document.createElement('div');
    shortcutSection.className = 'section';
    shortcutSection.style.cssText = `
      margin-bottom: 24px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    `;

    const shortcutSectionTitle = document.createElement('h4');
    shortcutSectionTitle.textContent = '快捷功能设置';
    shortcutSectionTitle.style.cssText = `
      margin-top: 0;
      margin-bottom: 16px;
      font-size: 14px;
      font-weight: 600;
      color: #4285f4;
    `;

    const shortcutKeyGroup = document.createElement('div');
    shortcutKeyGroup.className = 'form-group';
    shortcutKeyGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const shortcutKeyLabel = document.createElement('label');
    shortcutKeyLabel.textContent = '快捷键';
    shortcutKeyLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const shortcutKeyInput = document.createElement('input');
    shortcutKeyInput.type = 'text';
    shortcutKeyInput.id = 'shortcutKey';
    shortcutKeyInput.value = 'Q';
    shortcutKeyInput.maxLength = '1';
    shortcutKeyInput.style.cssText = `
      width: 60px;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const shortcutPreview = document.createElement('span');
    shortcutPreview.id = 'shortcutPreview';
    shortcutPreview.textContent = 'Q';

    const shortcutHint = document.createElement('span');
    shortcutHint.className = 'hint';
    shortcutHint.innerHTML = '快捷键: Command/Ctrl + Shift + ';
    shortcutHint.style.cssText = `
      font-size: 11px;
      color: #999;
      margin-left: 8px;
    `;

    shortcutHint.appendChild(shortcutPreview);
    shortcutKeyGroup.appendChild(shortcutKeyLabel);
    shortcutKeyGroup.appendChild(shortcutKeyInput);
    shortcutKeyGroup.appendChild(shortcutHint);

    const enableShortcutsGroup = document.createElement('div');
    enableShortcutsGroup.className = 'checkbox-group';
    enableShortcutsGroup.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 0;
    `;

    const enableShortcutsCheckbox = document.createElement('input');
    enableShortcutsCheckbox.type = 'checkbox';
    enableShortcutsCheckbox.id = 'enableShortcuts';
    enableShortcutsCheckbox.checked = true;
    enableShortcutsCheckbox.style.cssText = `
      width: 16px;
      height: 16px;
      cursor: pointer;
    `;

    const enableShortcutsLabel = document.createElement('label');
    enableShortcutsLabel.htmlFor = 'enableShortcuts';
    enableShortcutsLabel.textContent = '启用快捷键';
    enableShortcutsLabel.style.cssText = `
      font-size: 13px;
      color: #333;
      cursor: pointer;
    `;

    enableShortcutsGroup.appendChild(enableShortcutsCheckbox);
    enableShortcutsGroup.appendChild(enableShortcutsLabel);

    const enableSelectionGroup = document.createElement('div');
    enableSelectionGroup.className = 'checkbox-group';
    enableSelectionGroup.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 0;
    `;

    const enableSelectionCheckbox = document.createElement('input');
    enableSelectionCheckbox.type = 'checkbox';
    enableSelectionCheckbox.id = 'enableSelection';
    enableSelectionCheckbox.style.cssText = `
      width: 16px;
      height: 16px;
      cursor: pointer;
    `;

    const enableSelectionLabel = document.createElement('label');
    enableSelectionLabel.htmlFor = 'enableSelection';
    enableSelectionLabel.textContent = '划词启用';
    enableSelectionLabel.style.cssText = `
      font-size: 13px;
      color: #333;
      cursor: pointer;
    `;

    enableSelectionGroup.appendChild(enableSelectionCheckbox);
    enableSelectionGroup.appendChild(enableSelectionLabel);

    // 快捷键唤醒设置
    const wakeupKeyGroup = document.createElement('div');
    wakeupKeyGroup.className = 'form-group';
    wakeupKeyGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const wakeupKeyLabel = document.createElement('label');
    wakeupKeyLabel.textContent = '快捷键唤醒';
    wakeupKeyLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const wakeupKeyInput = document.createElement('input');
    wakeupKeyInput.type = 'text';
    wakeupKeyInput.id = 'wakeupKey';
    wakeupKeyInput.value = 'gg';
    wakeupKeyInput.maxLength = '5';
    wakeupKeyInput.style.cssText = `
      width: 100px;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    // 添加输入事件监听器，实时更新唤醒键
    wakeupKeyInput.addEventListener('input', (e) => {
      const newKey = e.target.value;
      console.log('Wakeup key input changed:', newKey);
      // 更新FloatingWindowManager实例中的唤醒键
      if (window.floatingWindowManager) {
        window.floatingWindowManager.updateWakeupKey(newKey);
      }
    });

    const wakeupKeyHint = document.createElement('span');
    wakeupKeyHint.className = 'hint';
    wakeupKeyHint.textContent = '连续输入此快捷键唤醒窗口';
    wakeupKeyHint.style.cssText = `
      font-size: 11px;
      color: #999;
      margin-left: 8px;
    `;

    wakeupKeyGroup.appendChild(wakeupKeyLabel);
    wakeupKeyGroup.appendChild(wakeupKeyInput);
    wakeupKeyGroup.appendChild(wakeupKeyHint);

    const enableDoubleGChatGroup = document.createElement('div');
    enableDoubleGChatGroup.className = 'checkbox-group';
    enableDoubleGChatGroup.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 0;
    `;

    const enableDoubleGChatCheckbox = document.createElement('input');
    enableDoubleGChatCheckbox.type = 'checkbox';
    enableDoubleGChatCheckbox.id = 'enableDoubleGChat';
    enableDoubleGChatCheckbox.style.cssText = `
      width: 16px;
      height: 16px;
      cursor: pointer;
    `;

    const enableDoubleGChatLabel = document.createElement('label');
    enableDoubleGChatLabel.htmlFor = 'enableDoubleGChat';
    enableDoubleGChatLabel.textContent = '启用双击"G"键开始聊天';
    enableDoubleGChatLabel.style.cssText = `
      font-size: 13px;
      color: #333;
      cursor: pointer;
    `;

    enableDoubleGChatGroup.appendChild(enableDoubleGChatCheckbox);
    enableDoubleGChatGroup.appendChild(enableDoubleGChatLabel);

    shortcutSection.appendChild(shortcutSectionTitle);
    shortcutSection.appendChild(shortcutKeyGroup);
    shortcutSection.appendChild(enableShortcutsGroup);
    shortcutSection.appendChild(enableSelectionGroup);
    shortcutSection.appendChild(wakeupKeyGroup);
    shortcutSection.appendChild(enableDoubleGChatGroup);

    // 窗口设置
    const windowSection = document.createElement('div');
    windowSection.className = 'section';
    windowSection.style.cssText = `
      margin-bottom: 24px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    `;

    const windowSectionTitle = document.createElement('h4');
    windowSectionTitle.textContent = '窗口设置';
    windowSectionTitle.style.cssText = `
      margin-top: 0;
      margin-bottom: 16px;
      font-size: 14px;
      font-weight: 600;
      color: #4285f4;
    `;

    const defaultSizeGroup = document.createElement('div');
    defaultSizeGroup.className = 'form-group';
    defaultSizeGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const defaultSizeLabel = document.createElement('label');
    defaultSizeLabel.textContent = '默认窗口大小';
    defaultSizeLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const defaultSizeRow = document.createElement('div');
    defaultSizeRow.className = 'form-row';
    defaultSizeRow.style.cssText = `
      display: flex;
      gap: 8px;
    `;

    const defaultWidthGroup = document.createElement('div');
    defaultWidthGroup.className = 'form-group';
    defaultWidthGroup.style.cssText = `
      flex: 1;
    `;

    const defaultWidthLabel = document.createElement('label');
    defaultWidthLabel.textContent = '宽度';
    defaultWidthLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const defaultWidthInput = document.createElement('input');
    defaultWidthInput.type = 'number';
    defaultWidthInput.id = 'defaultWidth';
    defaultWidthInput.min = '300';
    defaultWidthInput.max = '800';
    defaultWidthInput.step = '10';
    defaultWidthInput.value = '380';
    defaultWidthInput.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const defaultHeightGroup = document.createElement('div');
    defaultHeightGroup.className = 'form-group';
    defaultHeightGroup.style.cssText = `
      flex: 1;
    `;

    const defaultHeightLabel = document.createElement('label');
    defaultHeightLabel.textContent = '高度';
    defaultHeightLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const defaultHeightInput = document.createElement('input');
    defaultHeightInput.type = 'number';
    defaultHeightInput.id = 'defaultHeight';
    defaultHeightInput.min = '400';
    defaultHeightInput.max = '1000';
    defaultHeightInput.step = '10';
    defaultHeightInput.value = '520';
    defaultHeightInput.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    defaultWidthGroup.appendChild(defaultWidthLabel);
    defaultWidthGroup.appendChild(defaultWidthInput);
    defaultHeightGroup.appendChild(defaultHeightLabel);
    defaultHeightGroup.appendChild(defaultHeightInput);
    defaultSizeRow.appendChild(defaultWidthGroup);
    defaultSizeRow.appendChild(defaultHeightGroup);
    defaultSizeGroup.appendChild(defaultSizeLabel);
    defaultSizeGroup.appendChild(defaultSizeRow);

    windowSection.appendChild(windowSectionTitle);
    windowSection.appendChild(defaultSizeGroup);

    // 外观设置
    const appearanceSection = document.createElement('div');
    appearanceSection.className = 'section';
    appearanceSection.style.cssText = `
      margin-bottom: 24px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    `;

    const appearanceSectionTitle = document.createElement('h4');
    appearanceSectionTitle.textContent = '外观设置';
    appearanceSectionTitle.style.cssText = `
      margin-top: 0;
      margin-bottom: 16px;
      font-size: 14px;
      font-weight: 600;
      color: #4285f4;
    `;

    const themeGroup = document.createElement('div');
    themeGroup.className = 'form-group';
    themeGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const themeLabel = document.createElement('label');
    themeLabel.textContent = '主题';
    themeLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const themeSelect = document.createElement('select');
    themeSelect.id = 'theme';
    themeSelect.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const themeOptions = ['light', 'dark'];
    const themeNames = ['浅色主题', '深色主题'];
    themeOptions.forEach((theme, index) => {
      const option = document.createElement('option');
      option.value = theme;
      option.textContent = themeNames[index];
      themeSelect.appendChild(option);
    });

    themeGroup.appendChild(themeLabel);
    themeGroup.appendChild(themeSelect);

    const fontSizeGroup = document.createElement('div');
    fontSizeGroup.className = 'form-group';
    fontSizeGroup.style.cssText = `
      margin-bottom: 12px;
    `;

    const fontSizeLabel = document.createElement('label');
    fontSizeLabel.textContent = '字体大小';
    fontSizeLabel.style.cssText = `
      display: block;
      font-size: 12px;
      color: #666;
      margin-bottom: 4px;
    `;

    const fontSizeSelect = document.createElement('select');
    fontSizeSelect.id = 'fontSize';
    fontSizeSelect.style.cssText = `
      width: 100%;
      padding: 8px 10px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      transition: border-color 0.2s;
    `;

    const fontSizeOptions = ['small', 'medium', 'large'];
    const fontSizeNames = ['小', '中', '大'];
    fontSizeOptions.forEach((size, index) => {
      const option = document.createElement('option');
      option.value = size;
      option.textContent = fontSizeNames[index];
      if (size === 'medium') {
        option.selected = true;
      }
      fontSizeSelect.appendChild(option);
    });

    fontSizeGroup.appendChild(fontSizeLabel);
    fontSizeGroup.appendChild(fontSizeSelect);

    appearanceSection.appendChild(appearanceSectionTitle);
    appearanceSection.appendChild(themeGroup);
    appearanceSection.appendChild(fontSizeGroup);

    const saveSettingsBtn = document.createElement('button');
    saveSettingsBtn.id = 'saveSettings';
    saveSettingsBtn.className = 'btn btn-primary';
    saveSettingsBtn.textContent = '保存设置';
    saveSettingsBtn.style.cssText = `
      width: 100%;
      padding: 10px 16px;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s;
      margin-top: 8px;
      background: #4285f4;
      color: white;
    `;
    saveSettingsBtn.addEventListener('mouseover', () => {
      saveSettingsBtn.style.background = '#3367d6';
    });
    saveSettingsBtn.addEventListener('mouseout', () => {
      saveSettingsBtn.style.background = '#4285f4';
    });
    
    // 保存设置按钮点击事件
    saveSettingsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      console.log('Save settings button clicked in content.js');
      
      // 简单的点击处理，后续由floating.js处理具体逻辑
      console.log('Save settings button event triggered');
    });

    settingsTab.appendChild(aiSection);
    settingsTab.appendChild(shortcutSection);
    settingsTab.appendChild(windowSection);
    settingsTab.appendChild(appearanceSection);
    settingsTab.appendChild(saveSettingsBtn);

    content.appendChild(chatTab);
    content.appendChild(configTab);
    content.appendChild(settingsTab);

    this.container.appendChild(content);
    console.log('Container content appended, now adding to document.body');
    document.body.appendChild(this.container);
    console.log('Container added to document.body successfully');
    
    this.isVisible = true;
    console.log('Setting up drag, resize, tab navigation and loading floating script...');
    this.setupDrag(dragHeader);
    this.setupResize(resizeHandle);
    this.setupTabNavigation();
    this.loadFloatingScript();
    
    console.log('FloatingWindowManager.create() completed successfully');
    
    } catch (error) {
      console.error('Error in FloatingWindowManager.create():', error);
      console.error('Error stack:', error.stack);
    }
  }

  // 设置拖拽
  setupDrag(dragHeader) {
    dragHeader.addEventListener('mousedown', (e) => {
      // 检查是否点击了控制按钮
      if (e.target.closest('.controls')) return;
      
      this.isDragging = true;
      dragHeader.style.cursor = 'grabbing';
      
      const rect = this.container.getBoundingClientRect();
      this.dragOffset.x = e.clientX - rect.left;
      this.dragOffset.y = e.clientY - rect.top;
      
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      
      const x = e.clientX - this.dragOffset.x;
      const y = e.clientY - this.dragOffset.y;
      
      this.container.style.left = x + 'px';
      this.container.style.top = y + 'px';
      this.container.style.right = 'auto';
      this.container.style.bottom = 'auto';
    });

    document.addEventListener('mouseup', async () => {
      if (this.isDragging) {
        this.isDragging = false;
        
        // 重置拖拽头部样式
        const dragHeader = this.container.querySelector('#dragHeader');
        if (dragHeader) {
          dragHeader.style.cursor = 'grab';
        }
        
        // 保存位置
        const rect = this.container.getBoundingClientRect();
        await this.savePosition(rect.left, rect.top);
      }
    });
  }

  // 设置调整大小
  setupResize(resizeHandle) {
    resizeHandle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      this.isResizing = true;
      const rect = this.container.getBoundingClientRect();
      
      this.resizeStart = {
        x: e.clientX,
        y: e.clientY,
        width: rect.width,
        height: rect.height
      };
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isResizing) return;
      
      const deltaX = e.clientX - this.resizeStart.x;
      const deltaY = e.clientY - this.resizeStart.y;
      
      const minWidth = 300;
      const minHeight = 400;
      const newWidth = Math.max(this.resizeStart.width + deltaX, minWidth);
      const newHeight = Math.max(this.resizeStart.height + deltaY, minHeight);
      
      this.container.style.width = newWidth + 'px';
      this.container.style.height = newHeight + 'px';
    });

    document.addEventListener('mouseup', async () => {
      if (this.isResizing) {
        this.isResizing = false;
        
        // 保存大小
        const rect = this.container.getBoundingClientRect();
        await this.saveSize(rect.width, rect.height);
      }
    });
  }

  // 设置标签页导航
  setupTabNavigation() {
    console.log('Setting up tab navigation...');
    
    // 获取所有标签按钮
    const tabBtns = this.container.querySelectorAll('.tab-nav .tab-btn');
    console.log('Found tab buttons:', tabBtns.length);
    
    // 获取所有标签内容
    const tabContents = this.container.querySelectorAll('.tab-content');
    console.log('Found tab contents:', tabContents.length);
    
    // 为每个按钮添加点击事件
    tabBtns.forEach((btn, index) => {
      console.log(`Setting up tab button ${index}:`, btn.textContent, 'data-tab:', btn.getAttribute('data-tab'));
      
      // 使用闭包确保正确的btn引用
      btn.addEventListener('click', (e) => {
        console.log('Tab button clicked:', e.target.textContent);
        e.preventDefault();
        e.stopPropagation();
        
        const tabId = btn.getAttribute('data-tab');
        console.log('Switching to tab:', tabId);
        
        // 简单的标签切换逻辑
        tabBtns.forEach(b => {
          const isActive = b === btn;
          console.log(`Button ${b.dataset.tab}: active=${isActive}`);
          b.classList.toggle('active', isActive);
        });
        
        tabContents.forEach(content => {
          const isActive = content.id === tabId + '-tab';
          console.log(`Content ${content.id}: active=${isActive}`);
          content.classList.toggle('active', isActive);
        });
        
        console.log('Tab switching completed for:', tabId);
      });
    });
  }

  // 加载floating.js脚本 - 使用修复版v3
  loadFloatingScript() {
    console.log('Starting to load floating-fixed-v3.js script...');
    console.log('Container status:', {
      exists: !!this.container,
      inDOM: !!this.container && document.body.contains(this.container),
      container: this.container
    });
    
    if (!this.container) {
      console.error('❌ Container not found, cannot load script');
      return;
    }
    
    // 使用修复版v3的floating.js来解决所有错误
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('floating-fixed-v3.js');
    script.async = false; // 同步加载确保顺序执行
    
    console.log('Creating script element with src:', script.src);
    
    script.onload = () => {
      console.log('✅ Floating-fixed-v3 script loaded successfully');
      console.log('Script load event fired, checking AI_ASSISTANT_NS:', window.AI_ASSISTANT_NS);
      
      // 立即检查AI_ASSISTANT_NS是否存在
      if (window.AI_ASSISTANT_NS) {
        console.log('✅ AI_ASSISTANT_NS found after script load');
        console.log('AI_ASSISTANT_NS properties:', Object.keys(window.AI_ASSISTANT_NS));
      } else {
        console.error('❌ AI_ASSISTANT_NS still not found after script load');
        console.log('Window objects after load:', Object.keys(window).filter(key => key.includes('AI') || key.includes('Floating')));
      }
      
      // 延迟初始化FloatingWindow实例，确保脚本完全加载
      setTimeout(() => {
        console.log('Delayed initialization starting...');
        console.log('AI_ASSISTANT_NS at delayed init:', window.AI_ASSISTANT_NS);
        this.initializeFloatingWindow();
      }, 500); // 增加延迟时间确保完全加载
    };
    
    script.onerror = (error) => {
      console.error('❌ Failed to load floating-fixed-v3 script:', error);
      console.log('Error details:', {
        message: error.message,
        filename: error.filename,
        lineno: error.lineno,
        colno: error.colno
      });
      // 如果修复版v3加载失败，回退到v2
      console.log('Falling back to floating-fixed-v2.js');
      this.loadFloatingScriptV2();
    };
    
    script.onreadystatechange = () => {
      console.log('Script readyState changed:', script.readyState);
    };
    
    try {
      this.container.appendChild(script);
      console.log('✅ Script appended to container successfully');
    } catch (appendError) {
      console.error('❌ Failed to append script to container:', appendError);
    }
  }
  
  // 加载修复版v2作为回退
  loadFloatingScriptV2() {
    console.log('Loading floating-fixed-v2.js as fallback...');
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('floating-fixed-v2.js');
    script.onload = () => {
      console.log('Floating-fixed-v2 script loaded successfully');
      setTimeout(() => {
        this.initializeFloatingWindow();
      }, 500);
    };
    script.onerror = (error) => {
      console.error('Failed to load floating-fixed-v2 script:', error);
      // 回退到原版
      this.loadOriginalFloatingScript();
    };
    this.container.appendChild(script);
  }
  
  // 初始化浮动窗口 - 增强版
  initializeFloatingWindow() {
    console.log('Attempting to initialize floating window...');
    
    // 等待一段时间确保脚本完全加载
    setTimeout(() => {
      console.log('Checking for floating window instances after delay...');
      
      if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow) {
        console.log('Found AI_ASSISTANT_NS.floatingWindow, using existing instance');
        console.log('AI_ASSISTANT_NS.floatingWindow:', window.AI_ASSISTANT_NS.floatingWindow);
        
        // 传递创建的元素给floatingWindow
        this.passElementsToFloatingWindow();
        
        // 验证floatingWindow实例
        if (window.AI_ASSISTANT_NS.floatingWindow.platformSelect) {
          console.log('✅ Floating window instance is properly initialized');
        } else {
          console.log('⚠️ Floating window instance may not be fully initialized');
        }
        
      } else if (window.AIAssistant && window.AIAssistant.init) {
        console.log('Found AIAssistant, initializing...');
        const instance = window.AIAssistant.init();
        console.log('AIAssistant initialized successfully, instance:', instance);
        
        // 传递创建的元素给floatingWindow
        this.passElementsToFloatingWindow();
        
      } else if (window.floatingWindow) {
        console.log('Found window.floatingWindow, using existing instance');
        
        // 传递创建的元素给floatingWindow
        this.passElementsToFloatingWindow();
        
      } else {
          console.error('Neither AI_ASSISTANT_NS, AIAssistant nor window.floatingWindow found');
          const availableObjects = Object.keys(window).filter(key => 
            key.toLowerCase().includes('ai') || 
            key.toLowerCase().includes('floating') ||
            key === 'AI_ASSISTANT_NS' ||
            key === 'AIAssistant'
          );
          console.log('Available window objects:', availableObjects);
          
          // 检查window对象的其他相关属性
          console.log('AI_ASSISTANT_NS直接检查:', window.AI_ASSISTANT_NS);
          console.log('AIAssistant直接检查:', window.AIAssistant);
          console.log('window.floatingWindow直接检查:', window.floatingWindow);
          console.log('是否有FloatingWindow:', !!window.FloatingWindow);
          
          // 检查脚本加载状态
          console.log('检查floating-fixed-v3.js是否加载:');
          const scripts = document.querySelectorAll('script[src*="floating-fixed-v3.js"]');
          console.log('找到的floating-fixed-v3.js脚本数量:', scripts.length);
          scripts.forEach((script, index) => {
            console.log(`脚本${index}:`, script.src, '加载状态:', script.readyState || 'loaded');
          });
          
          // 尝试手动创建实例
          if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.FloatingWindow) {
            console.log('Found FloatingWindow class, attempting manual initialization...');
            try {
              window.AI_ASSISTANT_NS.floatingWindow = new window.AI_ASSISTANT_NS.FloatingWindow();
              console.log('✅ Manually initialized floating window');
              
              // 传递创建的元素给floatingWindow
              this.passElementsToFloatingWindow();
              
            } catch (error) {
              console.error('Failed to manually initialize floating window:', error);
            }
          } else {
            console.log('无法手动创建实例，AI_ASSISTANT_NS或FloatingWindow不存在');
          }
        }
    }, 1000); // 增加等待时间到1秒
  }
  
  // 传递创建的元素给floatingWindow
  passElementsToFloatingWindow() {
    if (!this.createdElements) {
      console.log('❌ 没有创建的元素可传递');
      return;
    }
    
    if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow) {
      const floatingWindow = window.AI_ASSISTANT_NS.floatingWindow;
      
      // 传递平台选择框
      if (this.createdElements.platformSelect) {
        floatingWindow.platformSelect = this.createdElements.platformSelect;
        console.log('✅ platformSelect 传递给 floatingWindow 成功');
        
        // 添加平台选择事件监听器
        this.createdElements.platformSelect.addEventListener('change', (e) => {
          console.log('Platform changed to:', e.target.value);
          if (floatingWindow.updateModelOptions) {
            console.log('Calling updateModelOptions from content.js');
            floatingWindow.updateModelOptions();
          } else {
            console.log('floatingWindow updateModelOptions not ready');
          }
        });
      }
      
      // 传递模型选择框
      if (this.createdElements.modelSelect) {
        floatingWindow.modelSelect = this.createdElements.modelSelect;
        console.log('✅ modelSelect 传递给 floatingWindow 成功');
      }
      
      // 传递API相关元素
      if (this.createdElements.apiKeyInput) {
        floatingWindow.apiKeyInput = this.createdElements.apiKeyInput;
        console.log('✅ apiKeyInput 传递给 floatingWindow 成功');
      }
      
      if (this.createdElements.apiHint) {
        floatingWindow.apiHint = this.createdElements.apiHint;
        console.log('✅ apiHint 传递给 floatingWindow 成功');
      }
      
      // 尝试更新模型选项
      if (floatingWindow.updateModelOptions) {
        console.log('调用 updateModelOptions 初始化模型列表');
        floatingWindow.updateModelOptions();
      }
      
      console.log('✅ 所有元素传递完成，模型选择功能已就绪');
    } else {
      console.log('❌ floatingWindow 未准备好，无法传递元素');
    }
  }
  
  // 重新绑定保存按钮事件
  rebindSaveButtons() {
    console.log('Rebinding save buttons...');
    
    // 简单的按钮事件重新绑定
    const saveConfigBtn = document.getElementById('saveConfig');
    if (saveConfigBtn) {
      console.log('Save config button found');
    }
    
    const saveSettingsBtn = document.getElementById('saveSettings');
    if (saveSettingsBtn) {
      console.log('Save settings button found');
    }
  }

  // 显示弹窗
  show() {
    console.log('FloatingWindowManager.show() called, container:', this.container);
    if (this.container) {
      console.log('Container exists, setting display to block');
      this.container.style.display = 'block';
      this.isVisible = true;
    } else {
      console.log('Container does not exist, calling create()');
      this.create();
    }
  }

  // 隐藏弹窗
  hide() {
    if (this.container) {
      this.container.style.display = 'none';
      this.isVisible = false;
    }
  }

  // 切换弹窗显示/隐藏
  toggle() {
    console.log('FloatingWindowManager.toggle() called, current visibility:', this.isVisible);
    if (this.isVisible) {
      console.log('Hiding floating window');
      this.hide();
    } else {
      console.log('Showing floating window');
      this.show();
    }
  }

  // 关闭弹窗
  close() {
    if (this.container) {
      this.container.remove();
      this.container = null;
      this.isVisible = false;
    }
  }

  // 发送消息到弹窗
  sendMessage(action, data) {
    // 直接调用floating.js中的方法
    if (window.floatingWindow && typeof window.floatingWindow.handleMessage === 'function') {
      try {
        window.floatingWindow.handleMessage({ action, ...data });
      } catch (error) {
        console.error('Error sending message to floating window:', error);
      }
    } else {
      console.warn('Floating window not initialized yet');
    }
  }
  
  // 在聊天区域显示消息
  displayMessage(role, content) {
    console.log('Displaying message:', { role, content });
    
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) {
      console.error('❌ chatMessages element not found');
      return;
    }
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;
    messageDiv.style.cssText = `
      margin-bottom: 12px;
      display: flex;
      ${role === 'user' ? 'justify-content: flex-end;' : 'justify-content: flex-start;'}
    `;
    
    const messageContent = document.createElement('div');
    messageContent.style.cssText = `
      max-width: 80%;
      padding: 8px 12px;
      border-radius: 8px;
      ${role === 'user' ? 
        'background: #4285f4; color: white;' : 
        'background: #f1f3f4; color: #202124;'
      }
      font-size: 13px;
      line-height: 1.4;
    `;
    messageContent.textContent = content;
    
    messageDiv.appendChild(messageContent);
    chatMessages.appendChild(messageDiv);
    
    // 滚动到底部
    chatMessages.scrollTop = chatMessages.scrollHeight;
    console.log('✅ Message displayed successfully');
    
    // 将消息添加到对话历史
    if (role === 'user' || role === 'assistant') {
      this.chatHistory.push({ role, content });
      console.log('Message added to chat history, total messages:', this.chatHistory.length);
    }
  }
  
  // 发送消息到AI并获取回复
  async sendToAI(message) {
    console.log('Sending message to AI:', message);
    console.log('Current chat history:', this.chatHistory);
    
    // 检查配置
    if (!this.config) {
      console.error('❌ Config not loaded');
      this.displayMessage('assistant', '请先在配置中设置AI平台和API密钥');
      return;
    }
    
    const { platform, model, apiKey } = this.config;
    console.log('Using config:', { platform, model, apiKey });
    
    // 验证配置
    if (!platform || !model || !apiKey) {
      console.error('❌ Invalid config:', { platform, model, apiKey });
      this.displayMessage('assistant', '配置不完整，请检查平台、模型和API密钥');
      return;
    }
    
    // 显示加载状态
    const loadingId = `loading_${Date.now()}`;
    this.displayMessage('assistant', 'AI正在思考...');
    
    try {
      let response;
      
      // 根据平台构建API请求
      switch (platform) {
        case 'openai':
          response = await this.callOpenAI(message, model, apiKey);
          break;
        case 'wenxin':
          response = await this.callWenxin(message, model, apiKey);
          break;
        case 'tongyi':
          response = await this.callTongyi(message, model, apiKey);
          break;
        case 'deepseek':
          response = await this.callDeepSeek(message, model, apiKey);
          break;
        default:
          throw new Error(`Unsupported platform: ${platform}`);
      }
      
      console.log('AI response:', response);
      
      // 显示AI回复
      this.displayMessage('assistant', response);
      
    } catch (error) {
      console.error('Error calling AI API:', error);
      this.displayMessage('assistant', `错误: ${error.message || 'API调用失败'}`);
    }
  }
  
  // 调用OpenAI API
  async callOpenAI(message, model, apiKey) {
    // 构建包含历史对话的消息列表
    const messages = [
      { role: 'system', content: 'You are a helpful assistant.' }
    ];
    
    // 添加历史对话
    this.chatHistory.forEach(msg => {
      if (msg.role === 'user' || msg.role === 'assistant') {
        messages.push(msg);
      }
    });
    
    // 添加当前消息
    messages.push({ role: 'user', content: message });
    
    console.log('Sending messages to OpenAI:', messages);
    
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7
      })
    });
    
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.choices[0].message.content;
  }
  
  // 调用文心一言API
  async callWenxin(message, model, apiKey) {
    // 构建包含历史对话的消息列表
    const messages = [];
    
    // 添加历史对话
    this.chatHistory.forEach(msg => {
      if (msg.role === 'user' || msg.role === 'assistant') {
        messages.push(msg);
      }
    });
    
    // 添加当前消息
    messages.push({ role: 'user', content: message });
    
    console.log('Sending messages to Wenxin:', messages);
    
    const response = await fetch('https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7
      })
    });
    
    if (!response.ok) {
      throw new Error(`Wenxin API error: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.result;
  }
  
  // 调用通义千问API
  async callTongyi(message, model, apiKey) {
    // 构建包含历史对话的消息列表
    const messages = [];
    
    // 添加历史对话
    this.chatHistory.forEach(msg => {
      if (msg.role === 'user' || msg.role === 'assistant') {
        messages.push(msg);
      }
    });
    
    // 添加当前消息
    messages.push({ role: 'user', content: message });
    
    console.log('Sending messages to Tongyi:', messages);
    
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        input: {
          messages: messages
        },
        parameters: {
          temperature: 0.7
        }
      })
    });
    
    if (!response.ok) {
      throw new Error(`Tongyi API error: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.output.text;
  }
  
  // 调用DeepSeek API
  async callDeepSeek(message, model, apiKey) {
    // 构建包含历史对话的消息列表
    const messages = [
      { role: 'system', content: 'You are a helpful assistant.' }
    ];
    
    // 添加历史对话
    this.chatHistory.forEach(msg => {
      if (msg.role === 'user' || msg.role === 'assistant') {
        messages.push(msg);
      }
    });
    
    // 添加当前消息
    messages.push({ role: 'user', content: message });
    
    console.log('Sending messages to DeepSeek:', messages);
    
    const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: messages,
        temperature: 0.7
      })
    });
    
    if (!response.ok) {
      throw new Error(`DeepSeek API error: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.choices[0].message.content;
  }
  
  // 直接在content.js中实现模型选择逻辑
  setupModelSelectionLogic() {
    console.log('Setting up model selection logic in content.js...');
    
    // 定义AI平台配置
    const AI_PLATFORMS = {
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
    
    const platformSelect = this.createdElements.platformSelect;
    const modelSelect = this.createdElements.modelSelect;
    const apiKeyInput = this.createdElements.apiKeyInput;
    const apiHint = this.createdElements.apiHint;
    
    if (!platformSelect || !modelSelect) {
      console.error('❌ 平台或模型选择框未找到，无法设置模型选择逻辑');
      return;
    }
    
    console.log('✅ 平台和模型选择框已找到，开始设置逻辑');
    
    // 更新模型选项的函数
    const updateModelOptions = () => {
      console.log('Updating model options...');
      
      const platform = platformSelect.value;
      console.log('Current platform:', platform);
      
      // 清空模型选择框
      modelSelect.innerHTML = '';
      
      if (!platform) {
        // 添加默认选项
        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = '请先选择平台';
        modelSelect.appendChild(defaultOption);
        console.log('⚠️ 未选择平台，显示默认提示');
        return;
      }
      
      if (AI_PLATFORMS[platform]) {
        console.log('Found platform in AI_PLATFORMS:', platform);
        const models = AI_PLATFORMS[platform].models;
        
        // 添加模型选项
        models.forEach(model => {
          const option = document.createElement('option');
          option.value = model;
          option.textContent = model;
          modelSelect.appendChild(option);
        });
        
        console.log(`✅ 已添加${models.length}个模型选项`);
        
        // 更新API提示信息
        if (apiHint) {
          apiHint.textContent = AI_PLATFORMS[platform].hint;
          console.log('✅ API提示信息已更新');
        }
      } else {
        console.error('❌ 平台未找到:', platform);
        // 添加错误选项
        const errorOption = document.createElement('option');
        errorOption.value = '';
        errorOption.textContent = '平台未找到';
        modelSelect.appendChild(errorOption);
      }
    };
    
    // 添加平台选择事件监听器
    platformSelect.addEventListener('change', updateModelOptions);
    console.log('✅ 平台选择事件监听器已添加');
    
    // 初始加载时更新模型选项（如果有默认平台）
    if (platformSelect.value) {
      console.log('Initial platform selected:', platformSelect.value);
      updateModelOptions();
    } else {
      console.log('No initial platform selected, showing default option');
      // 添加默认选项
      const defaultOption = document.createElement('option');
      defaultOption.value = '';
      defaultOption.textContent = '请先选择平台';
      modelSelect.appendChild(defaultOption);
    }
    
    console.log('✅ 模型选择逻辑设置完成');
  }
  
  // 应用已保存的配置到UI
  applySavedConfig() {
    console.log('Applying saved config:', this.config);
    
    const { platformSelect, modelSelect, apiKeyInput, apiHint } = this.createdElements;
    
    if (!platformSelect || !modelSelect || !apiKeyInput) {
      console.error('❌ 配置元素未找到，无法应用配置');
      return;
    }
    
    if (this.config) {
      const { platform, model, apiKey } = this.config;
      console.log('Applying config values:', { platform, model, apiKey });
      
      // 应用平台选择
      if (platform) {
        platformSelect.value = platform;
        console.log('✅ 平台配置已应用:', platform);
        
        // 应用平台后，触发模型选择框更新
        const event = new Event('change');
        platformSelect.dispatchEvent(event);
        console.log('✅ 触发平台选择事件，更新模型选择框');
      }
      
      // 应用API密钥
      if (apiKey) {
        apiKeyInput.value = apiKey;
        console.log('✅ API密钥配置已应用');
      }
      
      // 应用模型选择（需要在平台选择后进行）
      setTimeout(() => {
        if (model) {
          modelSelect.value = model;
          console.log('✅ 模型配置已应用:', model);
        }
      }, 100);
      
    } else {
      console.log('⚠️ 没有已保存的配置');
    }
  }
}

// 全局弹窗管理器实例
const floatingWindowManager = new FloatingWindowManager();
// 暴露到全局，以便其他脚本访问
window.floatingWindowManager = floatingWindowManager;

// 监听来自弹窗的消息
window.addEventListener('message', (event) => {
  // 检查消息来源
  if (event.data && event.data.action === 'closeFloating') {
    floatingWindowManager.close();
  }
});

// 监听来自后台脚本的消息（安全检查）
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  console.log('Setting up chrome.runtime.onMessage listener in content.js');
  
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Received message in content.js:', request);
    console.log('Sender:', sender);
    
    try {
      if (request.action === 'getPageContent') {
        // 获取页面内容
        console.log('Handling getPageContent request');
        const content = getPageContent();
        console.log('Page content retrieved, length:', content.length);
        sendResponse({ content: content });
      } else if (request.action === 'openFloating') {
        // 打开弹窗
        console.log('Handling openFloating request');
        floatingWindowManager.create();
        sendResponse({ success: true });
      } else if (request.action === 'toggleFloating') {
        // 切换弹窗
        console.log('Handling toggleFloating request');
        floatingWindowManager.toggle();
        sendResponse({ success: true });
      } else if (request.action === 'closeFloating') {
        // 关闭弹窗
        console.log('Handling closeFloating request');
        floatingWindowManager.close();
        sendResponse({ success: true });
      } else if (request.action === 'setPrompt') {
        // 设置提示并发送到弹窗
        console.log('Handling setPrompt request:', request.prompt);
        floatingWindowManager.sendMessage('setPrompt', { prompt: request.prompt });
        sendResponse({ success: true });
      } else if (request.action === 'ping') {
        // 处理ping请求（用于调试）
        console.log('Handling ping request');
        sendResponse({ success: true, message: 'pong', timestamp: Date.now() });
      } else if (request.action === 'getBackgroundStatus') {
        // 获取后台状态
        console.log('Handling getBackgroundStatus request');
        sendResponse({ 
          success: true, 
          status: 'content_script_ready',
          url: window.location.href,
          timestamp: Date.now()
        });
      } else if (request.action === 'testContentScript') {
        // 测试内容脚本响应
        console.log('Handling testContentScript request');
        sendResponse({ 
          success: true, 
          message: 'Content script is responding',
          url: window.location.href,
          timestamp: Date.now()
        });
      } else if (request.action === 'checkFloatingWindowInstance') {
        // 检查浮动窗口实例
        console.log('Handling checkFloatingWindowInstance request');
        const hasInstance = !!(window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow);
        const details = {
          hasAI_ASSISTANT_NS: !!window.AI_ASSISTANT_NS,
          hasFloatingWindow: !!(window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow),
          hasPlatformSelect: !!(window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow && window.AI_ASSISTANT_NS.floatingWindow.platformSelect),
          hasAIAssistant: !!window.AIAssistant,
          hasWindowFloatingWindow: !!window.floatingWindow
        };
        sendResponse({ 
          success: true, 
          exists: hasInstance,
          details: details,
          timestamp: Date.now()
        });
      } else if (request.action === 'testFloatingWindowCreation') {
        // 测试浮动窗口创建
        console.log('Handling testFloatingWindowCreation request');
        try {
          floatingWindowManager.create();
          sendResponse({ 
            success: true, 
            message: 'Floating window creation initiated',
            timestamp: Date.now()
          });
        } catch (error) {
          console.error('Error creating floating window:', error);
          sendResponse({ 
            success: false, 
            error: error.message,
            timestamp: Date.now()
          });
        }
      } else if (request.action === 'initializeFloatingWindowManually') {
        // 手动初始化浮动窗口
        console.log('Handling initializeFloatingWindowManually request');
        try {
          floatingWindowManager.initializeFloatingWindow();
          sendResponse({ 
            success: true, 
            message: 'Floating window initialization initiated',
            timestamp: Date.now()
          });
        } catch (error) {
          console.error('Error initializing floating window:', error);
          sendResponse({ 
            success: false, 
            error: error.message,
            timestamp: Date.now()
          });
        }
      } else if (request.action === 'checkFloatingWindowVisible') {
        // 检查浮动窗口是否可见
        console.log('Handling checkFloatingWindowVisible request');
        const isVisible = !!(floatingWindowManager.container && floatingWindowManager.container.style.display !== 'none');
        sendResponse({ 
          success: true, 
          visible: isVisible,
          hasContainer: !!floatingWindowManager.container,
          timestamp: Date.now()
        });
      } else if (request.action === 'testPlatformSelection') {
        // 测试平台选择
        console.log('Handling testPlatformSelection request');
        try {
          if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow) {
            const platformSelect = window.AI_ASSISTANT_NS.floatingWindow.platformSelect;
            sendResponse({ 
              success: true, 
              hasPlatformSelect: !!platformSelect,
              platformCount: platformSelect ? platformSelect.options.length : 0,
              timestamp: Date.now()
            });
          } else {
            sendResponse({ 
              success: false, 
              error: 'Floating window not initialized',
              timestamp: Date.now()
            });
          }
        } catch (error) {
          console.error('Error testing platform selection:', error);
          sendResponse({ 
            success: false, 
            error: error.message,
            timestamp: Date.now()
          });
        }
      } else if (request.action === 'testModelSelection') {
        // 测试模型选择
        console.log('Handling testModelSelection request');
        try {
          if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow) {
            const modelSelect = window.AI_ASSISTANT_NS.floatingWindow.modelSelect;
            sendResponse({ 
              success: true, 
              hasModelSelect: !!modelSelect,
              modelCount: modelSelect ? modelSelect.options.length : 0,
              timestamp: Date.now()
            });
          } else {
            sendResponse({ 
              success: false, 
              error: 'Floating window not initialized',
              timestamp: Date.now()
            });
          }
        } catch (error) {
          console.error('Error testing model selection:', error);
          sendResponse({ 
            success: false, 
            error: error.message,
            timestamp: Date.now()
          });
        }
      } else if (request.action === 'testConfigurationSaving') {
        // 测试配置保存
        console.log('Handling testConfigurationSaving request');
        try {
          if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow) {
            // 模拟配置保存
            const testConfig = request.testConfig || { platform: 'openai', model: 'gpt-3.5-turbo' };
            
            // 调用保存方法（如果存在）
            if (window.AI_ASSISTANT_NS.floatingWindow.saveConfig) {
              window.AI_ASSISTANT_NS.floatingWindow.saveConfig();
              sendResponse({ 
                success: true, 
                message: 'Configuration save method called',
                testConfig: testConfig,
                timestamp: Date.now()
              });
            } else {
              sendResponse({ 
                success: true, 
                message: 'Floating window has saveConfig method available',
                testConfig: testConfig,
                timestamp: Date.now()
              });
            }
          } else {
            sendResponse({ 
              success: false, 
              error: 'Floating window not initialized',
              timestamp: Date.now()
            });
          }
        } catch (error) {
          console.error('Error testing configuration saving:', error);
          sendResponse({ 
            success: false, 
            error: error.message,
            timestamp: Date.now()
          });
        }
      } else if (request.action === 'testPlatformChange') {
        // 测试平台切换
        console.log('Handling testPlatformChange request:', request.platform);
        try {
          if (window.AI_ASSISTANT_NS && window.AI_ASSISTANT_NS.floatingWindow) {
            const platform = request.platform;
            
            // 模拟平台切换
            if (window.AI_ASSISTANT_NS.floatingWindow.platformSelect) {
              window.AI_ASSISTANT_NS.floatingWindow.platformSelect.value = platform;
              
              // 手动触发updateModelOptions
              if (window.AI_ASSISTANT_NS.floatingWindow.updateModelOptions) {
                window.AI_ASSISTANT_NS.floatingWindow.updateModelOptions();
                
                sendResponse({ 
                  success: true, 
                  platform: platform,
                  modelCount: window.AI_ASSISTANT_NS.floatingWindow.modelSelect ? 
                    window.AI_ASSISTANT_NS.floatingWindow.modelSelect.options.length : 0,
                  timestamp: Date.now()
                });
              } else {
                sendResponse({ 
                  success: false, 
                  error: 'updateModelOptions method not found',
                  timestamp: Date.now()
                });
              }
            } else {
              sendResponse({ 
                success: false, 
                error: 'platformSelect not found',
                timestamp: Date.now()
              });
            }
          } else {
            sendResponse({ 
              success: false, 
              error: 'Floating window not initialized',
              timestamp: Date.now()
            });
          }
        } catch (error) {
          console.error('Error testing platform change:', error);
          sendResponse({ 
            success: false, 
            error: error.message,
            timestamp: Date.now()
          });
        }
      } else {
        console.log('Unknown action:', request.action);
        sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      console.error('Error handling message in content.js:', error);
      sendResponse({ success: false, error: error.message });
    }
    
    return true; // 保持消息通道开放
  });
  
  console.log('chrome.runtime.onMessage listener set up successfully');
} else {
  console.error('Cannot set up chrome.runtime.onMessage listener - chrome.runtime.onMessage is not available');
}

// 获取页面的主要文本内容
function getPageContent() {
  // 移除脚本和样式标签
  const elements = document.body.querySelectorAll('script, style, noscript, iframe');
  elements.forEach(el => el.remove());
  
  // 获取页面文本
  let text = document.body.textContent || document.body.innerText;
  
  // 清理文本
  text = text
    .replace(/\s+/g, ' ') // 替换多个空白字符为单个空格
    .trim() // 去除首尾空白
    .substring(0, 20000); // 限制长度，避免过大
  
  return text;
}
