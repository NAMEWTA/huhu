# UX12 日期分段首次装配单差

t2f5 交回 t2dd。新分支 batch/seven-date-assembly 基于本轮开始时的整合头 697e44a72。诊断提交 8d3925e80e5763054b6dc42cc67f5acbce7d0555。只新增 apps/desktop/test/probes 下的制品准备脚本与独立 Playwright 探针。

## 归因与边界

detail-component-cost/test.log 对照的是整个日期控件，不能将约 13–16 ms 全归给某个函数。对主检出 invalidation-after-editor/whole.cpuprofile 逐样本回溯 DateSegment，再用相同时间轴的 trace.json、actions.json 对齐，ff291efef 三次打开的 input→feedback 窗口内，该组件栈分别占 7.908、4.925、3.623 ms；全程为 20.444 ms。其中 resolvedOptions → useMemo → useDateSegment → DateSegment 有 1.200 ms 自采样。这是整个 profile 的累计采样，样本稀疏，仅支持一次小实验。

TaskEditor 同步挂载 task-due（日，3 个可编辑分段）及 task-start-at（分钟、24 小时，5 个）。现有 Segments 的 literal 优化已生效。锁定的 react-stately useDateFieldState 创建并向所有分段暴露同一个 dateFormatter；react-aria useDateSegment 则让每个分段各自执行一次同一 formatter.resolvedOptions()，之后仅仅读取时区、hour12、按分段名索引的显示格式。底层 @internationalized/date 已复用 Intl formatter；这里测的是重复获取同一个对象的已解析选项。日期值、当前任务、区域参数和本地时钟不充当缓存键。formatter 对象换代即换键，每次打开前重新建立 WeakMap，彻底排除跨任务预热。

## 实验与运行方法

先将本提交集成到具有依赖和既有开发构建的检出。资源检查通过后，在项目根串行执行，沿用原 Electron 显示与 DBus 包装。输出目录需要是新目录，其上一级应已存在。

```sh
case_dir="$PWD/temp/dev/2026-12-10-seven-release/date-segment-options-01"
node apps/desktop/test/probes/prepare-date-segment-options.mjs "$PWD/apps/desktop" "$case_dir"
HUHU_UX12_DESKTOP_APP="$case_dir/apps/desktop" pnpm exec playwright test --config "$case_dir/playwright.config.mjs" --workers=1 --output="$case_dir/results"
```

准备脚本复制现成 out，并在私有 renderer chunk 中仅替换 useDateSegment 内一个 useMemo 的计算体，保留原依赖数组、组件和时机。唯一匹配校验会拒绝不符版本；输出原构建信息和选中 chunk。两臂运行同一份私有制品。A 走原读取路径，B 按 formatter 对象复用实际返回值。相同计数点记录 reads 与 calls。探针保持真实分段、日历触发器、键盘/IME 事件与时区实现；未针对任何部分添加延时。

千条 Next 任务，同一 1280×800 桌面、Apple 浅色，ABBA 顺序；前 4 个任务用于预热，再依次首次打开 32 个不同任务，各臂 16 个。用真实指针采集 feedbackMs，按 task ID 验证目标，要求原 3+5 个可编辑分段和两个日历入口仍在。每次输出 task ID、读取次数、实际调用次数和耗时到 DATE_SEGMENT_OPTIONS 与 Playwright JSON 附件。calls 包含打开后直至控件结构断言完成的读取；反馈时长本身使用原输入到反馈探针。

先核对 A 的 calls 等于 reads、B 的 calls 小于 reads，再按四次一组比较各臂耗时及重复轮次方向。若实际调用次数下降但独立重复采样未见稳定收益，保留现有库实现。若收益稳定，再用既有 date-fields 单测、U1 双宿主、外部日历、DST 和 IME 验收及正式性能采样评估生产候选。

## 已核对与待验

已核对本机生产 chunk 的目标语句、锁定源码、CPU 栈和 DOM 构造路径，git diff --cached --check 通过。Modern Web Guidance 的交互延迟指南用于本次同步调用归因。按派发安排未执行制品准备、Playwright、构建或其他测试，未测得候选加速；生产代码未改动。
