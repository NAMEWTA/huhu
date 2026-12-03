# 在 GPU 上执行并行计算

物理仿真、矩阵乘法或蒙特卡洛模型等应用，在每一步可能处理数十万个值。JavaScript 循环会阻塞渲染，而 Web Worker 的并行度也受 CPU 核心数所限。WebGPU 计算着色器可以让数千个 GPU 线程并行执行同一种计算。

> [!NOTE]
> 运行神经网络层或自定义机器学习模型（包括使用 `f16` 存储）时，参见 `custom-ml-model-inference`（通过 `npx -y modern-web-guidance@latest retrieve "custom-ml-model-inference"`）。

## 选择计算运行位置

- **WebGPU 计算着色器（本指南）**：适用于大型数据集上每个值都需要大量运算的任务，例如矩阵乘法、N 体或粒子模拟、蒙特卡洛采样或图像尺寸的网格。各步骤间能够将结果保留在 GPU 的任务收益最大。
- **Web Worker，可选 WebAssembly SIMD**：适用于轻量的逐元素操作（如数组缩放或归一化）、小数据集或每一步之后都需要读取结果的运算。将数据复制到 GPU 和读回数据的固定成本，可能超过 CPU 完成计算所花的时间。

用实际数据规模测量两条路径再决定。让数据在多次迭代之间留在 GPU，只读回所需的值。

## 创建 GPU 设备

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

此指南使用 `f32`，因此不请求 `f16`。只有数据超出默认的 128 MiB 存储缓冲区绑定大小时才请求更大的缓冲区限制：

```js
const DEFAULT_MAX_BINDING_BYTES = 128 * 1024 * 1024;
const gpu = await createGpuDevice({ largeBuffers: dataByteLength > DEFAULT_MAX_BINDING_BYTES });
```

## 编写计算着色器

每个调用计算一个输出值。通过 uniform 缓冲区传入元素数量，并跳过越界的调用，因为最后一个工作组通常填不满。下例对每个元素模拟阻尼弹簧推进若干时间步：

```js
const WORKGROUP_SIZE = 64; // Use one constant for the shader and the dispatch

const module = device.createShaderModule({
  code: `
    struct Params { count: u32 };

    @group(0) @binding(0) var<uniform> params: Params;
    @group(0) @binding(1) var<storage, read> inputData: array<f32>;
    @group(0) @binding(2) var<storage, read_write> outputData: array<f32>;

    @compute @workgroup_size(${WORKGROUP_SIZE})
    fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
      let i = id.x + id.y * groups.x * ${WORKGROUP_SIZE}u; // 2D dispatch, see below
      if (i >= params.count) { return; } // Skip the partial last workgroup
      var x = inputData[i]; // Example: initial spring displacement
      var v = 0.0;
      for (var n = 0; n < 100; n++) {
        v += (-4.0 * x - 0.5 * v) * 0.01;
        x += v * 0.01;
      }
      outputData[i] = x;
    }
  `,
});

const pipeline = await device.createComputePipelineAsync({
  layout: 'auto',
  compute: { module, entryPoint: 'main' },
});
```

选择工作组大小：

- **一维数据取 64**：这是合适的起点。它是大多数 GPU 的 32 或 64 线程执行宽度的整数倍，也符合默认限制。
- **二维网格取 8×8 或 16×16**，例如图像或矩阵，可用 `@workgroup_size(8, 8)`。
- **按实测调整。** 受内存限制的内核通常在 128 或 256 时表现良好。使用 `var<workgroup>` 共享内存的内核可能需要更小的工作组。

工作组最多可有 256 个调用，其中 z 维最多 64 个，均在默认限制内，任何设备均无需额外检测即可使用。更大的尺寸需要请求更高的 `maxComputeInvocationsPerWorkgroup` 和 `maxComputeWorkgroupSize*` 限制，并非每个适配器都支持。

每个调度维度最多允许 65,535 个工作组（`maxComputeWorkgroupsPerDimension`），以工作组大小 64 计约可涵盖 419 万个元素。再大的单维调度会产生验证错误。要支持任意元素数量，始终用两个维度调度，并像上述着色器那样用两个维度计算索引：

