/* 模拟数据：全部虚构。没有真实主机、口令或网络调用。 */
(function () {
  const FP = {
    a: 'SHA256:q3Wm8F1c0L2t9rYkZ7VuB4nXhPpE6sJdA5oTgIyC1xw',
    b: 'SHA256:Zb7Kd2Lw9RtN4vXmQe0HcY8sUoPjA1fGiT5nE3xV6kM',
    bNew: 'SHA256:T9xHq4Bn6WcLz1RkD8vYe3UoJmP0sA7fGiN5tE2yXwK',
    c: 'SHA256:M5kRt8Hn1VcXz3LqB9wYe6UoDjP2sA0fGiN7tE4yKwZ',
    d: 'SHA256:H2nJt6Bq9WcLz4RkV1xYe8UoDmP5sA3fGiN0tE7yKwQ',
    e: 'SHA256:P8wLd3Hn5VcXz2RqB6kYe1UoTjM9sA4fGiN7tE0yKwZ',
    t1: 'SHA256:K1jRt5Hn8VcXz6LqB2wYe9UoDmP3sA7fGiN4tE0yQwZ',
    nas: 'SHA256:W6mTd9Hn2VcXz1RqB5kYe4UoLjP8sA0fGiN3tE7yKwC',
    stg: 'SHA256:Y3pLd7Hn4VcXz9RqB1kWe6UoTjM2sA5fGiN8tE0yKwR',
  };

  function initialData() {
    const hosts = [
      { id: 'a', name: 'bastion-a', folder: '生产环境', address: '203.0.113.10', port: 22, user: 'ops', auth: 'password', secret: 'saved', jump: null, rev: 3, fp: FP.a, status: 'online', note: '公网入口，只开放 22 端口' },
      { id: 'b', name: 'gateway-b', folder: '生产环境', address: '10.8.0.21', port: 22, user: 'ops', auth: 'password', secret: 'saved', jump: 'a', rev: 2, fp: FP.b, status: 'online', note: '内网网关，经 A 访问' },
      { id: 'c', name: 'relay-c', folder: '生产环境', address: '10.8.2.13', port: 22, user: 'svc-hop', auth: 'password', secret: 'saved', jump: 'b', rev: 5, fp: FP.c, status: 'online', kbi: true, note: '需要动态口令（OTP），多台主机共用' },
      { id: 'd', name: 'db-d-prod-04', folder: '生产环境', address: '10.8.5.44', port: 22, user: 'dbadmin', auth: 'password', secret: 'saved', jump: 'c', rev: 4, fp: FP.d, status: 'online', note: '生产数据库，只能经 A → B → C 到达' },
      { id: 'e', name: 'report-e', folder: '生产环境', address: '10.8.5.52', port: 22, user: 'report', auth: 'password', secret: 'missing', jump: 'c', rev: 1, fp: FP.e, status: 'online', note: '报表服务，共用跳板 C，口令尚未保存' },
      { id: 't1', name: 'ci-runner-01', folder: '测试环境', address: '172.16.4.8', port: 22, user: 'runner', auth: 'key', secret: 'key', jump: null, rev: 7, fp: FP.t1, status: 'online', note: '持续集成构建机，使用私钥' },
      { id: 'stg', name: 'staging-web', folder: '测试环境', address: '172.16.4.21', port: 22, user: 'deploy', auth: 'password', secret: 'saved', jump: null, rev: 2, fp: FP.stg, status: 'offline', note: '预发布 Web，当前不可达' },
      { id: 'nas', name: 'nas-home', folder: '个人', address: '192.168.1.20', port: 2222, user: 'wta', auth: 'agent', secret: 'agent', jump: null, rev: 1, fp: FP.nas, status: 'online', note: '家里的 NAS，使用 agent' },
    ];
    const knownHosts = [
      { id: 'k1', addr: '203.0.113.10:22', host: 'bastion-a', type: 'ssh-ed25519', fp: FP.a, since: '2026-11-18 09:12' },
      { id: 'k3', addr: '10.8.2.13:22', host: 'relay-c', type: 'ssh-ed25519', fp: FP.c, since: '2026-11-18 09:14' },
      { id: 'k4', addr: '10.8.5.44:22', host: 'db-d-prod-04', type: 'ssh-ed25519', fp: FP.d, since: '2026-11-19 14:03' },
      { id: 'k5', addr: '172.16.4.8:22', host: 'ci-runner-01', type: 'ssh-rsa', fp: FP.t1, since: '2026-11-20 10:41' },
      { id: 'k6', addr: '192.168.1.20:2222', host: 'nas-home', type: 'ssh-ed25519', fp: FP.nas, since: '2026-11-22 21:30' },
    ];
    const rules = [
      { id: 'r1', hostId: 'd', name: '数据库本地调试', mode: 'local', bind: '127.0.0.1', port: 15432, targetHost: '127.0.0.1', targetPort: 5432, auto: false },
      { id: 'r2', hostId: 'd', name: 'SOCKS 内网浏览', mode: 'socks5', bind: '127.0.0.1', port: 0, auto: false },
      { id: 'r3', hostId: 'a', name: '暴露调试页给 A', mode: 'remote', bind: '127.0.0.1', port: 9000, targetHost: '127.0.0.1', targetPort: 3000, auto: false },
    ];
    const templates = [{ id: 'tpl1', name: '巡检工作区', hosts: ['d', 'e'] }];
    const grants = [
      { id: 'g1', subject: 'Claude Code CLI', kind: 'cli', type: 'use', hosts: ['a', 'b', 'c', 'd'], by: 'wta', at: '2026-11-25 10:02', exp: '2026-12-25' },
      { id: 'g2', subject: 'cursor-mcp（MCP 客户端）', kind: 'mcp', type: 'use', hosts: ['t1'], by: 'wta', at: '2026-11-26 16:40', exp: null },
      { id: 'g3', subject: 'Claude Code CLI', kind: 'cli', type: 'manage', hosts: [], by: 'wta', at: '2026-11-28 09:15', exp: '2026-12-05' },
      { id: 'g4', subject: '任务委派 · 夜间巡检', kind: 'task', type: 'use', hosts: ['d', 'e'], by: 'wta', at: '2026-11-29 22:00', exp: '2026-12-02' },
    ];
    const fs = {
      '/': dir([
        ['home', 'd'], ['etc', 'd'], ['var', 'd'], ['opt', 'd'], ['tmp', 'd'],
      ]),
      '/home': dir([['dbadmin', 'd']]),
      '/home/dbadmin': dir([
        ['.bashrc', 'f', 3771, '2026-08-02 11:20', '-rw-r--r--'],
        ['.ssh', 'd'],
        ['备份', 'd'],
        ['报表-2026年11月.xlsx', 'f', 2411724, '2026-11-28 18:02', '-rw-r--r--'],
        ['pg_dump_20261129.sql.gz', 'f', 1288490188, '2026-11-29 03:00', '-rw-r-----'],
        ['空文件.txt', 'f', 0, '2026-11-30 09:00', '-rw-r--r--'],
        ['latest', 'l', 0, '2026-11-29 03:01', 'lrwxrwxrwx', '→ pg_dump_20261129.sql.gz'],
        ['README.md', 'f', 1288, '2026-10-12 15:44', '-rw-r--r--'],
        ['deploy.sh', 'f', 940, '2026-11-20 08:31', '-rwxr-xr-x'],
      ]),
      '/home/dbadmin/.ssh': dir([['authorized_keys', 'f', 1180, '2026-09-01 10:00', '-rw-------']]),
      '/home/dbadmin/备份': dir([
        ['2026-11-27.sql.gz', 'f', 884201331, '2026-11-27 03:00', '-rw-r-----'],
        ['2026-11-28.sql.gz', 'f', 887011230, '2026-11-28 03:00', '-rw-r-----'],
      ]),
      '/etc': dir([['nginx', 'd'], ['hosts', 'f', 412, '2026-09-01 10:00', '-rw-r--r--'], ['ssh', 'd']]),
      '/etc/nginx': dir([['nginx.conf', 'f', 2394, '2026-11-26 17:20', '-rw-r--r--'], ['conf.d', 'd']]),
      '/etc/nginx/conf.d': dir([['default.conf', 'f', 811, '2026-11-26 17:20', '-rw-r--r--']]),
      '/etc/ssh': dir([['sshd_config', 'f', 3331, '2026-10-01 08:00', '-rw-r--r--']]),
      '/var': dir([['log', 'd']]),
      '/var/log': dir([['syslog', 'f', 48211902, '2026-11-30 10:20', '-rw-r-----'], ['postgresql', 'd']]),
      '/var/log/postgresql': dir([['postgresql-16-main.log', 'f', 9123012, '2026-11-30 10:21', '-rw-r-----']]),
      '/opt': dir([]), '/tmp': dir([]),
    };
    const fileText = {
      '/etc/nginx/nginx.conf': 'user www-data;\nworker_processes auto;\npid /run/nginx.pid;\n\nevents {\n    worker_connections 768;\n}\n\nhttp {\n    sendfile on;\n    keepalive_timeout 65;\n    include /etc/nginx/conf.d/*.conf;\n}\n',
      '/home/dbadmin/README.md': '# db-d-prod-04\n\n生产数据库主机。变更前请先在值班群里确认。\n',
    };
    return { hosts, knownHosts, rules, templates, grants, fs, fileText };
  }
  function dir(items) {
    return items.map(([name, type, size, mtime, perm, extra]) => ({
      name, type, size: size ?? 0, mtime: mtime || '2026-11-20 10:00', perm: perm || (type === 'd' ? 'drwxr-xr-x' : '-rw-r--r--'), extra: extra || '',
    }));
  }
  window.HuhuData = { initialData, FP };
})();
