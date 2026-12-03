# 在浏览器中运行自定义机器学习模型

在浏览器运行自己的模型权重，可让用户数据留在设备上，免去服务器推理成本。当应用自行提供模型或模型层时使用本指南，例如嵌入向量之上的分类头、小型视觉或音频模型，或自定义神经网络层。

> [!NOTE]
> 如果浏览器提供的模型适合任务，且用户设备上的浏览器支持这些模型，则无需自行分发权重。摘要、翻译、语言识别或通用提示分别参见 `summarizer`（通过 `npx -y modern-web-guidance@latest retrieve "summarizer"`）、`translator`（通过 `npx -y modern-web-guidance@latest retrieve "translator"`）、`language-detection`（通过 `npx -y modern-web-guidance@latest retrieve "language-detection"`）和 `language-model`（通过 `npx -y modern-web-guidance@latest retrieve "language-model"`）。计算不属于神经网络的通用 GPU 数学运算时，参见 `data-parallel-computation`（通过 `npx -y modern-web-guidance@latest retrieve "data-parallel-computation"`）。

## 选择模型运行方式

- **WebGPU 计算着色器（本指南）**：适用于自行定义的模型和层，例如稠密（全连接）层、小型多层感知机、分类头、相似度评分或自定义算子。可自行控制权重格式、精度及回退方案。
- **带 WebGPU 后端的机器学习运行时**：适用于从训练框架导出的标准架构，例如使用数十种算子的 Transformer、卷积网络或语音模型。为每种算子编写并维护 WGSL 内核可能不切实际。参见[其他解决方案](#其他解决方案)。

选择时先判断模型是否仅使用少数能写成计算着色器的算子。若是，可直接使用 WebGPU。若模型采用大型标准架构，则使用运行时。

WebGPU 提供计算着色器、通用存储缓冲区、工作组共享内存，以及可选的 16 位浮点（`f16`）着色器运算。高效神经网络推理依赖这些能力。

## 创建 GPU 设备

只在用户请求此功能时创建设备。

每次创建设备（包括设备丢失后的重建）时都要请求一个新适配器。一个适配器只能创建一个设备。

- 没有适合的 GPU 时，`requestAdapter()` 兑现为 `null`。`requestDevice()` 也可能被拒绝，例如所请求的特性或限制不受支持。两种情况都应采用回退。
仅请求应用实际使用的可选特性和限制。设备严格采用创建时设置的限制，因此只请求所需能力的应用在不同设备上会得到相同的验证错误，不受开发机器的限制影响。更高的限制也可能降低某些设备的性能。
仅在应用使用 `f16` 且适配器支持时请求 `shader-f16`。请求不受支持的特性会使 `requestDevice()` 被拒绝。
默认的 `maxStorageBufferBindingSize`（128 MiB）和 `maxBufferSize`（256 MiB）足够满足大多数应用。数据确有需要时，再请求更大的限制，并且不能超出适配器支持范围。

```js
const LARGE_BUFFER_BYTES = 1024 * 1024 * 1024; // 1 GiB: set this to the largest buffer your app creates

// Returns null when the GPU path isn't available; use the fallback then.
async function createGpuDevice({ f16 = false, largeBuffers = false } = {}) {
  if (!('gpu' in navigator)) return null;
  try {
    const adapter = await navigator.gpu.requestAdapter(); // New adapter per device
    if (!adapter) return null;
    // Only request what's needed. The device enforces exactly the features and limits it
    // was created with, so exceeding a default limit fails on every device, not only on
    // users' devices with lower limits than the development machine.
    const supportsF16 = f16 && adapter.features.has('shader-f16');
    const requiredLimits = {};
    if (largeBuffers) {
      requiredLimits.maxBufferSize = Math.min(LARGE_BUFFER_BYTES, adapter.limits.maxBufferSize);
      requiredLimits.maxStorageBufferBindingSize =
        Math.min(LARGE_BUFFER_BYTES, adapter.limits.maxStorageBufferBindingSize);
    }
    const device = await adapter.requestDevice({
      requiredFeatures: supportsF16 ? ['shader-f16'] : [],
      requiredLimits,
    });
    return { device, supportsF16 };
  } catch {
    return null;
  }
}
```

需要更多资源时（例如处理 GPU 能容纳的最大数据集），可改为请求适配器的上限。分配前检查得到的 `device.limits`，因为各设备的上限各不相同：

```js
const device = await adapter.requestDevice({
  requiredLimits: {
    maxBufferSize: adapter.limits.maxBufferSize,
    maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
  },
});
```

GPU 支持时，本指南以 `f16` 存储权重，因此请求 `f16`。小模型适合默认缓冲区限制。只有最大权重缓冲区超过 128 MiB 时才传入 `largeBuffers: true`：

```js
const gpu = await createGpuDevice({ f16: true, largeBuffers: false });
if (!gpu) return useCpuFallback();
const { device, supportsF16 } = gpu;
```

## 选择 `f16` 或 `f32` 精度

- **`f16`（半精度）**：内存及带宽占用为 `f32` 的一半，在原生支持 `f16` 的 GPU 上运算也更快。范围约为 ±65,504，精度约为 3 位十进制有效数字。
- **`f32`（单精度）**：约 7 位十进制有效数字，范围宽得多。

`f16` 需要 `shader-f16` 特性。对数百个 `f16` 值求和会损失精度，因此即使用 `f16` 存储数据，也要用 `f32` 累加长序列。

**建议：**

- 使用 `f16` 存储权重和输入，可满足多数推理任务。
- GPU 不支持 `shader-f16`、数值超出 `f16` 范围或需要更高精度，以及对长序列求和时使用 `f32`。

若发布两种精度的权重文件，仅在 `supportsF16` 为真时下载 `f16` 文件，可将下载量减半。

## 加载并缓存模型权重

权重文件可能有数十到数百 MB。按实际场景选择下载时机：

- **按需加载**：模型只用于部分用户会使用的功能时，在用户首次使用该功能时下载权重。
- **默认加载**：模型对应用至关重要时，尽早下载，比如页面加载完或浏览器空闲时，让模型在用户需要时已就绪。大文件应显示下载进度。

使用 Cache API 存储权重，使之后的访问无需再次下载。

## 将权重上传到 GPU 缓冲区

静态权重只上传一次，每次推理仅写入新输入。

`writeBuffer()` 的字节数和存储缓冲区绑定的大小必须是 4 字节的倍数。`f32` 值天然满足对齐要求，奇数长度的 `f16` 数组则需填充一个元素：

```js
// Converts f32 values to the GPU storage format, padded to a multiple of 4 bytes.
function toGpuArray(float32Values, supportsF16) {
  if (!supportsF16) return float32Values;
  const length = float32Values.length + (float32Values.length % 2);
  if (typeof Float16Array !== 'function') {
    return toHalfBits(float32Values, length); // See "`Float16Array` fallback"
  }
  const half = new Float16Array(length);
  half.set(float32Values); // Converts each value to f16
  return half;
}

function createStorageBuffer(device, data) {
  const buffer = device.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(buffer, 0, data);
  return buffer;
}
```

## 运行推理内核

这个稠密层计算 `output = ReLU(W · x + b)`。它通过类型别名读取 `f16` 或 `f32` 值，并按上面的建议用 `f32` 累加。uniform 结构体填充至 16 字节，以匹配 16 字节的 uniform 缓冲区：

```js
function createDenseLayerModule(device, supportsF16) {
  const header = supportsF16 ? 'enable f16;\nalias wtype = f16;' : 'alias wtype = f32;';
  return device.createShaderModule({
    code: `
      ${header}
      struct Dims { inputSize: u32, outputSize: u32, _pad0: u32, _pad1: u32 };

      @group(0) @binding(0) var<uniform> dims: Dims;
      @group(0) @binding(1) var<storage, read> weights: array<wtype>;
      @group(0) @binding(2) var<storage, read> inputVec: array<wtype>;
      @group(0) @binding(3) var<storage, read> biasVec: array<wtype>;
      @group(0) @binding(4) var<storage, read_write> outputVec: array<f32>;

      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) id: vec3u) {
        let row = id.x;
        if (row >= dims.outputSize) { return; } // Guard the last partial workgroup
        var sum = f32(biasVec[row]);
        let rowOffset = row * dims.inputSize;
        for (var col = 0u; col < dims.inputSize; col++) {
          sum += f32(weights[rowOffset + col]) * f32(inputVec[col]);
        }
        outputVec[row] = max(0.0, sum);
      }
    `,
  });
}

// Uniform buffer: [inputSize, outputSize, padding, padding]
const dimsBuffer = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
device.queue.writeBuffer(dimsBuffer, 0, new Uint32Array([inputSize, outputSize, 0, 0]));
```

