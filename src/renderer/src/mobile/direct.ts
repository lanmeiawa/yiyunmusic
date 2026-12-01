/**
 * 手机端直连接口（网易云 weapi），不经过电脑端。
 *
 * 把原来的「接口名 + 参数」映射成 weapi 请求，并把返回结构整理成界面现用的形状，
 * 这样 screens / player 都不用改。
 */
import { weapi } from './weapi'
import { getCookie, mergeCookie, saveCookie } from './session'
import { getQuality } from './prefs'

/** 发请求并自动维护 cookie（登录成功后服务端会下发 Set-Cookie） */
async function req<T = any>(path: string, data: Record<string, any> = {}): Promise<T> {
  const cookie = getCookie()
  const { body, setCookie } = await weapi<T>(path, data, cookie)
  if (setCookie) saveCookie(mergeCookie(cookie, setCookie))
  return body
}

/** 把 weapi 的顶层字段整理成界面期望的 { code, data } 结构 */
function asData<T>(body: any): T {
  if (body && typeof body === 'object' && !('data' in body)) {
    return { ...body, data: { profile: body.profile, account: body.account } } as any
  }
  return body as T
}

export async function directApi(name: string, params: Record<string, any> = {}): Promise<any> {
  switch (name) {
    case 'cloudsearch': {
      // cloudsearch 新版接口会被风控挡（50000005），用兼容性更好的 search/get
      return req('/weapi/search/get', {
        s: params.keywords ?? params.s ?? '',
        type: params.type ?? 1,
        limit: params.limit ?? 30,
        offset: params.offset ?? 0,
        total: true
      })
    }
    case 'search_hot_detail': {
      const body: any = await req('/weapi/hotsearch/detail/get', {})
      return {
        ...body,
        data: (body?.data || []).map((x: any) => ({ ...x, first: x.first || x.searchWord }))
      }
    }
    case 'personalized': {
      return req('/weapi/personalized/playlist', { limit: params.limit ?? 12, total: true, n: 1000 })
    }
    case 'recommend_songs': {
      return req('/weapi/v1/discovery/recommend/songs', {})
    }
    case 'playlist_detail': {
      return req('/weapi/v6/playlist/detail', { id: params.id, n: 1000, s: 8 })
    }
    case 'song_detail': {
      // search/get 只给 picId，不给封面地址；补详情才能拿到 al.picUrl
      const ids = String(params.ids || '').split(',').map((x) => Number(x)).filter(Boolean)
      const c = JSON.stringify(ids.map((id) => ({ id })))
      return req('/weapi/v3/song/detail', { c, ids: JSON.stringify(ids) })
    }
    case 'artist_songs': {
      return req('/weapi/v1/artist/songs', {
        id: params.id,
        order: params.order || 'hot',
        limit: params.limit ?? 50,
        offset: params.offset ?? 0,
        private_cloud: 'true'
      })
    }
    case 'lyric': {
      return req('/weapi/song/lyric', { id: params.id, lv: -1, kv: -1, tv: -1 })
    }
    case 'user_playlist': {
      return req('/weapi/user/playlist', {
        uid: params.uid,
        limit: params.limit ?? 100,
        offset: params.offset ?? 0,
        includeVideo: true
      })
    }
    case 'user_account':
    case 'login_status': {
      return asData(await req('/weapi/w/nuser/account/get', {}))
    }
    case 'login_qr_key': {
      const body: any = await req('/weapi/login/qrcode/unikey', { type: 1 })
      return { ...body, data: { unikey: body?.unikey } }
    }
    case 'login_qr_check': {
      const body: any = await req('/weapi/login/qrcode/client/login', { key: params.key, type: 1 })
      // 803 = 授权成功，cookie 已在 req() 里写入本地
      return Number(body?.code) === 803 ? { ...body, cookie: getCookie() } : body
    }
    case 'login_cellphone': {
      const payload: Record<string, any> = {
        phone: params.phone,
        countrycode: params.countrycode ?? '86',
        rememberLogin: 'true'
      }
      if (params.password) payload.password = params.password
      if (params.captcha) payload.captcha = params.captcha
      const body: any = await req('/weapi/login/cellphone', payload)
      return Number(body?.code) === 200 ? { ...body, cookie: getCookie() } : body
    }
    case 'captcha_sent': {
      return req('/weapi/sms/captcha/sent', { cellphone: params.phone, ctcode: params.ctcode ?? '86' })
    }
    case 'song_url': {
      const level = params.level || 'exhigh'
      const body: any = await req('/weapi/song/enhance/player/url/v1', {
        ids: JSON.stringify([params.id]),
        level,
        encodeType: 'flac'
      })
      return body
    }
    default:
      throw new Error(`不支持的接口: ${name}`)
  }
}

/** 取一首歌的播放地址（https，WebView 里可直接播放） */
export async function resolveAudioUrl(id: number, level: string = getQuality()): Promise<string> {
  const body: any = await directApi('song_url', { id, level })
  const url = body?.data?.[0]?.url || ''
  return url ? url.replace(/^http:\/\//, 'https://') : ''
}
