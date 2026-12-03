# 渲染包含数千种不同物体的场景

CAD 查看器、设计工具和地图渲染器经常要绘制数千个网格、材质或样式各异的物体。城市或地形等大型 3D 世界还需要每帧判断摄像机可以看到哪些物体。如果每个物体对应独立的绘制调用，每次 `requestAnimationFrame` 从 JavaScript 发出数千次 `setPipeline()`、`setBindGroup()`、`setVertexBuffer()` 和 `draw()` 调用，即使 GPU 能轻松绘制这些几何体，也会使主线程繁忙。

WebGPU 通过 WebGL 2 所不支持的两种方式减少这部分工作：

- **渲染包**（`GPURenderBundle`，由 `GPURenderBundleEncoder` 录制）一次录制并验证一系列绘制命令。每帧只调用一次 `renderPass.executeBundles([bundle])` 就能重放整组命令，因而每帧的 JavaScript 开销、浏览器与 GPU 进程间通信和 WebGPU 验证开销不再随绘制调用数增长。
- **计算着色器和间接绘制**在 GPU 上决定绘制哪些物体及其数量，JavaScript 无需在每帧遍历物体。

GPU 仍会执行每次绘制，浏览器也仍会把每条绘制命令转换为原生 GPU API 命令。实际节约取决于场景、浏览器和设备，应测量更改前后的帧时间。

> [!NOTE]
> 无需绘制到屏幕的计算参见 `data-parallel-computation`（通过 `npx -y modern-web-guidance@latest retrieve "data-parallel-computation"`）。

## 判断 WebGPU 在哪些场景更快

场景需要 WebGL 2 无法提供的能力时，WebGPU 可能更快。请用真实场景实测：

- **数千个不同物体跨帧不变**（WebGPU 渲染包）：含众多部件和材质的 CAD 装配体、多图层设计工具或图块样式各异的地图。在 WebGL 2 中，每个物体对应一次由 JavaScript 发起并由浏览器逐帧重复验证的绘制调用。WebGPU 渲染包只录制并验证一次，每帧通过一次调用重放。变换、颜色和摄像机数据仍可逐帧更新。
- **大量物体的可见性逐帧变化**（WebGPU 计算着色器和间接绘制，见“在 GPU 上剔除物体”）：例如摄像机移动的大型城市、地形或点云。计算着色器在 GPU 上检查各物体，将可见物体数写入缓冲区，`drawIndexedIndirect()` 从其中读取数量，JavaScript 无需遍历物体。间接绘制可以录入渲染包。WebGL 2 不提供计算着色器和间接绘制，必须由 CPU 决定绘制内容。
- **实例逐帧由 GPU 更新**（WebGPU 计算着色器）：例如粒子模拟或动画人群。计算着色器在存储缓冲区更新每个实例的数据，实例化绘制直接读取该数据。WebGL 2 需要变换反馈或纹理间复制等替代手段，或由 JavaScript 每帧更新和上传数据。

如果是**同一网格的众多副本，其数据静态不变或由 JavaScript 更新**，例如地图标记或网格图块，WebGPU 并不更快。两个 API 都只需一次实例化绘制调用，GPU 也做相同的工作。在 WebGPU 渲染器中，应使用一次 `draw(vertexCount, instanceCount)` 绘制相同网格，通过 `@builtin(instance_index)` 读取各实例的数据，并将调用录制进渲染包。

选择高亮等逐帧变化的绘制调用可作为普通绘制，与渲染包在同一个渲染通道中执行。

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

本指南使用默认限制即可，而且不使用 `f16`，两者都不必请求：

```js
const gpu = await createGpuDevice({ f16: false, largeBuffers: false });
if (!gpu) return useFallbackRenderer();
const { device } = gpu;
const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
```

先创建管线、缓冲区和绑定组，全部成功后再获取 WebGPU 画布上下文。已有 WebGPU 上下文的画布，调用 `getContext('webgl2')` 和 `getContext('2d')` 会返回 `null`，因此回退渲染器无法使用此画布：

```js
const context = canvas.getContext('webgpu');
context.configure({ device, format: presentationFormat });
```

## 录制渲染包

