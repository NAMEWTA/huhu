import { defineConfig } from "vitest/config";

const nodeMajor = Number(process.versions.node.split(".")[0]);

// 限制全局并发，避免多个 worktree 并行跑测试时耗尽内存被 systemd-oomd 杀掉。
// Node 25+ 默认暴露未配置 `--localstorage-file` 的全局 localStorage，会遮蔽 jsdom 的存储实现。
export default defineConfig({
  test: {
    maxWorkers: 3,
    ...(nodeMajor >= 25 && {
      poolOptions: {
        forks: {
          execArgv: ["--no-webstorage"],
        },
      },
    }),
  },
});
