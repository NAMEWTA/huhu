# 切片 vendor 补丁增量（G02）

按原实施分支实际合入顺序，以每个切片的 Git 树与前一行相比。S2b/S2c 共用一个合入边界。只统计两个 vendor 目录。补丁新入指固定点文件首次出现为修改版，或从原样变为修改版。继续修改只统计上阶段已是补丁且本阶段 Git blob 变化。原样、本地新增和移除各自独立。

可用 `git ls-tree -r <提交> -- packages/editor/src/vendor/open-knowledge/ plugins/notes/src/vendor/orca/pdf/` 取两行目标，再按[来源清单](source-file-catalog.md)与固定点 Git blob 对照。OK 同路径 app/core 加 `packages/`，server-bridge 先用 server/src 同路径再按唯一同名文件追溯，ORCA 改名见 [orca-replay.json](../../../../../../../../docs/upstream/ok-parity/orca-replay.json)。

| 阶段 | Git 边界 | OK 补丁新入／继续修改／原样新入／本地新入／移除 | ORCA 同口径 |
| --- | --- | --- | --- |
| S0 | `9b57d8f` | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| S1 | `6585ad8` | 0 / 0 / 807 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| S2a | `36b60e8` | 16 / 0 / 391 / 0 / 2 | 0 / 0 / 0 / 0 / 0 |
| S6 | `f81c6b4` | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| S2b/S2c | `266e3a7` | 1 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| S7 | `7f90e5f` | 0 / 0 / 0 / 0 / 0 | 9 / 0 / 1 / 0 / 0 |
| S5 | `3150904` | 8 / 0 / 0 / 2 / 0 | 0 / 0 / 0 / 0 / 0 |
| S4 | `9c99741` | 8 / 0 / 22 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| S3 | `7fc42c4` | 5 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| S8 | `a2b1ef6` | 1 / 0 / 1 / 0 / 70 | 0 / 0 / 0 / 0 / 0 |