```js
// Workgroup counts for a 2D dispatch that covers `count` elements.
function workgroupCounts(count) {
  const groups = Math.ceil(count / WORKGROUP_SIZE);
  const groupsX = Math.min(groups, device.limits.maxComputeWorkgroupsPerDimension);
  return [groupsX, Math.ceil(groups / groupsX)];
}
```

## 只创建一次缓冲区

启动 GPU 路径时只创建一次缓冲区和绑定组，后续每轮复用。JavaScript 无法映射并读取存储缓冲区，因为标有 `MAP_READ` 的缓冲区只能同时拥有 `COPY_DST` 用途。应新建独立的暂存缓冲区来接收结果：

```js
const bytes = count * 4; // f32 values: always a multiple of 4 bytes
const paramsBuffer = device.createBuffer({ size: 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
const inputBuffer = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
const outputBuffer = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
const stagingBuffer = device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });

device.queue.writeBuffer(paramsBuffer, 0, new Uint32Array([count]));

const bindGroup = device.createBindGroup({
  layout: pipeline.getBindGroupLayout(0),
  entries: [
    { binding: 0, resource: { buffer: paramsBuffer } },
    { binding: 1, resource: { buffer: inputBuffer } },
    { binding: 2, resource: { buffer: outputBuffer } },
  ],
});
```

