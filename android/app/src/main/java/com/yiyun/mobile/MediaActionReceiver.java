package com.yiyun.mobile;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.support.v4.media.session.MediaControllerCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

/**
 * 通知栏/锁屏按钮的点击入口。
 *
 * 用显式广播（而不是 MediaButtonReceiver）是因为它依赖 MediaBrowserService，
 * 本应用只做播放器、没有 BrowserService，显式广播更可靠。
 * 收到后统一转给当前 MediaSession 的 transportControls，
 * 再由 Callback 把动作回传给 JS 执行真正的播放控制。
 */
public class MediaActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        MediaSessionCompat session = MediaNotify.session;
        if (session == null || intent == null || intent.getAction() == null) return;

        MediaControllerCompat.TransportControls tc = session.getController().getTransportControls();
        switch (intent.getAction()) {
            case MediaNotify.ACTION_TOGGLE:
                if (MediaNotify.playing) tc.pause();
                else tc.play();
                break;
            case MediaNotify.ACTION_PLAY:
                tc.play();
                break;
            case MediaNotify.ACTION_PAUSE:
                tc.pause();
                break;
            case MediaNotify.ACTION_NEXT:
                tc.skipToNext();
                break;
            case MediaNotify.ACTION_PREV:
                tc.skipToPrevious();
                break;
            case MediaNotify.ACTION_STOP:
                tc.stop();
                break;
            default:
                break;
        }
    }
}
