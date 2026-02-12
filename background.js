// 后台服务脚本 - 使用统一配置

// 安全的消息发送函数
function safeSendMessage(tabId, message, callback) {
  try {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Message sending failed:', JSON.stringify(chrome.runtime.lastError));
        if (callback) callback(null, chrome.runtime.lastError);
      } else {
        if (callback) callback(response, null);
      }
    });
  } catch (error) {
    console.error('Exception in safeSendMessage:', error);
    if (callback) callback(null, error);
  }
}

// 安全的内容脚本注入函数
async function safeInjectContentScripts(tabId) {
  try {
    console.log('Attempting to inject content scripts into tab:', tabId);
    
    // 获取标签页信息
    const tab = await chrome.tabs.get(tabId);
    
    // 检查URL是否允许注入
    if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
      console.log('Cannot inject scripts into protected URL:', tab.url);
      return false;
    }
    
    // 注入JS
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ['content.js']
    });
    console.log('Content script injected successfully');
    
    // 注入CSS
    await chrome.scripting.insertCSS({
      target: { tabId: tabId },
      files: ['content.css']
    });
    console.log('CSS injected successfully');
    
    return true;
  } catch (error) {
    console.error('Error injecting content scripts:', error);
    
    // 提供更详细的错误信息
    if (error.message && error.message.includes('Cannot access a chrome:// URL')) {
      console.error('Cannot inject scripts into chrome:// URLs. This is a Chrome security restriction.');
    } else if (error.message && error.message.includes('Cannot access contents of url')) {
      console.error('Cannot inject scripts into this URL type. URL may be protected or extension may lack permissions.');
    } else if (error.message && error.message.includes('The tab was closed')) {
      console.error('Cannot inject scripts: The tab was closed.');
    } else if (error.message && error.message.includes('No tab with id')) {
      console.error('Cannot inject scripts: Invalid tab ID.');
    }
    
    return false;
  }
}

// 初始化扩展
chrome.runtime.onInstalled.addListener(() => {
  console.log('AI Assistant extension installed');
  
  // 初始化默认配置
  chrome.storage.sync.get(['config'], (result) => {
    if (!result.config) {
      const DEFAULT_CONFIG = {
        platform: 'openai',
        apiKey: '',
        model: 'gpt-3.5-turbo',
        temperature: 0.7,
        maxTokens: 1000,
        systemPrompt: '你是一个有帮助的AI助手。',
        floatingPosition: { x: null, y: null },
        floatingSize: { width: 380, height: 520 },
        isPinned: false,
        enableShortcuts: true,
        enableAutoPopup: false,
        shortcutKey: 'Q',
        enableSelection: false
      };
      chrome.storage.sync.set({ config: DEFAULT_CONFIG });
      console.log('Default config set');
    }
  });

  // 创建右键菜单
  const menuItems = [
    { id: 'ai-assistant-selection', title: 'AI助手: 分析选中内容', contexts: ['selection'] },
    { id: 'ai-assistant-summarize', title: 'AI助手: 总结选中内容', contexts: ['selection'] },
    { id: 'ai-assistant-explain', title: 'AI助手: 解释选中内容', contexts: ['selection'] },
    { id: 'ai-assistant-translate', title: 'AI助手: 翻译选中内容', contexts: ['selection'] }
  ];

  menuItems.forEach(item => {
    try {
      chrome.contextMenus.create(item);
    } catch (error) {
      console.error('Error creating context menu:', error);
    }
  });
});

// 监听右键菜单点击
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) {
    console.error('Invalid tab in context menu click');
    return;
  }

  let prompt = '';
  const selectedText = info.selectionText || '';

  switch (info.menuItemId) {
    case 'ai-assistant-selection':
      prompt = `请分析以下文本：${selectedText}`;
      break;
    case 'ai-assistant-summarize':
      prompt = `请总结以下文本的主要内容：${selectedText}`;
      break;
    case 'ai-assistant-explain':
      prompt = `请解释以下文本的含义：${selectedText}`;
      break;
    case 'ai-assistant-translate':
      prompt = `请翻译以下文本：${selectedText}`;
      break;
    default:
      return;
  }

  await handleTextSelection(tab.id, prompt);
});

