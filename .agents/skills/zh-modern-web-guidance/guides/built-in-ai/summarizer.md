<a id="summarizer"></a>

# 摘要生成器

**Summarizer API** 让 Web 开发者使用 **Chrome 中的 Gemini Nano 或 Edge 中的 Phi**，直接在浏览器内提供由 AI 支持的本地文本提炼。该 API 支持要点、标题和 TL;DR 等格式，全部在设备上运行，保障用户隐私。

---

<a id="getting-started"></a>

## 开始使用

Summarizer API 从 **Chrome 和 Edge 138** 开始可用。分别需要一次性下载 Gemini Nano 或 Phi 模型。

<a id="hardware--software-requirements"></a>

### 硬件与软件要求

- **操作系统**：Windows 10/11、macOS 13+、Linux 或 ChromeOS（Chromebook Plus）。
- **存储**：配置文件所在卷上有 22 GB 可用空间。
- **RAM／CPU**：至少 16 GB RAM 和 4 个 CPU 核心。
- **显存**：使用 GPU 时至少 4 GB。

<a id="model-download-and-availability"></a>

### 模型下载与可用性

检查模型是否已就绪、需要下载，或不可用。

**必须传递选项：**必须向 `Summarizer.availability(options)` 和 `Summarizer.create(options)` 传入完全相同的配置选项对象。不要使用已弃用的 `window.ai.summarizer` API 接口。

**必须监测进度：**必须为 `Summarizer.create()` 提供 `monitor(m)` 回调，并监听 `downloadprogress` 事件，实现模型下载进度监测。

**用户手势要求：**当 `availability` 为 `'downloadable'` 或 `'downloading'` 时，通过 `Summarizer.create()` 触发实际下载需要用户手势（如用户点击）。必须将创建调用放入事件监听器中，而不是在页面加载时无条件调用，以防出现 `NotAllowedError`。

```javascript
const options = {
  type: 'key-points',
  format: 'plain-text',
  length: 'medium'
};

const availability = await Summarizer.availability(options);

if (availability === 'available') {
  const summarizer = await Summarizer.create(options);
  // Ready to use immediately
} else if (availability === 'downloadable') {
  // A user gesture is strictly required to start the download
  document.getElementById('start-download-btn').addEventListener('click', async () => {
    const summarizer = await Summarizer.create({
      ...options,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          console.log(`Downloaded ${Math.round((e.loaded / e.total) * 100)}%`);
        });
      },
    });
  });
}
```


<a id="api-functions--configuration"></a>

## API 函数与配置

通过 `Summarizer.create(options)` 创建摘要生成器时，可以定制输出：

| 参数 | 选项 | 描述 |
| :----------- | :----------------------------------------- | :-------------------------------------- |
| `type` | `key-points`、`tldr`、`teaser`、`headline` | 定义摘要策略。 |
| `format` | `markdown`、`plain-text` | 输出语法风格。 |
| `length` | `short`、`medium`、`long` | 目标长度（例如 1 句或 5 句）。 |
| `preference` | `auto`、`speed`、`capability` | 权衡延迟与质量。 |

<a id="example-configuration"></a>

### 配置示例

```javascript
const options = {
  sharedContext: 'This is a scientific article',
  type: 'key-points',
  format: 'markdown',
  length: 'medium',
};

if (navigator.userActivation.isActive) {
  const summarizer = await Summarizer.create(options);
}
```


<a id="language-support"></a>

### 语言支持

可以指定预期语言，确保浏览器能够处理具体摘要请求。

```javascript
const summarizer = await Summarizer.create({
  type: 'key-points',
  expectedInputLanguages: ['en', 'ja'],
  outputLanguage: 'es',
});
```


**必须遵守：**如果输出语言不同于页面整体语言，必须为摘要的容器元素设置 `lang` 属性，且其值要与 `outputLanguage` 属性所设的 BCP 47 语言代码一致。

<a id="summarization-methods"></a>

## 摘要生成方法

<a id="1-batch-summarization"></a>

### 1. 批量摘要

一次性处理全文并返回结果。

```javascript
const longText = document.querySelector('article').innerText;
const summary = await summarizer.summarize(longText, {
  context: 'This article is intended for a tech-savvy audience.',
});
console.log(summary);
```


<a id="2-stream-summarization"></a>

### 2. 流式摘要

在模型生成内容时实时返回结果，让 UI 响应更及时。

```javascript
const stream = summarizer.summarizeStreaming(longText);
for await (const chunk of stream) {
  console.log(chunk);
}
```


<a id="security-and-permissions"></a>

## 安全与权限

- **数据隐私**：不会向 Google 发送数据；处理发生在本地设备。
- **跨源**：可以通过 Permission Policy 授予 iframe 访问权限。

  ```html
  <iframe src="https://example.com/" allow="summarizer"></iframe>
  ```


