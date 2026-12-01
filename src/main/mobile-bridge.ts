/**
 * 手机端接口桥（局域网 HTTP）
 *
 * 手机上的 APK 跑不了 Node，也就用不了本进程里的接口库。
 * 这里把同一套 callApi 以 HTTP 暴露到局域网，手机连同一个 Wi-Fi 就能用：
 *   GET /ping                健康检查
 *   GET /api/<接口名>?参数    等价于 callApi(name, params)
 *   GET /audio/<歌曲id>?level 302 跳到真实音源地址（避免 WebView 的 CORS 限制）
 *
 * 只用于本机/局域网自用：默认监听 0.0.0.0，端口固定 31900。
 */
import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { app } from 'electron'
import { callApi, getSongUrl } from './api'
import { mergeCookie } from './store'

let server: http.Server | null = null
let port = 0
const MOBILE_PORT = 31900

/** 局域网 IPv4（优先 192.168 / 10. / 172.16-31） */
export function lanAddress(): string {
  const nets = networkInterfaces()
  const cands: string[] = []
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family === 'IPv4' && !n.internal) cands.push(n.address)
    }
  }
  const priv = cands.find((a) => /^192\.168\./.test(a) || /^10\./.test(a) || /^172\.(1[6-9]|2\d|3[01])\./.test(a))
  return priv || cands[0] || '127.0.0.1'
}

export function mobileBridgeUrl(): string {
  return port ? `http://${lanAddress()}:${port}` : ''
}

function sendJson(res: http.ServerResponse, data: any, code = 200) {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

export function startMobileBridge(): void {
  if (server) return
  server = http.createServer(async (req, res) => {
    // 手机 WebView 与本地静态页都会跨域访问
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Yiyun-Cookie')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return }

    // 手机端把自己的登录 cookie 放在请求头里，桌面端只透传、不落盘
    const rawCookie = req.headers['x-yiyun-cookie']
    // 头存在就代表「客户端自带会话」（可能是空 cookie = 未登录），不能回退到桌面端登录态
    const hasClientSession = typeof rawCookie === 'string'
    const clientCookie = hasClientSession ? decodeURIComponent(rawCookie) : ''

    const url = new URL(req.url || '/', 'http://127.0.0.1')
    try {
      if (url.pathname === '/ping') {
        return sendJson(res, { ok: true, app: 'yiyunmusic', version: app.getVersion(), name: 'mobile-bridge' })
      }
      if (url.pathname.startsWith('/api/')) {
        const name = decodeURIComponent(url.pathname.slice(5))
        const params: Record<string, any> = {}
        url.searchParams.forEach((v, k) => { params[k] = v })
        // 登录类接口会带回新 cookie：只在客户端会话下回传，且与客户端已有 cookie 合并
        let freshCookie = ''
        const body = await callApi(
          name,
          params,
          hasClientSession
            ? { cookie: clientCookie, persistCookie: false, onCookie: (c) => { freshCookie = c } }
            : undefined
        )
        if (hasClientSession && freshCookie) {
          const merged = mergeCookie(clientCookie, freshCookie)
          if (body && typeof body === 'object' && !Array.isArray(body)) {
            return sendJson(res, { ...body, cookie: merged })
          }
          return sendJson(res, { code: 200, data: body, cookie: merged })
        }
        return sendJson(res, body)
      }
      if (url.pathname.startsWith('/audio/')) {
        const id = Number(url.pathname.slice(7))
        const level = url.searchParams.get('level') || 'exhigh'
        if (!id) return sendJson(res, { code: 400, message: 'bad id' }, 400)
        const info: any = await getSongUrl(id, level, hasClientSession ? clientCookie : undefined)
        const direct = info?.url || ''
        if (!direct) return sendJson(res, { code: 404, message: 'no url' }, 404)
        res.statusCode = 302
        res.setHeader('Location', direct)
        res.end()
        return
      }
      res.statusCode = 404
      res.end('not found')
    } catch (e: any) {
      sendJson(res, { code: 500, message: e?.message || 'bridge error' }, 500)
    }
  })
  server.on('clientError', (_e, socket) => socket.destroy())
  server.listen(MOBILE_PORT, '0.0.0.0', () => {
    const addr = server?.address()
    port = addr && typeof addr === 'object' ? addr.port : MOBILE_PORT
    console.log('[mobile] 接口桥已启动:', mobileBridgeUrl())
  })
  server.on('error', (e: any) => {
    console.warn('[mobile] 接口桥启动失败:', e?.message || e)
    server = null
  })
}

export function stopMobileBridge(): void {
  server?.close()
  server = null
  port = 0
}