在动画循环之外只录制一次渲染包：

- **匹配渲染通道**：编码器的 `colorFormats`、`depthStencilFormat` 和 `sampleCount` 必须与执行渲染包的渲染通道匹配。若该通道将深度或模板附件设为只读，录制时也应将 `depthReadOnly` 或 `stencilReadOnly` 设为 `true`，否则 `executeBundles()` 会产生验证错误。
- **在包内设置所有状态**：渲染包不继承渲染通道的管线、绑定组、顶点缓冲区和索引缓冲区，需在包内设置。视口、剪裁矩形、混合常量和模板参考值无法录入渲染包，要使用渲染通道设置的值。
- **跨管线共享绑定组**：使用 `layout: 'auto'` 时，每个管线获得独立的绑定组布局，为一个管线创建的绑定组不能给另一个管线使用。要在整个包的所有管线中只绑定一次共享摄像机数据，应让这些管线使用同一个显式的 `GPUPipelineLayout`。
- **检查错误**：`finish()` 不会抛出异常。无效渲染包会报告验证错误，因此应在错误作用域内录制。

下例在 `@group(0)` 处绑定一次共享摄像机 uniform，并在 `@group(1)` 绑定每个物体的 uniform。按管线和网格给物体排序，确保渲染包只在必要时切换状态：

```js
async function recordSceneBundle(device, format, cameraBindGroup, objects) {
  device.pushErrorScope('validation');
  const encoder = device.createRenderBundleEncoder({
    colorFormats: [format],
    // Add depthStencilFormat and sampleCount if the render pass uses them.
  });
  encoder.setBindGroup(0, cameraBindGroup); // Shared camera uniforms

  let pipeline = null;
  let mesh = null;
  for (const object of objects) { // Sorted by pipeline, then mesh
    if (object.pipeline !== pipeline) {
      pipeline = object.pipeline;
      encoder.setPipeline(pipeline);
    }
    if (object.mesh !== mesh) {
      mesh = object.mesh;
      encoder.setVertexBuffer(0, mesh.vertexBuffer);
    }
    encoder.setBindGroup(1, object.bindGroup); // Per-object uniforms
    encoder.draw(mesh.vertexCount);
  }

  const bundle = encoder.finish();
  if (await device.popErrorScope()) return null; // Use the fallback renderer
  return bundle;
}
```

## 每帧绘制渲染包

每帧将变化的数据写入渲染包已有的缓冲区，然后重放渲染包。`executeBundles()` 会清除渲染通道的管线、绑定组、顶点缓冲区和索引缓冲区，因此在同一通道内执行后续普通绘制前，需要重新设置它们：

```js
function renderFrame() {
  // Changing buffer contents doesn't require re-recording the bundle.
  device.queue.writeBuffer(cameraUniformBuffer, 0, cameraMatrixData);

  const commandEncoder = device.createCommandEncoder();
  const renderPass = commandEncoder.beginRenderPass({
    colorAttachments: [{
      view: context.getCurrentTexture().createView(),
      clearValue: { r: 0.05, g: 0.08, b: 0.14, a: 1 },
      loadOp: 'clear',
      storeOp: 'store',
    }],
  });

  renderPass.executeBundles([sceneBundle]); // Replays every recorded draw call

  // A regular draw call after the bundle must set its state again.
  renderPass.setPipeline(highlightPipeline);
  renderPass.setBindGroup(0, cameraBindGroup);
  renderPass.setBindGroup(1, selectionBindGroup);
  renderPass.setVertexBuffer(0, selectionMesh.vertexBuffer);
  renderPass.draw(selectionMesh.vertexCount);

  renderPass.end();
  device.queue.submit([commandEncoder.finish()]);
}
```

## 更新场景而无需逐帧重新录制

每帧创建新的渲染包编码器会抵消渲染包的优势。仅在录制的命令或其引用资源变化时重新录制：

- 物体新增、移除、重排，或某一物体更换网格、管线或绑定组时。
- 渲染包使用的缓冲区、纹理或绑定组被替换或销毁时。
- 渲染通道的颜色格式、深度模板格式或采样数量改变时。
- 设备丢失并创建设备时。

