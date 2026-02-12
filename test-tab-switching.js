// 简化的标签切换测试脚本
(function() {
  'use strict';
  
  console.log('=== 标签切换测试脚本加载 ===');
  
  // 测试基本的DOM操作
  function testBasicDOM() {
    console.log('测试基本DOM操作...');
    
    // 检查必要的DOM元素是否存在
    const tabBtns = document.querySelectorAll('.tab-nav .tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    console.log('找到标签按钮:', tabBtns.length);
    console.log('找到标签内容:', tabContents.length);
    
    tabBtns.forEach((btn, index) => {
      console.log(`标签按钮 ${index}:`, btn.textContent, 'data-tab:', btn.getAttribute('data-tab'));
    });
    
    tabContents.forEach((content, index) => {
      console.log(`标签内容 ${index}:`, content.id, 'active:', content.classList.contains('active'));
    });
    
    return { tabBtns, tabContents };
  }
  
  // 测试基本的切换功能
  function testBasicSwitching() {
    console.log('测试基本切换功能...');
    const { tabBtns, tabContents } = testBasicDOM();
    
    if (tabBtns.length === 0) {
      console.error('没有找到标签按钮');
      return;
    }
    
    // 测试切换功能
    tabBtns.forEach(btn => {
      btn.addEventListener('click', function(e) {
        console.log('标签按钮被点击:', e.target.textContent);
        const targetTab = e.target.getAttribute('data-tab');
        console.log('目标标签:', targetTab);
        
        // 简单的切换逻辑
        tabBtns.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));
        
        e.target.classList.add('active');
        const targetContent = document.getElementById(targetTab + '-tab');
        if (targetContent) {
          targetContent.classList.add('active');
          console.log('成功切换到:', targetTab);
        } else {
          console.error('找不到目标内容:', targetTab + '-tab');
        }
      });
      
      console.log('已为按钮添加点击事件:', btn.textContent);
    });
  }
  
  // 等待DOM加载完成
  function waitForDOM() {
    let attempts = 0;
    const maxAttempts = 50; // 最多等待5秒
    
    const checkInterval = setInterval(() => {
      attempts++;
      const tabBtns = document.querySelectorAll('.tab-nav .tab-btn');
      const tabContents = document.querySelectorAll('.tab-content');
      
      console.log(`第${attempts}次检查 - 按钮:${tabBtns.length}, 内容:${tabContents.length}`);
      
      if (tabBtns.length > 0 && tabContents.length > 0) {
        console.log('DOM元素已准备就绪');
        clearInterval(checkInterval);
        testBasicSwitching();
      } else if (attempts >= maxAttempts) {
        console.error('等待DOM超时，元素仍未准备好');
        clearInterval(checkInterval);
      }
    }, 100);
  }
  
  // 开始测试
  console.log('开始标签切换测试...');
  
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForDOM);
  } else {
    waitForDOM();
  }
  
  // 提供一个全局测试函数
  window.testTabSwitching = function() {
    console.log('手动触发标签切换测试');
    testBasicSwitching();
  };
  
  console.log('标签切换测试脚本初始化完成');
})();