// 增强版后台服务脚本 - 带有详细错误处理和调试功能

// 全局错误处理
self.addEventListener('error', function(event) {
  console.error('Background script error:', event.error);
  console.error('Error message:', event.message);
  console.error('Error filename:', event.filename);
  console.error('Error lineno:', event.lineno);
  console.error('Error colno:', event.colno);
});

self.addEventListener('unhandledrejection', function(event) {
  console.error('Background script unhandled rejection:', event.reason);
});

// 安全的消息发送函数 - 增强版
function safeSendMessage(tabId, message, callback) {
  try {
    console.log(`[BACKGROUND] Attempting to send message to tab ${tabId}:`, message);
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        console.error(`[BACKGROUND] Message sending failed to tab ${tabId}:`, chrome.runtime.lastError);
        console.error(`[BACKGROUND] Error message:`, chrome.runtime.lastError.message);
        if (callback) callback(null, chrome.runtime.lastError);
      } else {
        console.log(`[BACKGROUND] Message sent successfully to tab ${tabId}`, response);
        if (callback) callback(response, null);
      }
    });
  } catch (error) {
    console.error(`[BACKGROUND] Exception in safeSendMessage for tab ${tabId}:`, error);
    console.error(`[BACKGROUND] Error stack:`, error.stack);
    if (callback) callback(null, error);
  }
}

// 安全的内容脚本注入函数 - 增强版
async function safeInjectContentScripts(tabId) {
  try {
    console.log(`[BACKGROUND] Attempting to inject content scripts into tab: ${tabId}`);
    
    // 获取标签页信息
    const tab = await chrome.tabs.get(tabId);
    console.log(`[BACKGROUND] Tab info:`, tab);
    
    // 检查URL是否允许注入
    if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about://')) {
      console.log(`[BACKGROUND] Cannot inject scripts into protected URL: ${tab.url}`);
      return false;
    }
    
    console.log(`[BACKGROUND] URL is safe for injection: ${tab.url}`);
    
    // 首先检查内容脚本是否已经存在
    try {
      const testResponse = await new Promise((resolve, reject) => {
        chrome.tabs.sendMessage(tabId, { action: 'ping' }, (response) => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else {
            resolve(response);
          }
        });
      });
      
      console.log(`[BACKGROUND] Content script already exists, response:`, testResponse);
      return true;
      
    } catch (error) {
      console.log(`[BACKGROUND] Content script not found, proceeding with injection`);
    }
    
    // 注入JS
    console.log(`[BACKGROUND] Injecting content.js...`);
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ['content.js']
    });
    console.log(`[BACKGROUND] Content script injected successfully`);
    
    // 注入CSS
    console.log(`[BACKGROUND] Injecting content.css...`);
    await chrome.scripting.insertCSS({
      target: { tabId: tabId },
      files: ['content.css']
    });
    console.log(`[BACKGROUND] CSS injected successfully`);
    
    // 等待内容脚本初始化
    console.log(`[BACKGROUND] Waiting for content script initialization...`);
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return true;
  } catch (error) {
    console.error(`[BACKGROUND] Error injecting content scripts into tab ${tabId}:`, error);
    console.error(`[BACKGROUND] Error details:`, error.message);
    console.error(`[BACKGROUND] Error stack:`, error.stack);
    return false;
  }
}