以下变化无需新建渲染包：

- 用 `device.queue.writeBuffer()` 向渲染包已使用的缓冲区写入新变换、颜色或摄像机矩阵。
- 画布调整大小，因为视口和剪裁矩形取自渲染通道。按新尺寸重新创建深度纹理或多重采样纹理，保持原格式和采样数量。

## 在 GPU 上剔除物体

摄像机穿过大型场景时，计算着色器可判断每个物体是否处在摄像机视锥内，并在 GPU 上生成可见物体列表。间接绘制随后从 GPU 缓冲区读取实例数量，所以每帧的绘制命令保持不变，可以录入渲染包：

- 用 `GPUBufferUsage.INDIRECT | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST` 创建绘制参数缓冲区，并一次写入网格的索引数量。
- 每帧在计算通道前把实例数量重置为 0。
- 每个网格用一次独立的间接绘制和各自的参数。核心 WebGPU 没有多重间接绘制调用。
- 保持 `firstInstance` 为 0，因为非零值需要可选特性 `indirect-first-instance`。改为通过可见列表查找各物体。

```wgsl
struct Bounds { center: vec3f, radius: f32 };
struct DrawArgs { // Layout read by drawIndexedIndirect()
  indexCount: u32,
  instanceCount: atomic<u32>,
  firstIndex: u32,
  baseVertex: i32,
  firstInstance: u32,
};

@group(0) @binding(0) var<storage, read> bounds: array<Bounds>;
@group(0) @binding(1) var<uniform> planes: array<vec4f, 6>; // Camera frustum planes
@group(0) @binding(2) var<storage, read_write> visible: array<u32>;
@group(0) @binding(3) var<storage, read_write> args: DrawArgs;

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&bounds)) { return; }
  for (var p = 0u; p < 6u; p++) {
    if (dot(planes[p].xyz, bounds[i].center) + planes[p].w < -bounds[i].radius) { return; }
  }
  visible[atomicAdd(&args.instanceCount, 1u)] = i;
}
```

顶点着色器用 `visible[instanceIndex]` 从可见列表读取物体索引，其中 `instanceIndex` 是 `@builtin(instance_index)`。顶点着色器不能使用可写存储缓冲区，应把列表声明为只读，避免复制计算着色器的 `read_write` 声明：

```wgsl
@group(0) @binding(0) var<storage, read> visible: array<u32>; // In the vertex shader
```

渲染包为该网格录制 `setIndexBuffer()`，随后录制 `drawIndexedIndirect()`。JavaScript 每帧写入新的视锥平面、运行计算通道并重放包含 `drawIndexedIndirect(argsBuffer, 0)` 的渲染包：