此内核用于网络的首层。在后续层中按 `f32` 读取 `inputVec`，因为每层都输出 `f32`。输出层跳过 ReLU，可在 `Dims` 中添加 `relu` 标志，然后用 `select(sum, max(0.0, sum), dims.relu == 1u)`。

调度 `Math.ceil(outputSize / 64)` 个工作组，将 `outputVec` 复制到带 `MAP_READ` 的暂存缓冲区。按[处理 GPU 错误和设备丢失](#处理-gpu-错误和设备丢失)将 `encoder.finish()` 和 `submit()` 放在 `'validation'` 错误作用域中，并在 `popErrorScope()` 报错时抛出异常。否则，`mapAsync()` 可能以零值或陈旧数据兑现，调用方就不会切换到 CPU 回退。最后用 `await stagingBuffer.mapAsync(GPUMapMode.READ)` 读取结果。

此内核的每个线程计算一行输出。大型矩阵乘法应分块把输入放入 `var<workgroup>` 共享内存，使同一工作组复用已加载的值。

## 在主线程之外运行推理

在专用模块 Worker 中加载权重和执行推理，确保输入、滚动和渲染保持响应。Worker 中可使用 WebGPU 和 Cache API。在首次收到请求时加载模型，而不是在 Worker 启动时加载：

```js
// main.js
const worker = new Worker(new URL('./inference-worker.js', import.meta.url), { type: 'module' });
worker.addEventListener('message', ({ data }) => renderResult(data.output));
runButton.addEventListener('click', () => worker.postMessage({ type: 'infer', input }));
```

```js
// inference-worker.js
let modelPromise = null; // Weights, plus the GPU resources or null for the CPU fallback
let queue = Promise.resolve();

self.addEventListener('message', ({ data }) => {
  if (data.type !== 'infer') return;
  // Run one inference at a time: the staging buffer can't be mapped twice at once.
  queue = queue.then(() => infer(data.input));
});

async function infer(input) {
  modelPromise ??= loadModel(); // Weights, device, and pipeline: created once, on demand
  try {
    const model = await modelPromise;
    let output = null;
    if (model.gpu) {
      try {
        output = await model.gpu.run(input);
      } catch {
        model.gpu.device.destroy(); // Release GPU memory, and stop using the GPU path
        model.gpu = null;
      }
    }
    output ??= runOnCpu(model.weights, input); // denseLayerOnCpu() for each layer
    self.postMessage({ type: 'result', output });
  } catch (err) {
    modelPromise = null; // Loading the weights failed: allow a retry
    self.postMessage({ type: 'error', message: err.message });
  }
}
```

GPU 路径不可用时，`loadModel()` 返回 `gpu: null`，因此 GPU 初始化失败不会阻碍 CPU 推理。

## 处理 GPU 错误和设备丢失

即使特性检测成功，GPU 初始化和执行也仍可能失败。大多数 WebGPU 调用不会抛出异常。`createBuffer()`、`createBindGroup()`、`dispatchWorkgroups()` 或 `draw()` 等编码器命令以及 `submit()` 会把验证错误和内存不足错误报告给错误作用域或设备的 `uncapturederror` 事件，并返回无效对象而不抛错。无效的提交会被丢弃，而 `mapAsync()` 仍可能以陈旧数据或零值兑现。一个例外是 `device.queue.writeBuffer()`：写入字节数不是 4 的倍数时会抛出 `OperationError`，因此需要填充 `f16` 数据。遇到任一情况，应丢弃结果并切换到回退方案，计算改用 CPU 实现，图形改用另一渲染器：

- **初始化失败**：`createGpuDevice()` 返回 `null`，`createComputePipelineAsync()` 或 `createRenderPipelineAsync()` 被拒绝，或者包裹缓冲区和绑定组创建的错误作用域报告错误。
- **数据超出设备限制**：缓冲区超过 `maxBufferSize`，或绑定超出 `maxStorageBufferBindingSize`，会产生验证错误。分配前检查尺寸。
- **GPU 内存不足**：分配失败时，通过 `'out-of-memory'` 错误作用域报告 `GPUOutOfMemoryError`。
- **单次运行失败**：将每轮的 `encoder.finish()` 和 `submit()` 包在 `'validation'` 错误作用域中，因为无效的编码器命令会在编码器完成时报告。若作用域报告错误，则丢弃结果。设备丢失时 `mapAsync()` 被拒绝，而 `popErrorScope()` 会兑现为 `null`。
- **错误未被任何错误作用域捕获**：错误会通过 `uncapturederror` 事件报告。
- **设备丢失**（驱动程序重置或 GPU 进程崩溃）：`device.lost` 兑现。切换到回退方案，或使用新适配器创建新设备。

```js
// Setup: check limits, then capture allocation and validation errors.
const maxBytes = Math.min(device.limits.maxBufferSize, device.limits.maxStorageBufferBindingSize);
if (data.byteLength > maxBytes) return useFallback();

device.pushErrorScope('out-of-memory');
device.pushErrorScope('validation');
const dataBuffer = device.createBuffer({
  size: data.byteLength,
  usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
});
const validationError = await device.popErrorScope(); // Scopes pop in reverse order
const oomError = await device.popErrorScope();
if (validationError || oomError) return useFallback();
device.queue.writeBuffer(dataBuffer, 0, data); // Write only to a buffer known to be valid

// Each run: an invalid command buffer is dropped without an exception.
device.pushErrorScope('validation');
device.queue.submit([encoder.finish()]);
if (await device.popErrorScope()) return useFallback();

// Errors outside any error scope, and device loss. One failure can trigger several of
// these (a single invalid pass reports errors from both finish() and submit()), so react
// only while this device is still the active one.
device.addEventListener('uncapturederror', () => {
  if (gpu?.device === device) useFallback();
});
device.lost.then((info) => {
  if (info.reason !== 'destroyed' && gpu?.device === device) useFallback();
});
```

在上面的片段中，初始化成功后 `gpu` 保存当前的 GPU 资源。`useFallback()` 会切换到回退、销毁设备并把 `gpu` 置为 `null`。使用标志记录回退是否已激活等方式，使得重复调用也是安全的。

## 结束前验证

测试结果。逐项检查下列情况，发现失败后修复并重新测试：

- **无 WebGPU**：WebGPU 不可用或 `requestAdapter()` 兑现为 `null` 时，CPU 路径仍能产生推理结果。
- **精度**：只有支持 `shader-f16` 时才以 `f16` 存储，并填充奇数长度的 `f16` 数组。
- **响应性**：加载权重和运行推理时，页面仍能响应输入。
- **按需**：用户请求该功能前不下载权重。
- **缓存**：重新加载页面不会再次下载权重。

## 其他解决方案

标准模型架构可能更适合使用机器学习运行时。MediaPipe、ONNX Runtime Web、TensorFlow.js、Transformers.js 和 WebLLM 等开源运行时，可用 WebGPU 或 WebAssembly 后端在浏览器中运行模型。按项目需要的模型格式和任务选择。

使用运行时时，沿用原生路径的做法：

- 只有 `requestAdapter()` 兑现为非空适配器时才选择 WebGPU 后端，否则选择 WebAssembly 后端。
- 仅在支持 `shader-f16` 时加载 `f16` 或 `q4f16` 模型变体。
- 在 Web Worker 中运行运行时，按需加载模型并缓存模型文件。
- WebGPU 会话创建或推理执行失败时，使用 WebAssembly 后端重建会话。

## 回退策略

### WebGPU 回退

WebGPU 的浏览器支持：可用性有限。
支持：Chrome 144（2026 年 1 月）、Edge 144（2026 年 1 月）和 Safari 26（2025 年 9 月）。
不支持：Firefox。

当 `'gpu' in navigator` 为假、`requestAdapter()` 兑现为 `null`，或 GPU 初始化失败时，在 Worker 中由 CPU 运行相同的层。大模型可将 CPU 路径编译为使用 SIMD 的 WebAssembly。CPU 路径应产生可比结果。

```js
function denseLayerOnCpu(weights, inputVec, biasVec, inputSize, outputSize) {
  const out = new Float32Array(outputSize);
  for (let row = 0; row < outputSize; row++) {
    let sum = biasVec[row];
    for (let col = 0; col < inputSize; col++) sum += weights[row * inputSize + col] * inputVec[col];
    out[row] = Math.max(0, sum);
  }
  return out;
}
```

### `shader-f16` 回退

当 `adapter.features.has('shader-f16')` 为假时，按上文使用 `alias wtype = f32;` 编译内核，并上传 `f32` 数据。

### `Float16Array` 回退

Float16Array 的 Baseline 状态：新近可用。自 2025-04-04 起进入 Baseline。
支持：Chrome 135（2025 年 4 月）、Edge 135（2025 年 4 月）、Firefox 129（2024 年 8 月）和 Safari 18.2（2024 年 12 月）。

目标 Baseline 不包含 `Float16Array` 时，将 `f32` 值转换成 `Uint16Array` 中的 16 位位模式，再上传：

```js
// Converts f32 values to IEEE 754 half-precision bits, padded to a multiple of 4 bytes.
// Truncates the mantissa and flushes values too small for f16 to zero, which is
// acceptable for most GPU data. Unlike Float16Array, NaN becomes Infinity.
function toHalfBits(float32Values, length = float32Values.length + (float32Values.length % 2)) {
  const bits = new Uint16Array(length);
  const u32 = new Uint32Array(new Float32Array(float32Values).buffer);
  for (let i = 0; i < u32.length; i++) {
    const x = u32[i];
    const sign = (x >>> 16) & 0x8000;
    const exp = ((x >>> 23) & 0xff) - 112; // Re-bias the exponent: 127 - 15
    if (exp <= 0) bits[i] = sign; // Too small: signed zero
    else if (exp >= 31) bits[i] = sign | 0x7c00; // Too large: infinity
    else bits[i] = sign | (exp << 10) | ((x >>> 13) & 0x3ff);
  }
  return bits;
}
```

### 模块 Worker

Worker 中 JavaScript 模块的 Baseline 状态：广泛可用。自 2023-06-06 起进入 Baseline。
支持：Chrome 80（2020 年 2 月）、Edge 80（2020 年 2 月）、Firefox 114（2023 年 6 月）和 Safari 15（2021 年 9 月）。

目标 Baseline 不含模块 Worker 时，应将 Worker 构建为经典脚本，例如采用构建工具的 Worker 输出格式，在创建 Worker 时省略 `{ type: 'module' }`。在经典 Worker 内通过 `importScripts()` 而非 `import` 加载依赖。