// 切换浮动窗口 - 增强版
async function toggleFloatingWindow() {
  console.log(`[BACKGROUND] toggleFloatingWindow function called`);
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    console.log(`[BACKGROUND] Found ${tabs.length} active tabs`);
    
    if (tabs[0] && tabs[0].id) {
      const tab = tabs[0];
      const tabId = tab.id;
      
      console.log(`[BACKGROUND] Toggling floating window for tab: ${tabId}`);
      console.log(`[BACKGROUND] Tab URL: ${tab.url}`);
      
      // 检查URL是否允许注入内容脚本
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about://')) {
        console.log(`[BACKGROUND] Cannot toggle floating window on protected URL: ${tab.url}`);
        return;
      }
      
      console.log(`[BACKGROUND] URL is safe for floating window: ${tab.url}`);
      
      console.log(`[BACKGROUND] Sending toggleFloating message to tab: ${tabId}`);
      safeSendMessage(tabId, { action: 'toggleFloating' }, (response, error) => {
        console.log(`[BACKGROUND] toggleFloating message response:`, response, 'error:', error);
        if (error) {
          console.log(`[BACKGROUND] Toggle failed, attempting injection`);
          safeInjectContentScripts(tabId).then(success => {
            console.log(`[BACKGROUND] Content script injection result:`, success);
            if (success) {
              setTimeout(() => {
                console.log(`[BACKGROUND] Retrying toggleFloating after injection`);
                safeSendMessage(tabId, { action: 'toggleFloating' }, (response, error) => {
                  console.log(`[BACKGROUND] Retry response:`, response, 'error:', error);
                  if (error) {
                    console.error(`[BACKGROUND] Still unable to toggle floating window after injection`);
                  }
                });
              }, 1500); // 增加等待时间
            }
          });
        } else {
          console.log(`[BACKGROUND] toggleFloating message sent successfully`);
        }
      });
    } else {
      console.log(`[BACKGROUND] No active tab found`);
    }
  } catch (error) {
    console.error(`[BACKGROUND] Error in toggleFloatingWindow:`, error);
    console.error(`[BACKGROUND] Error stack:`, error.stack);
  }
}

// 打开浮动窗口
async function openFloatingWindow() {
  console.log(`[BACKGROUND] openFloatingWindow function called`);
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (tabs[0] && tabs[0].id) {
      const tabId = tabs[0].id;
      console.log(`[BACKGROUND] Opening floating window for tab: ${tabId}`);
      
      safeSendMessage(tabId, { action: 'openFloating' }, (response, error) => {
        if (error) {
          console.log(`[BACKGROUND] Open failed, attempting injection`);
          safeInjectContentScripts(tabId).then(success => {
            if (success) {
              setTimeout(() => {
                safeSendMessage(tabId, { action: 'openFloating' }, (response, error) => {
                  if (error) {
                    console.error(`[BACKGROUND] Still unable to open floating window after injection`);
                  }
                });
              }, 1500);
            }
          });
        }
      });
    }
  } catch (error) {
    console.error(`[BACKGROUND] Error in openFloatingWindow:`, error);
  }
}

// 关闭浮动窗口
async function closeFloatingWindow() {
  console.log(`[BACKGROUND] closeFloatingWindow function called`);
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (tabs[0] && tabs[0].id) {
      const tabId = tabs[0].id;
      console.log(`[BACKGROUND] Closing floating window for tab: ${tabId}`);
      
      safeSendMessage(tabId, { action: 'closeFloating' }, (response, error) => {
        if (error) {
          console.log(`[BACKGROUND] Close failed, attempting injection`);
          safeInjectContentScripts(tabId).then(success => {
            if (success) {
              setTimeout(() => {
                safeSendMessage(tabId, { action: 'closeFloating' }, (response, error) => {
                  if (error) {
                    console.error(`[BACKGROUND] Still unable to close floating window after injection`);
                  }
                });
              }, 1500);
            }
          });
        }
      });
    }
  } catch (error) {
    console.error(`[BACKGROUND] Error in closeFloatingWindow:`, error);
  }
}

// 初始化函数 - 增强版
async function initializeExtension() {
  console.log(`[BACKGROUND] Initializing extension...`);
  try {
    // 创建右键菜单
    chrome.contextMenus.create({
      id: 'ai-assistant-menu',
      title: 'AI助手',
      contexts: ['selection', 'page']
    }, () => {
      if (chrome.runtime.lastError) {
        console.error(`[BACKGROUND] Error creating context menu:`, chrome.runtime.lastError);
      } else {
        console.log(`[BACKGROUND] Context menu created successfully`);
      }
    });
    
    console.log(`[BACKGROUND] Extension initialized successfully`);
  } catch (error) {
    console.error(`[BACKGROUND] Error initializing extension:`, error);
  }
}