```js
device.queue.writeBuffer(planesBuffer, 0, frustumPlanes);
device.queue.writeBuffer(argsBuffer, 4, new Uint32Array([0])); // Reset instanceCount

const commandEncoder = device.createCommandEncoder();
const cullPass = commandEncoder.beginComputePass();
cullPass.setPipeline(cullPipeline);
cullPass.setBindGroup(0, cullBindGroup);
cullPass.dispatchWorkgroups(Math.ceil(objectCount / 64));
cullPass.end();

const renderPass = commandEncoder.beginRenderPass(renderPassDescriptor);
renderPass.executeBundles([sceneBundle]); // Draws only the visible objects
renderPass.end();
device.queue.submit([commandEncoder.finish()]);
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

只能在录制该包的设备上使用渲染包。设备丢失后创建新设备时，要重新创建管线、缓冲区和绑定组，并重新录制渲染包。已具有 WebGPU 上下文的画布要切换到回退渲染器时，应将其替换为新的 `<canvas>` 元素。

## 结束前验证

测试结果。逐项检查下列情况，发现失败后修复并重新测试：

- **无 WebGPU**：WebGPU 不可用或 `requestAdapter()` 兑现为 `null` 时，回退渲染器仍能绘制场景。
- **初始化失败**：`requestDevice()` 或创建管线失败时，页面显示回退渲染器的结果，不停留在加载状态。
- **数据更新**：通过 `writeBuffer()` 更改物体的位置或颜色后，屏幕会显示更新，无需重新录制渲染包。
- **场景改变**：新增或移除物体时只录制一次渲染包，避免逐帧重录。
- **GPU 剔除**：场景在 GPU 进行剔除时，绘制视野内物体并忽略视野外物体。结果应随摄像机移动，无需用 JavaScript 遍历物体。
- **帧时间**：以现实的物体数量实测时，每帧 JavaScript 耗时低于使用普通绘制调用。
- **无障碍**：画布有文本替代，例如带 `aria-label` 的 `role="img"`。匹配 `prefers-reduced-motion: reduce` 时停止连续动画。

## 其他解决方案

一些开源渲染引擎可以直接使用这些 WebGPU 功能，并在 WebGPU 不可用时采用 WebGL 2 渲染：

- **Babylon.js**（3D）：快照渲染将场景录制为渲染包，计算着色器可更新或剔除实例。
- **PixiJS**（2D）：其 WebGPU 渲染器能将场景的静态部分录制为渲染包。
- **PlayCanvas**（3D）：计算着色器可写入间接绘制参数，用于 GPU 剔除及 GPU 更新实例。
- **Three.js**（3D）：其 WebGPU 渲染器中的 `BundleGroup` 会把包含的物体录制为渲染包，计算着色器可写入间接绘制参数。

应用已用其中一个引擎时，使用其功能即可，无需自行录制渲染包或编写剔除着色器。遵循原生路径同样的做法：保持录制对象在帧之间稳定，更新数据而不重新录制，并保留回退。

## 回退策略

### WebGPU 回退

WebGPU 的浏览器支持：可用性有限。
支持：Chrome 144（2026 年 1 月）、Edge 144（2026 年 1 月）和 Safari 26（2025 年 9 月）。
不支持：Firefox。

当 `'gpu' in navigator` 为假、`requestAdapter()` 兑现为 `null`，或 GPU 初始化或渲染失败时，使用 WebGL 2 绘制场景。具体损失取决于场景：

- **同一网格的大量副本**：没有损失。使用 `gl.drawArraysInstanced()` 或 `gl.drawElementsInstanced()` 绘制。
- **数千个不同物体**：WebGL 2 没有渲染包，因此 JavaScript 每帧发出所有绘制调用。减少调用次数的方法包括按材质排序、把共享材质的静态网格合并到一个缓冲区、对重复网格使用实例化。支持 `WEBGL_multi_draw` 扩展时，可以一次调用绘制多个范围。
- **在 GPU 更新的实例**：在 JavaScript 中更新实例数据，再用 `gl.bufferSubData()` 每帧上传，或者使用变换反馈在 GPU 计算。
- **GPU 剔除**：WebGL 2 没有计算着色器或间接绘制，因此回到 CPU 判断，例如基于层次包围体剔除，并仅绘制可见物体。为避免阻塞主线程，可用 `OffscreenCanvas` 在 Worker 中渲染。

对于静态 2D 图层或连 WebGL 2 也不可用时，可回退到带缓存图层的 2D 画布。把图层绘制到离屏画布一次（可用 `OffscreenCanvas` 或未加入页面的 `<canvas>`），再用一次 `drawImage()` 复制到可见画布。仅在图层变化时重绘缓存。逐帧变化的图层不适用。

回退方案会继续显示场景，但大型场景的帧率较低。

```js
function createLayerCache(width, height, drawLayer) {
  const cache = new OffscreenCanvas(width, height);
  drawLayer(cache.getContext('2d')); // Draw thousands of shapes once
  return cache;
}

// Redraw the visible canvas only when the scene or the layer changes.
function drawFromCache(ctx, cache) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(cache, 0, 0);
}
```

### `WEBGL_multi_draw` 回退

`WEBGL_multi_draw` WebGL 扩展的浏览器支持：可用性有限。
支持：Chrome 86（2020 年 10 月）、Edge 86（2020 年 10 月）和 Safari 15（2021 年 9 月）。
不支持：Firefox。

`gl.getExtension('WEBGL_multi_draw')` 返回 `null` 时，使用 `gl.drawElements()` 逐次绘制，或对重复网格使用 `gl.drawElementsInstanced()`。