- **Web Worker**：目前不支持。

<a id="fallback-strategy"></a>

## 回退策略

Summarizer 的浏览器支持状态：有限可用。
支持的浏览器：Chrome 138（2025 年 6 月）和 Edge 138（2025 年 6 月）。
不支持：Firefox 和 Safari。

初始化或查询可用性之前，检查浏览器是否支持 `Summarizer` API：

```javascript
if ('Summarizer' in self) {
  // The Summarizer API is supported.
} else {
  // Execute fallback strategy
}
```


如果不支持 `Summarizer` API，或可用性检查返回 `'unavailable'`，必须平稳回退。

推荐方案：

1. **远程 API 回退**：将文本提炼请求发送到服务器端点或远程 API（如 Vertex AI Gemini API），让用户仍能得到摘要。
2. **优雅降级**：在 UI 中以视觉方式禁用摘要控件，或隐藏按钮并显示友好提示（例如 `"Local summarization is currently unsupported in this browser"`）。不要让交互触发通用的未处理运行时异常。
3. **Polyfill 回退**：可以使用社区维护的 polyfill，如 `built-in-ai-task-apis-polyfills` 或 `prompt-api-polyfill`，通过云端模型的远程服务或本地模型的设备端推理模拟 API 接口。

> **隐私与成本影响：**这些 polyfill 可能把请求代理到远程服务器（例如云端 Gemini API）。这会完全失去原生 Built-in AI API 的设备端隐私保障，并产生服务器端 API 使用费用。

## 验证实现

如果有浏览器自动化或检查工具，请在实际浏览器中检查集成，并告知开发者实际验证的项目和所用的浏览器配置。

根据上文回退部分的 Baseline 状态选择原生提供该 API 的测试浏览器。默认的自动化配置可能阻止端侧 AI，因此无论页面代码如何编写，`availability()` 都可能返回 `unavailable`。测试前按下列方式配置浏览器：

- **Chrome（含 Chrome for Testing）**：使用 `--enable-features=OptimizationHints,OnDeviceAiDefaultEnabled` 和 `--optimization-guide-performance-class=5` 启动。使用 `chrome-devtools-mcp` 时，通过 `--chrome-arg` 分别传入各参数。基于 Puppeteer 的工具默认传入 `--disable-features=OptimizationHints`，Chrome for Testing 以及非 Stable 渠道也会在新配置文件中停用端侧 AI。
- **Microsoft Edge（158 或更高版本）**：使用专门的自动化配置文件。在该配置中打开 `edge://flags` 并为测试的每个 API 启用对应开关（如 **Prompt API** 或 **Summarizer API**），然后重启。在 Canary、Dev 和 Beta 中，启用任一此类开关也会打开 **On-device AI** 设置。`Translator` 和 `LanguageDetector` 不需要开关。使用该配置文件启动 Edge。如果使用 `chrome-devtools-mcp`，将 `--executablePath` 设为 Edge 可执行文件，将 `--userDataDir` 设为配置目录。`edge://on-device-internals` 必须报告设备性能等级为 **Medium** 或更高。
- **两种浏览器**：保留持久的用户数据目录，例如避免 `chrome-devtools-mcp --isolated`。新目录没有已下载的模型，导致每次运行都要重新下载，而语言模型有数 GB 大小。如果 `availability()` 的结果不符合预期，检查 `chrome://on-device-internals` 或 `edge://on-device-internals`。

然后核验：

1. **可用性和用户激活状态（`downloadable`、`downloading`、`unavailable`）**：给 `availability()` 传入与 `create()` 相同的选项，覆盖其返回的每种状态。对于 `downloadable` 和 `downloading`，确认仅从用户手势调用 `create()`（否则会以 `NotAllowedError` 拒绝），并确认页面明确显示状态。对于 `unavailable`，确认页面停用功能或采用回退，且没有未处理的异常。
2. **下载进度（`downloadprogress`）**：确认 `create()` 通过 `monitor(m)` 注册 `downloadprogress` 监听器，使用 `e.loaded` 更新可见的进度界面（如 `<progress>` 元素），并用礼貌播报的实时区域告知已就绪。
3. **缺少 API 时的回退**：用在导航前运行的初始化脚本删除全局变量（例如 `delete self.Summarizer`）来模拟不支持的浏览器。重新加载后，确认类似 `'Summarizer' in self` 的检测能启用回退，并且控制台没有错误。

### Summarizer 检查

- **输入限额和输出语言**：用长文章检查 `summarizer.inputQuota` 和 `summarizer.measureInputUsage()`。确认超过 `inputQuota` 的输入会被分段、截断，或在抛出 `QuotaExceededError` 时被拒绝并显示明确的消息。若 `outputLanguage` 不同于页面语言，确认摘要容器设置 `lang`。
