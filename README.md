# AI助手 Chrome扩展

支持多平台AI的智能助手浏览器扩展。

## 功能特性

- **多平台支持**: OpenAI、文心一言、通义千问
- **配置管理**: 灵活配置API密钥、模型参数
- **快捷键**: Command/Ctrl+Shift+Q 快速调用
- **对话历史**: 保持对话上下文

## 项目结构

```
AIAssistant/
├── manifest.json       # Chrome扩展配置
├── popup.html         # 弹出窗口界面
├── popup.js           # 弹出窗口逻辑
├── background.js      # 后台服务脚本
├── config.js          # 统一配置管理
├── icons/             # 图标文件
│   ├── icon16.png    # 16x16 工具栏图标
│   ├── icon48.png    # 48x48 扩展管理图标
│   └── icon128.png   # 128x128 应用商店图标
└── README.md          # 项目说明
```

## 优化更新

### v2.1 优化内容

1. **统一配置管理**
   - `config.js` 作为唯一配置源
   - 消除重复的配置定义
   - 新增 `API_FORMATTERS` 统一API调用逻辑

2. **代码重构**
   - 引入平台格式化器模式
   - 简化API调用代码结构
   - 增强错误处理（显示HTTP状态码）

3. **图标完整性**
   - 补充缺失的48x48和128x128图标

### 平台配置

支持的AI平台：

| 平台 | 端点 | 模型 |
|------|------|------|
| OpenAI | api.openai.com/v1/chat/completions | gpt-3.5-turbo, gpt-4, gpt-4-turbo |
| 文心一言 | aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/completions | ernie-bot, ernie-bot-turbo, ernie-bot-4 |
| 通义千问 | dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation | qwen-turbo, qwen-plus, qwen-max |

## 安装方式

1. 打开Chrome浏览器，访问 `chrome://extensions/`
2. 开启右上角的"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择本项目目录

## 配置说明

1. 选择AI平台并输入API密钥
2. 选择具体的模型版本
3. 调整温度和最大Token参数
4. 根据需要启用快捷键和划词功能

## 图标说明

本目录包含以下尺寸的PNG图标文件：

- `icon16.png` - 16x16像素（工具栏图标）
- `icon48.png` - 48x48像素（扩展管理页面图标）  
- `icon128.png` - 128x128像素（应用商店和安装时显示）

图标设计采用蓝色渐变方案，符合AI主题。