// 处理文本选择
async function handleTextSelection(tabId, prompt) {
  console.log('Handling text selection for tab:', tabId);
  
  try {
    // 获取标签页信息
    const tab = await chrome.tabs.get(tabId);
    
    // 检查URL是否允许注入
    if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
      console.log('Cannot open floating window on protected URL:', tab.url);
      return;
    }
  } catch (error) {
    console.error('Error getting tab info:', error);
    return;
  }
  
  // 首先尝试直接发送消息
  safeSendMessage(tabId, { action: 'getPageContent' }, (response, error) => {
    if (error || !response) {
      console.log('Content script not available, attempting injection');
      // 如果失败，注入内容脚本
      safeInjectContentScripts(tabId).then(success => {
        if (success) {
          // 等待一段时间后重试
          setTimeout(() => {
            safeSendMessage(tabId, { action: 'openFloating' }, (response, error) => {
              if (!error) {
                setTimeout(() => {
                  safeSendMessage(tabId, { action: 'setPrompt', prompt: prompt });
                }, 500);
              }
            });
          }, 1000);
        }
      });
    } else {
      // 内容脚本已存在，直接打开弹窗
      safeSendMessage(tabId, { action: 'openFloating' }, (response, error) => {
        if (!error) {
          setTimeout(() => {
            safeSendMessage(tabId, { action: 'setPrompt', prompt: prompt });
          }, 500);
        }
      });
    }
  });
}

// 切换浮动窗口
async function toggleFloatingWindow() {
  console.log('toggleFloatingWindow function called');
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    console.log('Found tabs:', tabs.length);
    
    if (tabs[0] && tabs[0].id) {
      const tab = tabs[0];
      const tabId = tab.id;
      
      console.log('Toggling floating window for tab:', tabId);
      console.log('Tab URL:', tab.url);
      
      // 检查URL是否允许注入内容脚本
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
        console.log('Cannot toggle floating window on protected URL:', tab.url);
        return;
      }
      
      console.log('Sending toggleFloating message to tab:', tabId);
      safeSendMessage(tabId, { action: 'toggleFloating' }, (response, error) => {
        console.log('toggleFloating message response:', response, 'error:', error);
        if (error) {
          console.log('Toggle failed, attempting injection');
          safeInjectContentScripts(tabId).then(success => {
            console.log('Content script injection result:', success);
            if (success) {
              setTimeout(() => {
                console.log('Retrying toggleFloating after injection');
                safeSendMessage(tabId, { action: 'toggleFloating' }, (response, error) => {
                  console.log('Retry response:', response, 'error:', error);
                  if (error) {
                    console.error('Still unable to toggle floating window after injection');
                  }
                });
              }, 1000);
            }
          });
        } else {
          console.log('toggleFloating message sent successfully');
        }
      });
    } else {
      console.log('No active tab found');
    }
  } catch (error) {
    console.error('Error in toggleFloatingWindow:', error);
  }
}

// 打开浮动窗口
async function openFloatingWindow() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs[0] && tabs[0].id) {
      const tab = tabs[0];
      const tabId = tab.id;
      
      console.log('Opening floating window for tab:', tabId);
      console.log('Tab URL:', tab.url);
      
      // 检查URL是否允许注入内容脚本
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
        console.log('Cannot open floating window on protected URL:', tab.url);
        return;
      }
      
      safeSendMessage(tabId, { action: 'openFloating' }, (response, error) => {
        if (error) {
          console.log('Open failed, attempting injection');
          safeInjectContentScripts(tabId).then(success => {
            if (success) {
              setTimeout(() => {
                safeSendMessage(tabId, { action: 'openFloating' }, (response, error) => {
                  if (error) {
                    console.error('Still unable to open floating window after injection');
                  }
                });
              }, 1000);
            }
          });
        }
      });
    }
  } catch (error) {
    console.error('Error in openFloatingWindow:', error);
  }
}

