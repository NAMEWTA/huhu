'use strict'

// 页面的唯一启动点。先接收资源加载错误，等所有 defer 脚本登记完模块后再绘制首屏。
;(() => {
  let problem = ''

  function onLoadError(event) {
    if (problem) return
    const node = event.target
    if (node instanceof HTMLScriptElement || (node instanceof HTMLLinkElement && node.rel === 'stylesheet')) {
      const path = node.getAttribute('src') || node.getAttribute('href')
      problem = '浏览器未能读取 ' + path + '。请将原型目录完整保存在本机。'
    } else if (event instanceof ErrorEvent && event.filename) {
      const name = event.filename.split('/').pop()
      problem = name + ' 第 ' + event.lineno + ' 行加载时出错。' + (event.message || '')
    }
  }

  function start() {
    window.removeEventListener('error', onLoadError, true)
    const loading = document.getElementById('startup')
    try {
      if (problem) throw new Error(problem)
      const missing = Object.keys(modules).filter((key) => typeof pages[key] !== 'function')
      if (missing.length) throw new Error('缺少页面模块 ' + missing.join('、') + '。请保留 js/plugins 目录。')
      showScene(location.hash.slice(1) || 'home', false)
      if (!document.querySelector('#device > div#prototype-app #main')) {
        throw new Error('未能显示当前页面，请重新打开工作台。')
      }
      loading.remove()
    } catch (error) {
      document.getElementById('canvas').hidden = true
      loading.querySelector('h1').textContent = '无法打开工作台'
      loading.querySelector('[role="status"]').textContent = error.message || '页面加载遇到问题。'
      const retry = loading.querySelector('button')
      retry.hidden = false
      retry.addEventListener('click', () => location.reload())
    }
  }

  window.addEventListener('error', onLoadError, true)
  document.addEventListener('DOMContentLoaded', start, { once: true })
})()