// 监听右键菜单点击
chrome.contextMenus.onClicked.addListener((info, tab) => {
  console.log(`[BACKGROUND] Context menu clicked:`, info, tab);
  if (info.menuItemId === 'ai-assistant-menu') {
    console.log(`[BACKGROUND] AI assistant menu clicked`);
    toggleFloatingWindow();
  }
});

// 监听扩展图标点击
chrome.action.onClicked.addListener(async () => {
  console.log(`[BACKGROUND] Extension icon clicked`);
  await toggleFloatingWindow();
});

// 监听来自内容脚本的消息 - 增强版
if (chrome.runtime && chrome.runtime.onMessage) {
  console.log(`[BACKGROUND] Setting up message listener...`);
  
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log(`[BACKGROUND] Message received from content script:`, request);
    console.log(`[BACKGROUND] Sender:`, sender);
    
    try {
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
        console.log(`[BACKGROUND] Received toggleFloating request from content script`);
        console.log(`[BACKGROUND] Sender tab:`, sender.tab);
        toggleFloatingWindow().then(() => {
          console.log(`[BACKGROUND] toggleFloatingWindow completed successfully`);
          sendResponse({ success: true });
        }).catch(error => {
          console.error(`[BACKGROUND] Error in toggleFloatingWindow:`, error);
          sendResponse({ success: false, error: error.message });
        });
        return true; // 保持消息通道开放
      } else if (request.action === 'openFloating') {
        // 处理打开弹窗请求
        console.log(`[BACKGROUND] Received openFloating request from content script`);
        openFloatingWindow().then(() => {
          sendResponse({ success: true });
        }).catch(error => {
          console.error(`[BACKGROUND] Error in openFloatingWindow:`, error);
          sendResponse({ success: false, error: error.message });
        });
        return true; // 保持消息通道开放
      } else if (request.action === 'closeFloating') {
        // 处理关闭弹窗请求
        console.log(`[BACKGROUND] Received closeFloating request from content script`);
        closeFloatingWindow().then(() => {
          sendResponse({ success: true });
        }).catch(error => {
          console.error(`[BACKGROUND] Error in closeFloatingWindow:`, error);
          sendResponse({ success: false, error: error.message });
        });
        return true; // 保持消息通道开放
      } else if (request.action === 'ping') {
        // 处理ping请求（用于调试）
        console.log(`[BACKGROUND] Received ping request`);
        sendResponse({ success: true, message: 'pong', timestamp: Date.now() });
      } else if (request.action === 'getBackgroundStatus') {
        // 获取后台状态
        console.log(`[BACKGROUND] Received getBackgroundStatus request`);
        sendResponse({ 
          success: true, 
          status: 'running',
          timestamp: Date.now(),
          version: '1.0.0'
        });
      } else {
        console.log(`[BACKGROUND] Unknown action:`, request.action);
        sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      console.error(`[BACKGROUND] Error handling message:`, error);
      sendResponse({ success: false, error: error.message });
    }
    
    return false; // 不需要保持消息通道开放
  });
  
  console.log(`[BACKGROUND] Message listener set up successfully`);
} else {
  console.error(`[BACKGROUND] Cannot set up message listener - chrome.runtime.onMessage is not available`);
}

// 扩展安装时的初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log(`[BACKGROUND] Extension installed/updated`);
  initializeExtension();
});

// 扩展启动时的初始化
chrome.runtime.onStartup.addListener(() => {
  console.log(`[BACKGROUND] Extension startup`);
  initializeExtension();
});

// 初始化扩展
console.log(`[BACKGROUND] Background script loaded at ${new Date().toISOString()}`);
initializeExtension();