// 关闭浮动窗口
async function closeFloatingWindow() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs[0] && tabs[0].id) {
      const tab = tabs[0];
      const tabId = tab.id;
      
      console.log('Closing floating window for tab:', tabId);
      console.log('Tab URL:', tab.url);
      
      // 检查URL是否允许注入内容脚本
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
        console.log('Cannot close floating window on protected URL:', tab.url);
        return;
      }
      
      safeSendMessage(tabId, { action: 'closeFloating' }, (response, error) => {
        if (error) {
          console.log('Close failed, attempting injection');
          safeInjectContentScripts(tabId).then(success => {
            if (success) {
              setTimeout(() => {
                safeSendMessage(tabId, { action: 'closeFloating' }, (response, error) => {
                  if (error) {
                    console.error('Still unable to close floating window after injection');
                  }
                });
              }, 1000);
            }
          });
        }
      });
    }
  } catch (error) {
    console.error('Error in closeFloatingWindow:', error);
  }
}

// 监听快捷键
chrome.commands.onCommand.addListener((command) => {
  console.log('Command received:', command);
  if (command === 'toggle-floating') {
    toggleFloatingWindow();
  }
});

// 监听工具栏图标点击
chrome.action.onClicked.addListener(async () => {
  console.log('Action icon clicked');
  await toggleFloatingWindow();
});

// 监听来自内容脚本的消息
if (chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Message from content script:', request.action);
    
    if (request.action === 'getPageContent') {
      // 获取页面内容
      if (sender.tab && sender.tab.id) {
        safeSendMessage(sender.tab.id, { action: 'getPageContent' }, (response, error) => {
          if (!error && response) {
            sendResponse({ content: response.content });
          } else {
            sendResponse({ content: '' });
          }
        });
        return true; // 保持消息通道开放
      }
    } else if (request.action === 'toggleFloating') {
      // 处理切换弹窗请求
      console.log('Received toggleFloating request from content script');
      console.log('Sender tab:', sender.tab);
      toggleFloatingWindow().then(() => {
        console.log('toggleFloatingWindow completed successfully');
        sendResponse({ success: true });
      }).catch(error => {
        console.error('Error in toggleFloatingWindow:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true; // 保持消息通道开放
    } else if (request.action === 'openFloating') {
      // 处理打开弹窗请求
      console.log('Received openFloating request from content script');
      openFloatingWindow().then(() => {
        sendResponse({ success: true });
      }).catch(error => {
        console.error('Error in openFloatingWindow:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true; // 保持消息通道开放
    } else if (request.action === 'closeFloating') {
      // 处理关闭弹窗请求
      console.log('Received closeFloating request from content script');
      closeFloatingWindow().then(() => {
        sendResponse({ success: true });
      }).catch(error => {
        console.error('Error in closeFloatingWindow:', error);
        sendResponse({ success: false, error: error.message });
      });
      return true; // 保持消息通道开放
    } else if (request.action === 'ping') {
      // 处理ping请求（用于调试）
      console.log('Received ping request');
      sendResponse({ success: true, message: 'pong', timestamp: Date.now() });
      return true; // 保持消息通道开放
    } else if (request.action === 'getBackgroundStatus') {
      // 获取后台状态
      console.log('Received getBackgroundStatus request');
      sendResponse({ 
        success: true, 
        status: 'running',
        version: chrome.runtime.getManifest().version,
        timestamp: Date.now()
      });
      return true; // 保持消息通道开放
    } else if (request.action === 'testContentScript') {
      // 测试内容脚本响应
      console.log('Received testContentScript request');
      sendResponse({ 
        success: true, 
        message: 'Content script is responding',
        url: sender.tab ? sender.tab.url : 'unknown',
        timestamp: Date.now()
      });
      return true; // 保持消息通道开放
    }
    
    return false;
  });
}