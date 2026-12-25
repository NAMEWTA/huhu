// 保持静态相对路径，让桌面与服务端打包器包含词典；Node 只在首次中文检索时加载。
module.exports = () => require("./knowledge-zh.json");