按[处理 GPU 错误和设备丢失](#处理-gpu-错误和设备丢失)所示使用错误作用域包裹初始化。缓冲区和 `params.count` 针对固定元素数量设定。元素数量变化时销毁旧缓冲区，并创建新缓冲区、新绑定组和新的 `params.count` 值。

## 执行计算并读回结果

每一轮都写入输入，再调度计算、把输出复制到暂存缓冲区并映射它。`unmap()` 会分离已映射范围，因此调用前要复制或处理这些值：

```js
async function runOnGpu(input) {
  device.queue.writeBuffer(inputBuffer, 0, input); // Only the input changes per run
  device.pushErrorScope('validation');
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.dispatchWorkgroups(...workgroupCounts(input.length)); // groupsX, groupsY
  pass.end();
  encoder.copyBufferToBuffer(outputBuffer, 0, stagingBuffer, 0, input.byteLength);
  device.queue.submit([encoder.finish()]);
  if (await device.popErrorScope()) throw new Error('GPU run failed validation');

  await stagingBuffer.mapAsync(GPUMapMode.READ);
  const result = new Float32Array(stagingBuffer.getMappedRange().slice(0));
  stagingBuffer.unmap();
  return result;
}
```

- **每个暂存缓冲区同时只运行一次计算。** 当缓冲区已经映射或正在映射时，`mapAsync()` 会失败。持续读回时在两个或更多暂存缓冲区间轮换。
- **CPU 不需要值时跳过读回。** 例如渲染粒子的模拟，可以在存储缓冲区的用途里添加 `GPUBufferUsage.VERTEX`，从而将同一缓冲区绑定成顶点数据。
- **只读回需要的值**，例如在 GPU 计算出的统计摘要，而非整个数组。

## 在主线程之外运行计算

在专用模块 Worker 中创建设备、上传及读回，保持输入、滚动和渲染响应。Worker 中可使用 WebGPU。在收到第一个请求时创建 GPU 资源，GPU 路径不可用或失败时回退到 CPU：

```js
// main.js
const worker = new Worker(new URL('./compute-worker.js', import.meta.url), { type: 'module' });
worker.addEventListener('message', ({ data }) => (data.error ? showError(data.error) : showResult(data.result)));
runButton.addEventListener('click', () => {
  const input = readInputValues(); // A new Float32Array for every run
  worker.postMessage({ input }, [input.buffer]); // Transfer instead of copying
});
```

```js
// compute-worker.js
let gpu; // GPU resources (undefined until the first run), or null for the CPU fallback
let queue = Promise.resolve();

self.addEventListener('message', ({ data }) => {
  // Run one computation at a time: the staging buffer can't be mapped twice at once.
  // The catch keeps the queue running after a failed run.
  queue = queue.then(() => compute(data.input)).catch((error) => {
    self.postMessage({ error: error.message });
  });
});

async function compute(input) {
  if (gpu === undefined) {
    gpu = await setUpGpu(input.length); // createGpuDevice(), pipeline, buffers, and bind group, or null
  } else if (gpu && gpu.count !== input.length) {
    gpu.resize(input.length); // New buffers, bind group, and params.count for the new size
  }
  let result = null;
  if (gpu) {
    try {
      result = await gpu.run(input); // runOnGpu() from the previous section
    } catch {
      gpu.device.destroy(); // Release GPU memory, and stop using the GPU path
      gpu = null;
    }
  }
  result ??= computeOnCpu(input); // See "WebGPU fallback"
  self.postMessage({ result }, [result.buffer]);
}
```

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

- **无 WebGPU**：WebGPU 不可用或 `requestAdapter()` 兑现为 `null` 时，计算仍可在 CPU 上产出结果。
- **正确性**：GPU 结果和 CPU 回退结果的差异不超过浮点容差，包括元素数量不是工作组大小整数倍的情况。
- **重复运行**：多次计算均可正常运行，并复用设备、管线和缓冲区。
- **响应性**：计算运行期间页面仍能响应输入。

## 其他解决方案

一些开源库使用 WebGPU 在 GPU 上执行数据并行计算，例如 Babylon.js 和 Three.js（渲染引擎中的计算着色器）、TensorFlow.js（张量与矩阵运算）以及 TypeGPU（TypeScript 中的带类型 WebGPU）。按项目已采用的技术选择：

- 应用已经用引擎渲染时，使用该引擎的计算支持，使计算与渲染共用设备和缓冲区。
- 可以将计算映射到张量操作时，例如矩阵乘法或逐元素运算，可使用张量库。

使用库时，遵循原生路径同样的做法：检查适配器是否非空，在 Worker 中运行，在多次执行之间复用资源，并保留 CPU 回退。

## 回退策略

### WebGPU 回退

WebGPU 的浏览器支持：可用性有限。
支持：Chrome 144（2026 年 1 月）、Edge 144（2026 年 1 月）和 Safari 26（2025 年 9 月）。
不支持：Firefox。

当 `'gpu' in navigator` 为假、`requestAdapter()` 兑现为 `null`，或 GPU 初始化或某次执行失败时，在 Worker 中由 CPU 执行相同计算。计算功能保持可用，大数据集上的速度较慢。计算量很大时，可将 CPU 路径编译为使用 SIMD 的 WebAssembly。由于浮点操作的执行顺序和精度可能不同，结果与 GPU 可比，但未必逐位一致。

```js
function computeOnCpu(input) {
  const output = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) {
    let x = input[i];
    let v = 0;
    for (let n = 0; n < 100; n++) {
      v += (-4 * x - 0.5 * v) * 0.01;
      x += v * 0.01;
    }
    output[i] = x;
  }
  return output;
}
```

### 模块 Worker

Worker 中 JavaScript 模块的 Baseline 状态：广泛可用。自 2023-06-06 起进入 Baseline。
支持：Chrome 80（2020 年 2 月）、Edge 80（2020 年 2 月）、Firefox 114（2023 年 6 月）和 Safari 15（2021 年 9 月）。

目标 Baseline 不含模块 Worker 时，应将 Worker 构建为经典脚本，例如采用构建工具的 Worker 输出格式，在创建 Worker 时省略 `{ type: 'module' }`。在经典 Worker 内通过 `importScripts()` 而非 `import` 加载依赖。

### WebAssembly SIMD

定宽 SIMD（WebAssembly）的 Baseline 状态：广泛可用。自 2023-03-27 起进入 Baseline。
支持：Chrome 91（2021 年 5 月）、Edge 91（2021 年 5 月）、Firefox 89（2021 年 6 月）和 Safari 16.4（2023 年 3 月）。

若将 CPU 回退编译为具有 SIMD 的模块，但目标 Baseline 并不包含它，请再构建一份不带 SIMD 的模块，并在浏览器无法验证 SIMD 指令时加载：

```js
// A tiny module that uses one SIMD instruction: validation fails without SIMD support.
const simdTest = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
const wasmUrl = WebAssembly.validate(simdTest) ? 'compute-simd.wasm' : 'compute.wasm';
```

“WebGPU 回退”中展示的原生 JavaScript 循环也可作为回退。
