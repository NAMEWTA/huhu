## t2k9 独立返工回执

- **身份**　Herdr Core `t2k9`，Host 独立实施者。
- **任务**　P1-04 第二条，Wave 7 组合旅程 3。
- **提交**　`f40f33c9fb138a31ee22f3a8a1192fb672a27974`
- **唯一修改文件**　`tests/e2e/workflows/linux-server-package.spec.ts`

### 已交付覆盖

新增独立 E2E 场景，保留原有发行包首登与重启用例。

- Linux amd64 发行服务、0600 凭据根、Web Key 与 Tool Key。
- 浏览器通过 `#key=` 登录，使用受控 Codex 和合成 Responses 夹具发起实际派遣。
- 原生运行期间断开浏览器并重启服务，同 Key 重登并重放原意图，断言稳定主体、发生、派遣、运行和回执一致，模型请求与结果投递均只有一次。
- 同端口公开 MCP SDK 工具发现、未授权拒绝、授权扫描及原任务去重。
- 停监听后检查会话占用释放、私有通道连续可用、重绑后旧公开句柄失效。
- 生成 `journey-3` 脱敏证据附件。

已执行 Modern Web Guidance 的 search 与 retrieve。

### 待 Lead 复验

配置 `HUHU_SERVER_ARCHIVE`、`HUHU_CODEX_DISPATCH_BIN` 和 `HUHU_HOMECLI_HC_BIN` 后执行：

```bash
pnpm e2e tests/e2e/workflows/linux-server-package.spec.ts \
  -g '旅程 3 发行服务同一 Web Key 派遣重启对账与公开 MCP 授权扫描' \
  --workers=1
```

未指定发行包且未配置受控 Codex 时，新场景条件跳过。显式指定发行包时缺少受控 Codex 将报错。

### 未运行及未交付项

按派发单未运行单测、E2E、类型检查、lint、构建或安装。实际运行证据及最终验收结论待 Lead 集中复验。

未修改生产代码、共享 helper 或其他 spec，未操作远端，未读取真实凭据。独立提交已完成，授权文件无未提交改动。

Lead 已收取 f40f33c9f 实现，实包场景待实跑判定。
